"""Run complete genuine-credential QA groups against one attested web export.

The manifest's Bash blocks are the original independent CI steps. Preserve
the fixture setup, within-group dependencies, environment and all assertions.
Each shard has its own runner/loopback ports. A failure is never a PASS and
does not prevent the remaining independent groups from running.
"""
import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
MANIFEST = HERE / "credentialBrowserManifest.json"

def sha256_file(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()

def load_plan(path=MANIFEST):
    raw = path.read_bytes()
    data = json.loads(raw)
    if set(data) != {"version", "shards", "groups"} or data["version"] != 1:
        raise ValueError("Unsupported credential manifest")
    shards, groups = data["shards"], data["groups"]
    if type(shards) is not int or not 1 <= shards <= 12 or not isinstance(groups, list) or not shards <= len(groups):
        raise ValueError("Invalid credential shard count")
    names = set()
    for i, group in enumerate(groups, 1):
        if not isinstance(group, dict) or set(group) != {"id", "name", "env", "timeout_seconds", "lines"}:
            raise ValueError(f"Invalid credential group {i}")
        name, env, seconds, lines = group["name"], group["env"], group["timeout_seconds"], group["lines"]
        if (group["id"] != f"credential-{i:03d}" or not isinstance(name, str) or not name.strip() or name in names
            or any(ord(c) < 32 for c in name) or not isinstance(env, dict)
            or any(not re.fullmatch(r"LIFEQUEST_QA_[A-Z0-9_]+", k) or not isinstance(v, str) or "\0" in v for k, v in env.items())
            or type(seconds) is not int or not 30 <= seconds <= 1200
            or not isinstance(lines, list) or not lines or any(not isinstance(s, str) or "\n" in s or "\0" in s for s in lines)
            or lines[0] != "set -euo pipefail"
            or not scripts_for_group(group)):
            raise ValueError(f"Invalid or duplicate credential group: {i}")
        if any(not (HERE / script).is_file() for script in scripts_for_group(group)):
            raise ValueError(f"Missing credential test file in {group['id']}")
        names.add(name)
    return shards, groups, hashlib.sha256(raw).hexdigest()

def scripts_for_group(group):
    """Keep even deliberate repeated calls; don't dedup the two auth groups."""
    shell = "\n".join(group["lines"])
    scripts = re.findall(r"\bnode apps/mobile/tests/([A-Za-z0-9]+BrowserSmoke\.cjs)\b", shell)
    # The real-clock group uses a quoted filename expanded by its loop.
    if 'node "apps/mobile/tests/signedIn${scenario}BrowserSmoke.cjs"' in shell:
        pairs = re.search(r"^for pair in (.+); do$", shell, re.M)
        if not pairs:
            raise ValueError("Dynamic credential group has no explicit cases")
        for pair in pairs[1].split():
            m = re.fullmatch(r"[a-z-]+:([A-Za-z0-9]+)", pair)
            if not m:
                raise ValueError("Invalid real-clock credential case")
            scripts.append(f"signedIn{m[1]}BrowserSmoke.cjs")
    return scripts

def weight(group):
    shell = "\n".join(group["lines"])
    # Most steps perform each original script at 320/390/430. The real-clock
    # reaction group does each of its named cases once.
    return len(scripts_for_group(group)) * (3 if "for width in 320 390 430; do" in shell else 1)

def partitions(shards, groups):
    assigned = [[] for _ in range(shards)]
    loads = [0] * shards
    # Balance the heavy original multi-test groups without splitting their
    # shared fixture contracts. Keep original order within each shard.
    for group in sorted(groups, key=lambda g: (-weight(g), g["id"])):
        i = min(range(shards), key=lambda i: (loads[i], i))
        assigned[i].append(group)
        loads[i] += weight(group)
    return [sorted(rows, key=lambda g: g["id"]) for rows in assigned]

def provenance(bundle, manifest_digest):
    commit = (bundle / "commit.txt").read_text().strip()
    match = re.fullmatch(r"([0-9a-f]{64})  web\.tar\.gz", (bundle / "sha256.txt").read_text().strip())
    if not re.fullmatch(r"[0-9a-f]{40}", commit) or commit != os.environ.get("GITHUB_SHA") or not match:
        raise ValueError("Invalid credential bundle commit/digest")
    if sha256_file(bundle / "web.tar.gz") != match[1]:
        raise ValueError("Credential archive digest mismatch")
    return {"commit": commit, "bundle_sha256": match[1], "manifest_sha256": manifest_digest}

def clean_group(pid):
    """Terminate only processes in the dedicated group created for this test.
    The Bash blocks already have EXIT traps. This also removes their own
    server or fixture after an unexpected timeout, not arbitrary processes.
    """
    try:
        os.killpg(pid, signal.SIGTERM)
    except ProcessLookupError:
        return
    # The normal EXIT traps kill the loopback servers, but do not wait for
    # every child. Allow the old listener to release the same port before
    # the next group. Reap/kill only this process session if it lingers.
    deadline = time.monotonic() + 2
    while time.monotonic() < deadline:
        try:
            os.killpg(pid, 0)
        except ProcessLookupError:
            return
        time.sleep(.05)
    try:
        os.killpg(pid, signal.SIGKILL)
    except ProcessLookupError:
        pass

def execute_group(group):
    shell = "\n".join(group["lines"]) + "\n"
    env = {**os.environ, **group["env"]}
    # A real-clock group explicitly unsets this itself. More generally, each
    # shell starts with an independent environment, not a previous group's.
    for key in list(env):
        if key.startswith("LIFEQUEST_QA_") and key not in group["env"]:
            # Do not inherit per-scenario knobs from a previous or external
            # run. The literal Bash block can explicitly set them if needed.
            del env[key]
    try:
        proc = subprocess.Popen(["bash", "-c", shell], env=env, start_new_session=True)
    except OSError as exc:
        print(f"Could not start credential QA: {exc}", file=sys.stderr, flush=True)
        return 127
    try:
        return proc.wait(timeout=group["timeout_seconds"])
    except subprocess.TimeoutExpired:
        print(f"Credential group timed out: {group['id']} ({group['timeout_seconds']}s)", file=sys.stderr, flush=True)
        clean_group(proc.pid)
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            pass
        # A descendant may still hold the fixture port after Bash exits.
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        proc.wait()
        return 124
    finally:
        clean_group(proc.pid)

def run(shard, bundle, output, path=MANIFEST):
    shards, groups, digest = load_plan(path)
    if not 0 <= shard < shards:
        raise ValueError("Invalid credential shard")
    identity = provenance(bundle, digest)
    assigned = partitions(shards, groups)[shard]
    output.mkdir(parents=True, exist_ok=True)
    (output / "credential-provenance.json").write_text(json.dumps({**identity, "shard": shard}) + "\n")
    failed = []
    with (output / "credential-results.tsv").open("w", newline="") as file:
        writer = csv.writer(file, delimiter="\t", lineterminator="\n")
        writer.writerow(["group", "name", "status"])
        file.flush()
        for group in assigned:
            print(f"::group::{group['id']} · {group['name']}", flush=True)
            try:
                result = execute_group(group)
                status = "PASS" if result == 0 else f"FAIL ({result})"
            except Exception as exc:
                print(f"Credential group error: {exc}", file=sys.stderr, flush=True)
                status = "FAIL (runner error)"
            writer.writerow([group["id"], group["name"], status])
            file.flush()
            if status != "PASS":
                failed.append(group["id"])
            print("::endgroup::", flush=True)
    print((output / "credential-results.tsv").read_text(), flush=True)
    if failed:
        print(f"Failed credential QA groups: {', '.join(failed)}", file=sys.stderr)
        return 1
    return 0

def verify(bundle, reports, path=MANIFEST):
    shards, groups, digest = load_plan(path)
    identity = provenance(bundle, digest)
    assigned = partitions(shards, groups)
    expected_dirs = {f"lifequest-credential-web-phase-{i}" for i in range(shards)}
    actual_dirs = {p.name for p in reports.iterdir()}
    if actual_dirs != expected_dirs:
        raise ValueError(f"Credential shard artifacts mismatch: missing={expected_dirs-actual_dirs}, extra={actual_dirs-expected_dirs}")
    seen = set()
    for shard in range(shards):
        root = reports / f"lifequest-credential-web-phase-{shard}"
        receipt = json.loads((root / "credential-provenance.json").read_text())
        if receipt != {**identity, "shard": shard}:
            raise ValueError(f"Wrong credential bundle, manifest or shard: {shard}")
        with (root / "credential-results.tsv").open(newline="") as file:
            rows = list(csv.reader(file, delimiter="\t"))
        expected = [["group", "name", "status"]] + [[g["id"], g["name"], "PASS"] for g in assigned[shard]]
        if rows != expected:
            raise ValueError(f"Missing, failed, duplicate or misplaced credential group in shard {shard}")
        seen.update(row[0] for row in rows[1:])
    if seen != {g["id"] for g in groups}:
        raise ValueError("Incomplete credential QA")
    print(f"Verified {len(seen)} exact PASS receipts across {shards} credential shards for {identity['commit']} ({identity['bundle_sha256']})")

def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("run")
    p.add_argument("shard", type=int)
    p.add_argument("bundle", type=Path)
    p.add_argument("output", type=Path)
    p = sub.add_parser("verify")
    p.add_argument("bundle", type=Path)
    p.add_argument("reports", type=Path)
    p = sub.add_parser("plan")
    args = parser.parse_args()
    if args.command == "run":
        sys.exit(run(args.shard, args.bundle, args.output))
    elif args.command == "verify":
        verify(args.bundle, args.reports)
    else:
        shards, groups, digest = load_plan()
        for i, rows in enumerate(partitions(shards, groups)):
            print(f"Shard {i}: {len(rows)} groups, weight {sum(weight(g) for g in rows)}")
            for g in rows:
                print(f"  {g['id']} {g['name']}")
        print(f"Manifest {digest}")

if __name__ == "__main__":
    main()
