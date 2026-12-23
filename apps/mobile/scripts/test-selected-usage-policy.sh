#!/usr/bin/env bash
# Test the actual Kotlin service policy independently of AGP's generated
# library variants. Pin and verify every downloaded JVM test tool artifact.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
BASE=https://repo.maven.apache.org/maven2
fetch() {
  local path="$1" checksum="$2" target="$WORK/${1##*/}"
  curl --fail --silent --show-error --retry 3 --max-time 90 "$BASE/$path" -o "$target"
  echo "$checksum  $target" | sha256sum --check --status
}
fetch org/jetbrains/kotlin/kotlin-compiler-embeddable/2.2.21/kotlin-compiler-embeddable-2.2.21.jar 9588fa696ac5507af764fd5660df6894185e12704ec1bc3f5cb772af4987f295
fetch org/jetbrains/kotlin/kotlin-stdlib/2.2.21/kotlin-stdlib-2.2.21.jar 6558a3d233da56a20934b32159f9db5f86ed5816ef098f78a2c223dc6abb79dd
fetch org/jetbrains/kotlin/kotlin-script-runtime/2.2.21/kotlin-script-runtime-2.2.21.jar 2b1519b427b514d1536c1b425674b03fe914af637924028e9959c6625442df51
fetch org/jetbrains/kotlin/kotlin-reflect/1.6.10/kotlin-reflect-1.6.10.jar 3277ac102ae17aad10a55abec75ff5696c8d109790396434b496e75087854203
fetch org/jetbrains/kotlin/kotlin-daemon-embeddable/2.2.21/kotlin-daemon-embeddable-2.2.21.jar 91c0673c22e44b054ae0314d323860ebe1f3aff3f0ebc74fff82c4733dde09be
fetch org/jetbrains/kotlinx/kotlinx-coroutines-core-jvm/1.8.0/kotlinx-coroutines-core-jvm-1.8.0.jar 9860906a1937490bf5f3b06d2f0e10ef451e65b95b269f22daf68a3d1f5065c5
fetch org/jetbrains/annotations/13.0/annotations-13.0.jar ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478
fetch junit/junit/4.13.2/junit-4.13.2.jar 8e495b634469d64fb8acfa3495a065cbacc8a0fff55ce1e31007be4c16dc57d3
fetch org/hamcrest/hamcrest-core/1.3/hamcrest-core-1.3.jar 66fdef91e9739348df7a096aa384a5685f4e875584cce89386a7a47251c4d8e9
SOURCES="$ROOT/modules/selected-usage/android/src"
java -cp "$WORK/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect \
  -classpath "$WORK/kotlin-stdlib-2.2.21.jar:$WORK/junit-4.13.2.jar" -d "$WORK/tests.jar" \
  "$SOURCES/main/java/expo/modules/selectedusage/SelectedUsageLivePolicy.kt" \
  "$SOURCES/test/java/expo/modules/selectedusage/SelectedUsageLivePolicyTest.kt"
java -cp "$WORK/*" org.junit.runner.JUnitCore expo.modules.selectedusage.SelectedUsageLivePolicyTest
