#!/usr/bin/env bash
# APK release (R-04): JS bundled in (no Metro), sync config embedded, signed with
# the keystore kept OUTSIDE the repo. R8 is OFF: with it on, Room's
# WorkDatabase_Impl constructor (WorkManager via expo-background-task) is stripped
# and the app crashes at start-up. Usage: pnpm build:apk:release
#   JARS_PROD_SHEET_ID  Sheet ID to embed (required; overrides the dev SHEET_ID in .env)
#   JARS_KEYSTORE_PROPS default ~/.config/jars-android/keystore.properties
#                       (storeFile, storePassword, keyAlias, keyPassword)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROPS="${JARS_KEYSTORE_PROPS:-$HOME/.config/jars-android/keystore.properties}"
: "${JARS_PROD_SHEET_ID:?set JARS_PROD_SHEET_ID to the prod Sheet ID}"
[ -f "$PROPS" ] || { echo "missing $PROPS" >&2; exit 1; }
prop() { grep -E "^$1=" "$PROPS" | cut -d= -f2-; }

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JARS_EMBED_SYNC=1
export SHEET_ID="$JARS_PROD_SHEET_ID" # the real environment wins over .env (app.config.ts)

cd "$ROOT/apps/client"
CI=1 npx expo prebuild -p android --no-install
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
cd android
./gradlew assembleRelease \
  -PreactNativeArchitectures=armeabi-v7a,arm64-v8a \
  -Pandroid.enableMinifyInReleaseBuilds=false \
  -Pandroid.injected.signing.store.file="$(prop storeFile)" \
  -Pandroid.injected.signing.store.password="$(prop storePassword)" \
  -Pandroid.injected.signing.key.alias="$(prop keyAlias)" \
  -Pandroid.injected.signing.key.password="$(prop keyPassword)"
APK=app/build/outputs/apk/release/app-release.apk
APKSIGNER="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)apksigner"
"$APKSIGNER" verify --print-certs "$APK" | grep -m1 "certificate DN"
ls -lh "$APK"
