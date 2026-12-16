#!/usr/bin/env bash
cd "$GITHUB_WORKSPACE/apk"
adb install -r out/timer-cuber-test.apk
adb shell settings put secure immersive_mode_confirmations confirmed || true
adb shell settings put global policy_control "immersive.confirmations=*" || true
adb logcat -c
sleep 5; adb shell am start -W -n com.timercuber.app/.MainActivity
npm i --silent ws
node cdp_test.js out/report
