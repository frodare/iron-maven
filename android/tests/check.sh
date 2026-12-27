#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-$HOME/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="$JAVA_HOME/bin:$sdk/build-tools/36.0.0:$sdk/platform-tools:$PATH"
target="${1:?Pass a disposable test emulator serial}"
case "$target" in emulator-*) ;; *) exit 1;; esac
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
platform="$sdk/platforms/android-36/android.jar"
mkdir "$work/classes"
cache="$HOME/.gradle/caches/modules-2/files-2.1"
http="${OKHTTP_JAR:-$HOME/Applications/Android Studio.app/Contents/plugins/gemini/lib/okhttp-4.12.0.jar}"
io=$(find "$cache/com.squareup.okio/okio-jvm/3.9.1" -name 'okio-jvm-3.9.1.jar' -print -quit)
kt=$(find "$cache/org.jetbrains.kotlin/kotlin-stdlib/1.9.0" -name 'kotlin-stdlib-1.9.0.jar' -print -quit)
javac --release 11 -cp "$platform:$kt:$io:$http" -d "$work/classes" src/{Feed,Readings,Mqtt,Setpoint,GrillMode}.java tests/Checks.java
d8 --min-api 28 --lib "$platform" --output "$work/check.jar" "$work/classes/local/sweep/monitor/Checks.class"
# Load the exact APK under review without installing over an active monitor.
remote=$(adb -s "$target" shell mktemp -d /data/local/tmp/iron-maven.XXXXXX | tr -d '\r')
[[ "$remote" =~ ^/data/local/tmp/iron-maven[.][a-zA-Z0-9]+$ ]] || exit 1
cleanup_checks(){
    adb -s "$target" shell rm -f "$remote/check.jar" "$remote/app.apk"
    adb -s "$target" shell rmdir "$remote"
    rm -rf "$work"
}
trap cleanup_checks EXIT
adb -s "$target" push "$work/check.jar" "$remote/check.jar"
adb -s "$target" push "Iron Maven.apk" "$remote/app.apk"
adb -s "$target" shell "chmod 444 $remote/check.jar $remote/app.apk && CLASSPATH=$remote/check.jar:$remote/app.apk app_process / local.sweep.monitor.Checks"
