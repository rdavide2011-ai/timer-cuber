#!/usr/bin/env bash
cd "$GITHUB_WORKSPACE/apk"
adb install -r out/timer-cuber-test.apk
adb logcat -c
sleep 5; adb shell am start -W -n com.timercuber.app/.MainActivity
npm i --silent ws
node cdp_test.js out/report
