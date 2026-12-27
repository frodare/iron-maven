# Sourced by the offline instrumentation suites from the project root.
case "${1:-}" in emulator-*) target="$1";; *) echo "Specify an Android emulator" >&2; exit 1;; esac
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
test_adb(){ "$sdk/platform-tools/adb" -s "$target" "$@"; }
pkg="local.sweep.monitor.${fixture}fixture"
work=$(mktemp -d)
installed=false
cleanup_fixture(){
    if "$installed"; then test_adb uninstall "$pkg" >/dev/null; fi
    rm -rf "$work"
}
trap cleanup_fixture EXIT
mkdir -p "$work"/{android,concepts,sweep}
cp -R android/{AndroidManifest.xml,src,res,mobile.js,mobile.css,build.sh} "$work/android/"
cp concepts/{precision,style}.css "$work/concepts/"
cp sweep/{index.html,sweep.css,sweep.js,cook-simulator.js,iron-maven.png} "$work/sweep/"
cd "$work/android"
sed -i '' "s/aapt2 link --java/aapt2 link --rename-manifest-package $pkg --java/" build.sh
sed -i '' '/android.permission.INTERNET/d' AndroidManifest.xml
install_fixture(){
    bash build.sh
    # Verify the built artifact before installing or scheduling cleanup.
    local info
    info=$("$sdk/build-tools/36.0.0/aapt" dump badging "Iron Maven.apk")
    grep -Fq "package: name='$pkg'" <<<"$info" || exit 1
    if grep -Fq android.permission.INTERNET <<<"$info"; then exit 1; fi
    test_adb install --no-incremental -R -g "Iron Maven.apk"
    installed=true
    test_adb shell input keyevent KEYCODE_WAKEUP
    test_adb shell wm dismiss-keyguard
}
launch(){ test_adb shell am start -W -n "$pkg/local.sweep.monitor.Main" "$@"; }
