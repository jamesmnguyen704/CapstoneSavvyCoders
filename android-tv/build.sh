#!/usr/bin/env bash
# Builds android-tv/build/cinemetrics-tv.apk with the bare Android build
# tools — no Android Studio, no Gradle. Runs in Git Bash on Windows.
#
# Needs:
#   - A JDK 17+ on PATH (javac, keytool)
#   - ANDROID_SDK (default: ~/android-sdk) containing
#       build-tools/<any>/   (aapt2, d8, zipalign, apksigner)  — build-tools_r35.0.1_windows.zip
#       platforms/android-35/android.jar                        — platform-35_r02.zip
#     both straight from https://dl.google.com/android/repository/
#
# Signing uses a local debug keystore OUTSIDE the repo
# (~/.android/cinemetrics-debug.keystore). Keep it: Android refuses to
# install an update signed with a different key.
set -euo pipefail

cd "$(dirname "$0")"
VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-0.1.0}"
SDK="${ANDROID_SDK:-$HOME/android-sdk}"
BT="$(ls -d "$SDK"/build-tools/*/ | sort | tail -1)"
JAR="$SDK/platforms/android-35/android.jar"
KS="${KEYSTORE:-$HOME/.android/cinemetrics-debug.keystore}"
EXE=""; [[ "${OS:-}" == "Windows_NT" ]] && EXE=".exe"
BAT=""; [[ "${OS:-}" == "Windows_NT" ]] && BAT=".bat"

[[ -f "$JAR" ]] || { echo "missing $JAR"; exit 1; }
rm -rf build && mkdir -p build/gen build/classes build/dex

echo "› aapt2 compile + link"
# START_URL bakes a different default URL in (e.g. the dev server over
# `adb reverse`): START_URL=http://localhost:1234/big-screen bash build.sh
cp -r res build/res
if [[ -n "${START_URL:-}" ]]; then
  sed -i "s#<string name=\"default_url\">[^<]*</string>#<string name=\"default_url\">${START_URL}</string>#" build/res/values/strings.xml
  echo "  default_url = $START_URL"
fi
"$BT/aapt2$EXE" compile --dir build/res -o build/res.zip
"$BT/aapt2$EXE" link -I "$JAR" --manifest AndroidManifest.xml \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  --java build/gen -o build/base.apk build/res.zip

echo "› javac"
javac -nowarn -Xlint:-options --release 11 -classpath "$JAR" -d build/classes \
  $(find src build/gen -name '*.java') 2>&1 | grep -v "^Note:" || true
# --release hides android.jar's API from javac on some JDKs; fall back.
if ! ls build/classes/com/cinemetrics/bigscreen/MainActivity.class >/dev/null 2>&1; then
  javac -nowarn -Xlint:-options -source 11 -target 11 -bootclasspath "$JAR" -d build/classes \
    $(find src build/gen -name '*.java')
fi

echo "› d8"
"$BT/d8$BAT" --release --min-api 24 --lib "$JAR" --output build/dex \
  $(find build/classes -name '*.class')

echo "› package + align + sign"
cp build/base.apk build/unsigned.apk
(cd build/dex && "$BT/aapt$EXE" add ../unsigned.apk classes.dex >/dev/null)
"$BT/zipalign$EXE" -f -p 4 build/unsigned.apk build/aligned.apk
if [[ ! -f "$KS" ]]; then
  mkdir -p "$(dirname "$KS")"
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android \
    -alias cinemetrics -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Cinemetrics TV debug" >/dev/null 2>&1
fi
"$BT/apksigner$BAT" sign --ks "$KS" --ks-pass pass:android --ks-key-alias cinemetrics \
  --out build/cinemetrics-tv.apk build/aligned.apk
"$BT/apksigner$BAT" verify build/cinemetrics-tv.apk

ls -la build/cinemetrics-tv.apk
echo "✓ build/cinemetrics-tv.apk"
