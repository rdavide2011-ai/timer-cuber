#!/usr/bin/env bash
# uso: build.sh release|test   -> apk/out/<nome>.apk
set -euo pipefail
MODE=${1:-release}
ROOT=$GITHUB_WORKSPACE
W=$RUNNER_TEMP/cap-$MODE
rm -rf "$W"; mkdir -p "$W/www" "$ROOT/apk/out"
KS="$ROOT/apk/release.keystore"
# la chiave di firma NON sta nel repository: viene creata una volta e conservata nella cache privata di Actions
if [ ! -f "$KS" ]; then keytool -genkeypair -keystore "$KS" -storepass timercuber2026 -keypass timercuber2026 -alias timercuber -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Timer Cuber, O=Davide Riva, C=IT"; fi
cd "$W"
npm init -y >/dev/null
npm i --silent @capacitor/core@6 @capacitor/cli@6 @capacitor/android@6
cp "$ROOT"/index.html "$ROOT"/three.min.js "$ROOT"/*.png "$ROOT"/manifest.webmanifest www/
DEBUGWV=false; [ "$MODE" = test ] && DEBUGWV=true
cat > capacitor.config.json <<EOF
{"appId":"com.timercuber.app","appName":"Timer Cuber","webDir":"www","backgroundColor":"#06070b",
 "server":{"androidScheme":"https"},
 "android":{"allowMixedContent":false,"webContentsDebuggingEnabled":$DEBUGWV}}
EOF
npx cap add android
python3 "$ROOT/apk/patch_android.py" "$W" "$ROOT" "${GITHUB_RUN_NUMBER:-1}"
npx cap sync android
cd android
chmod +x gradlew
./gradlew assembleRelease --no-daemon --console=plain --warning-mode none
UNSIGNED=$(ls app/build/outputs/apk/release/*.apk | head -1)
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
OUT="$ROOT/apk/out/timer-cuber$([ "$MODE" = test ] && echo -test || true).apk"
"$BT/zipalign" -p -f 4 "$UNSIGNED" "$W/aligned.apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:timercuber2026 --key-pass pass:timercuber2026 --ks-key-alias timercuber --out "$OUT" "$W/aligned.apk"
"$BT/apksigner" verify --print-certs "$OUT" | head -3
ls -la "$OUT"
