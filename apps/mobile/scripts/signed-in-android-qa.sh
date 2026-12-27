#!/usr/bin/env bash
set -euo pipefail
mkdir -p /tmp/lifequest-signed-in-android
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == reminders || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  export LIFEQUEST_QA_PLANNER_ALERTS=1
fi
python3 apps/mobile/tests/signedInFixture.py >/tmp/lifequest-signed-in-android/fixture.log 2>&1 &
fixture=$!
trap 'kill "$fixture" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
  if curl -fsS http://127.0.0.1:18765/health; then break; fi
  sleep 1
done
curl -fsS http://127.0.0.1:18765/health
python3 apps/mobile/tests/signedInAndroidSmoke.py "${LIFEQUEST_QA_APK:-apps/mobile/android/app/build/outputs/apk/release/app-release.apk}"
