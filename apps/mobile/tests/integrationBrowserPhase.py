"""Run and reconcile independent browser QA shards from a single exact build."""
import argparse
import csv
import json
import os
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent


def manifest():
    data = json.loads((HERE / "integrationBrowserManifest.json").read_text())
    shards, scripts = data["shards"], data["scripts"]
    if type(shards) is not int or not 1 <= shards <= len(scripts):
        raise ValueError("Invalid shard count")
    names = set()
    for script in scripts:
        name, seconds = script["name"], script["timeout_seconds"]
        if (not re.fullmatch(r"[A-Za-z0-9]+BrowserSmoke\.cjs", name)
                or name in names or not (HERE / name).is_file()
                or type(seconds) is not int or not 1 <= seconds <= 270):
            raise ValueError(f"Invalid or duplicate test: {script}")
        names.add(name)
    return shards, scripts


def partition(shard):
    shards, scripts = manifest()
    if not 0 <= shard < shards:
        raise ValueError(f"Invalid shard: {shard}")
    # Round-robin distributes test families and balances counts.
    return scripts[shard::shards]


def provenance(bundle):
    commit = (bundle / "commit.txt").read_text().strip()
    digest_line = (bundle / "sha256.txt").read_text().strip()
    match = re.fullmatch(r"([0-9a-f]{64})  web\.tar\.gz", digest_line)
    if not re.fullmatch(r"[0-9a-f]{40}", commit) or commit != os.environ["GITHUB_SHA"] or not match:
        raise ValueError("Invalid bundle provenance")
    return {"commit": commit, "bundle_sha256": match[1]}


def run(shard, bundle, output):
    identity = provenance(bundle)
    scripts = partition(shard)
    output.mkdir(parents=True, exist_ok=True)
    (output / "signed-in-provenance.json").write_text(json.dumps({**identity, "shard": shard}) + "\n")
    failures = []
    with (output / "signed-in-results.tsv").open("w", newline="") as file:
        writer = csv.writer(file, delimiter="\t", lineterminator="\n")
        writer.writerow(["script", "status"])
        file.flush()
        for script in scripts:
            name = script["name"]
            print(f"::group::Signed-in QA: {name}", flush=True)
            result = subprocess.run(["timeout", f'{script["timeout_seconds"]}s', "node", str(HERE / name)], check=False)
            status = "PASS" if result.returncode == 0 else f"FAIL ({result.returncode})"
            writer.writerow([name, status])
            file.flush()
            if result.returncode:
                failures.append(name)
            print("::endgroup::", flush=True)
    print((output / "signed-in-results.tsv").read_text(), flush=True)
    if failures:
        print(f"Failed signed-in QA: {', '.join(failures)}", file=sys.stderr)
        return 1
    return 0


def verify(bundle, reports):
    identity = provenance(bundle)
    shards, scripts = manifest()
    # Each report must be present exactly once and must use the same bundle.
    expected_dirs = {f"lifequest-signed-in-phase-{i}" for i in range(shards)}
    actual_dirs = {p.name for p in reports.iterdir()}
    if actual_dirs != expected_dirs:
        raise ValueError(f"Shard artifact mismatch: missing={expected_dirs-actual_dirs}, extra={actual_dirs-expected_dirs}")
    seen = set()
    for shard in range(shards):
        root = reports / f"lifequest-signed-in-phase-{shard}"
        receipt = json.loads((root / "signed-in-provenance.json").read_text())
        if receipt != {**identity, "shard": shard}:
            raise ValueError(f"Wrong bundle or shard identity: {shard}")
        with (root / "signed-in-results.tsv").open(newline="") as file:
            rows = list(csv.reader(file, delimiter="\t"))
        expected = [["script", "status"]] + [[s["name"], "PASS"] for s in partition(shard)]
        if rows != expected:
            raise ValueError(f"Missing, failed, duplicated or misplaced test in shard {shard}")
        seen.update(row[0] for row in rows[1:])
    if seen != {s["name"] for s in scripts}:
        raise ValueError("Incomplete signed-in QA")
    print(f"Verified {len(seen)} exact PASS receipts across {shards} shards for {identity['commit']} ({identity['bundle_sha256']})")


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    run_parser = sub.add_parser("run")
    run_parser.add_argument("shard", type=int)
    run_parser.add_argument("bundle", type=Path)
    run_parser.add_argument("output", type=Path)
    verify_parser = sub.add_parser("verify")
    verify_parser.add_argument("bundle", type=Path)
    verify_parser.add_argument("reports", type=Path)
    args = parser.parse_args()
    if args.command == "run":
        sys.exit(run(args.shard, args.bundle, args.output))
    verify(args.bundle, args.reports)


if __name__ == "__main__":
    main()
