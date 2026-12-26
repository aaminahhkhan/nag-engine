#!/usr/bin/env bash
# Run the actual Kotlin source without AGP variant assumptions or unverified
# downloads. The official hosted Ubuntu image includes kotlinc.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
SOURCES="$ROOT/modules/selected-usage/android/src"
POLICY="$SOURCES/main/java/expo/modules/selectedusage/SelectedUsageLivePolicy.kt"
TEST="$SOURCES/test/java/expo/modules/selectedusage/SelectedUsageLivePolicyTest.kt"
if command -v kotlinc >/dev/null; then
  kotlinc -version
  kotlinc "$POLICY" "$TEST" -include-runtime -d "$WORK/tests.jar"
  java -jar "$WORK/tests.jar"
elif [[ -n "${LQ_KOTLIN_COMPILER_HOME:-}" ]]; then
  # Local deterministic fallback for an already installed, verified compiler.
  COMPILER="$LQ_KOTLIN_COMPILER_HOME"
  STDLIB="$(find "$COMPILER" -maxdepth 1 -name 'kotlin-stdlib-*.jar' -print -quit)"
  test -n "$STDLIB"
  java -cp "$COMPILER/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect \
    -classpath "$STDLIB" -d "$WORK/tests.jar" "$POLICY" "$TEST"
  java -cp "$WORK/tests.jar:$STDLIB" expo.modules.selectedusage.SelectedUsageLivePolicyTestKt
else
  echo "Kotlin compiler unavailable; cannot execute native timing policy checks." >&2
  exit 1
fi
