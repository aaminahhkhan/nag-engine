#!/usr/bin/env bash
# Build only a standalone CI instrumentation APK. Never linked into LifeQuest.
set -euo pipefail
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Android SDK required}}"
root="$(cd "$(dirname "$0")/../tests/android-live-snapshot" && pwd)"
out="${1:?output directory required}"
mkdir -p "$out/classes" "$out/dex"
platform="$(find "$sdk/platforms" -mindepth 2 -maxdepth 2 -name android.jar | sort -V | tail -n1)"
buildtools="$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n1)"
test -f "$platform" && test -x "$buildtools/d8" && test -x "$buildtools/aapt"
javac -source 8 -target 8 -cp "$platform" -d "$out/classes" "$root/SnapshotInstrumentation.java"
mapfile -t classes < <(find "$out/classes" -name '*.class')
"$buildtools/d8" --min-api 26 --lib "$platform" --output "$out/dex" "${classes[@]}"
"$buildtools/aapt" package -f -M "$root/AndroidManifest.xml" -I "$platform" -F "$out/unsigned.apk"
zip -q -j "$out/unsigned.apk" "$out/dex/classes.dex"
"$buildtools/zipalign" -f 4 "$out/unsigned.apk" "$out/aligned.apk"
keytool -genkeypair -keystore "$out/qa.keystore" -alias qa -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 1 -dname 'CN=Local Synthetic QA' >/dev/null
"$buildtools/apksigner" sign --ks "$out/qa.keystore" --ks-key-alias qa --ks-pass pass:android --key-pass pass:android --out "$out/live-snapshot.apk" "$out/aligned.apk"
"$buildtools/apksigner" verify "$out/live-snapshot.apk"
