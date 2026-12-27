#!/bin/bash
set -eu
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-$HOME/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="$JAVA_HOME/bin:$sdk/build-tools/36.0.0:$PATH"
platform="$sdk/platforms/android-36/android.jar"
cache="$HOME/.gradle/caches/modules-2/files-2.1"
http="${OKHTTP_JAR:-$HOME/Applications/Android Studio.app/Contents/plugins/gemini/lib/okhttp-4.12.0.jar}"
io=$(find "$cache/com.squareup.okio/okio-jvm/3.9.1" -name 'okio-jvm-3.9.1.jar' -print -quit)
kt=$(find "$cache/org.jetbrains.kotlin/kotlin-stdlib/1.9.0" -name 'kotlin-stdlib-1.9.0.jar' -print -quit)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work"/{assets/sweep,assets/concepts,classes,dex}
cp ../concepts/{precision,style}.css "$work/assets/concepts/"
cp ../sweep/{index.html,sweep.js,sweep.css,cook-simulator.js} "$work/assets/sweep/"
cp mobile.js "$work/assets/sweep/"
sed -i '' 's|<script src="sweep.js">|<script src="mobile.js"></script><script src="sweep.js">|;s/Reconnect P2/ThermoMaven sign-in/;s/Connect or manage Traeger/Traeger sign-in/' "$work/assets/sweep/index.html"
cat mobile.css >> "$work/assets/sweep/sweep.css"
cp -R res "$work/res"
mkdir -p "$work/res/drawable-nodpi"
cp ../sweep/iron-maven.png "$work/res/drawable-nodpi/iron_maven.png"
aapt2 compile --dir "$work/res" -o "$work/res.zip"
aapt2 link --java "$work" -I "$platform" --manifest AndroidManifest.xml -A "$work/assets" -o "$work/app.apk" "$work/res.zip"
javac --release 11 -cp "$platform:$http:$io:$kt" -d "$work/classes" "$work/local/sweep/monitor/R.java" src/*.java
jar cf "$work/classes.jar" -C "$work/classes" .
d8 --min-api 28 --lib "$platform" --output "$work/dex" "$work/classes.jar" "$http" "$io" "$kt"
(cd "$work/dex"; zip -q "$work/app.apk" classes*.dex)
zipalign -f 4 "$work/app.apk" "$work/aligned.apk"
apksigner sign --ks "$HOME/.android/debug.keystore" --ks-key-alias androiddebugkey --ks-pass pass:android --out "Iron Maven.apk" "$work/aligned.apk"
apksigner verify --verbose "Iron Maven.apk"
aapt dump badging "Iron Maven.apk" | head -6
