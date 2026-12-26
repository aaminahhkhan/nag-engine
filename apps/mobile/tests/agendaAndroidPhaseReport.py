"""Validate actual native phase reports; no missing, duplicate or partial pass."""
from pathlib import Path
import re
import sys
from agendaAndroidSmoke import AGENDA_QA_PHASES, AGENDA_QA_STAGES

PREFIX="lifequest-agenda-android-qa-phase-"

def check_reports(root):
    root=Path(root)
    expected_folders={PREFIX+phase for phase in AGENDA_QA_PHASES}
    observed_folders={p.name for p in root.iterdir() if p.is_dir() and p.name.startswith(PREFIX)}
    if observed_folders!=expected_folders:
        raise AssertionError("Missing or unexpected Agenda phase evidence: "+str(sorted(expected_folders^observed_folders)))
    stage_report={}
    reference=None
    for phase,stages in AGENDA_QA_PHASES.items():
        folder=root/(PREFIX+phase)
        manifest=(folder/"native-phase.txt").read_text(encoding="utf-8").splitlines()
        if manifest!=[phase,*stages]:
            raise AssertionError("Wrong phase manifest: "+phase)
        lines=(folder/"native-stage-results.tsv").read_text(encoding="utf-8").splitlines()
        if lines!=["stage\tstatus",*(stage+"\tPASS" for stage in stages)]:
            raise AssertionError("Missing, unexpected or failed native stage: "+phase)
        hashes=(folder/"sha256.txt").read_text(encoding="utf-8").splitlines()
        filenames=set()
        for line in hashes:
            match=re.fullmatch(r"([0-9a-f]{64})  /tmp/lifequest-agenda-binaries/(app-release\.apk|live-snapshot\.apk)",line)
            if not match or match[2] in filenames:
                raise AssertionError("Malformed or duplicate QA binary digest: "+phase)
            filenames.add(match[2])
        if filenames!={"app-release.apk","live-snapshot.apk"}:
            raise AssertionError("Missing QA binary digest: "+phase)
        if reference is None:
            reference=sorted(hashes)
        elif sorted(hashes)!=reference:
            raise AssertionError("Native phases used different QA binaries: "+phase)
        for stage in stages:
            if stage in stage_report:
                raise AssertionError("Duplicate native stage: "+stage)
            stage_report[stage]="PASS"
    if set(stage_report)!=set(AGENDA_QA_STAGES) or len(stage_report)!=len(AGENDA_QA_STAGES):
        raise AssertionError("Incomplete Agenda native acceptance")
    return [(stage,stage_report[stage]) for stage in AGENDA_QA_STAGES]

if __name__=="__main__":
    for stage,status in check_reports(sys.argv[1]):
        print(stage+"\t"+status)
    print("PASS: all nine exact native Agenda stages on one verified QA build")
