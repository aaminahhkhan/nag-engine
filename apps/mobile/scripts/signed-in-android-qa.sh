#!/usr/bin/env bash
set -euo pipefail
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "domain-outcomes" || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "all" ]]; then
  export LIFEQUEST_QA_PRAYER_PHONE_ALERTS=1
  export LIFEQUEST_QA_TOMORROW_PRAYER=1
fi
mkdir -p /tmp/lifequest-signed-in-android
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == reminders || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  export LIFEQUEST_QA_PLANNER_ALERTS=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == planning-review || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  # Only the fictional fresh owner can opt in to the isolated card cue.
  export LIFEQUEST_QA_EXAM_CUE=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "chat-tools" || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "all" ]]; then
  export LIFEQUEST_QA_PASSWORD_RECOVERY=1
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
