#!/usr/bin/env bash
# Prepare only the same API 36 image used by every hosted LifeQuest QA phase.
# Retry installation, never a test, and never touch a developer's SDK.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_OS:-}" == Linux ]] || {
  echo 'This preflight is restricted to the hosted Linux QA runner.' >&2
  exit 2
}
sdk_root="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
[[ -n "$sdk_root" && -d "$sdk_root" ]] || { echo 'Android SDK root missing' >&2; exit 2; }
sdkmanager_bin="$(command -v sdkmanager || true)"
if [[ -z "$sdkmanager_bin" && -x "$sdk_root/cmdline-tools/latest/bin/sdkmanager" ]]; then
  sdkmanager_bin="$sdk_root/cmdline-tools/latest/bin/sdkmanager"
fi
[[ -n "$sdkmanager_bin" ]] || { echo 'Android sdkmanager unavailable' >&2; exit 2; }
package='system-images;android-36;google_apis;x86_64'
image="$sdk_root/system-images/android-36/google_apis/x86_64"
log_dir="${1:?Provide the phase evidence directory}"
mkdir -p "$log_dir"
log="$log_dir/sdk-image-preflight.log"
exec > >(tee "$log") 2>&1
# Metadata plus the actual boot image files must exist. A failed extraction
# must not be reported as ready solely on sdkmanager's exit status.
complete_image() {
  [[ -s "$image/package.xml" && -s "$image/source.properties" &&
     -s "$image/system.img" && -s "$image/ramdisk.img" &&
     -s "$image/kernel-ranchu" && -s "$image/userdata.img" ]]
}
# Installed packages are reported locally; use the exact package ID column.
registered_image() {
  timeout 20s "$sdkmanager_bin" --sdk_root="$sdk_root" --list_installed |
    awk -F '|' -v wanted="$package" '{
      gsub(/^[[:space:]]+|[[:space:]]+$/, "", $1)
      if ($1 == wanted) found=1
    } END { if (!found) exit 1 }'
}
if complete_image && registered_image; then
  echo "SDK_IMAGE_READY: $package (already installed)"
  exit 0
fi
# The emulator action normally accepts licenses itself. Preflight runs first;
# retain sdkmanager's status rather than treating yes(1)'s SIGPIPE as failure.
timeout 60s bash -c 'yes | "$1" --sdk_root="$2" --licenses >/dev/null' bash "$sdkmanager_bin" "$sdk_root"
for attempt in 1 2 3; do
  echo "SDK_IMAGE_INSTALL: attempt $attempt/3"
  # Incomplete but registered packages will otherwise be skipped by
  # sdkmanager. Remove ONLY that exact test image on this disposable runner.
  if registered_image && ! complete_image; then
    echo 'Removing incomplete registered QA system image only.'
    timeout 45s "$sdkmanager_bin" --sdk_root="$sdk_root" --uninstall "$package" ||
      echo 'SDK image uninstall failed; installation will still be checked.'
  fi
  if timeout 180s "$sdkmanager_bin" --sdk_root="$sdk_root" --install "$package" --channel=0 &&
     complete_image && registered_image; then
    echo "SDK_IMAGE_READY: $package (attempt $attempt)"
    exit 0
  fi
  echo "SDK_IMAGE_INCOMPLETE: attempt $attempt did not yield a registered complete image."
  if [[ "$attempt" != 3 ]]; then sleep "$((attempt * 5))"; fi
done
echo 'SDK_IMAGE_PREPARATION_FAILED: no app tests executed.' >&2
exit 1
