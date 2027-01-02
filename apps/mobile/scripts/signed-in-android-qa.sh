#!/usr/bin/env bash
set -euo pipefail
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "domain-outcomes" || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "all" ]]; then
  export LIFEQUEST_QA_PRAYER_PHONE_ALERTS=1
  export LIFEQUEST_QA_TOMORROW_PRAYER=1
  export LIFEQUEST_QA_TRUST_HISTORY=1
  export LIFEQUEST_QA_CHAT_ROUTINE_STOP=1
fi
mkdir -p /tmp/lifequest-signed-in-android
# A long installed campaign must not accidentally switch its fixture day.
# Only the isolated GitHub emulator may set a safe initial UTC origin; its wall
# clock ticks normally. Local/physical runs retain their real system clock.
if [[ "${LIFEQUEST_QA_NATIVE_CLOCK_ANCHOR:-0}" == 1 ]]; then
  unset LIFEQUEST_QA_FIXED_NOW
  if ! LIFEQUEST_QA_NATIVE_CLOCK_OFFSET_SECONDS=$(python3 apps/mobile/tests/prepareNativeQaClock.py 2>/tmp/lifequest-signed-in-android/native-clock-preflight.log); then
    cat /tmp/lifequest-signed-in-android/native-clock-preflight.log >&2
    exit 1
  fi
  export LIFEQUEST_QA_NATIVE_CLOCK_OFFSET_SECONDS
  cat /tmp/lifequest-signed-in-android/native-clock-preflight.log
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == reminders || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  export LIFEQUEST_QA_PLANNER_ALERTS=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == planning-review || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  # Only the fictional fresh owner can opt in to the isolated card cue.
  export LIFEQUEST_QA_EXAM_CUE=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "chat-tools" || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == "all" ]]; then
  export LIFEQUEST_QA_PASSWORD_RECOVERY=1
  export LIFEQUEST_QA_ACCOUNT_ARCHIVE=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == personal-history || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  # Fictional receipts are visible without changing any existing fixture balance.
  export LIFEQUEST_QA_NATIVE_WALLET_HISTORY=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == personal-history ]]; then
  export LIFEQUEST_QA_PROOF_LIBRARY=1
fi
if [[ "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == reactions || "${LIFEQUEST_NATIVE_QA_PHASE:-all}" == all ]]; then
  export LIFEQUEST_QA_NAG_RECEIPT_REVIEW=1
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
