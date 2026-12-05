#!/bin/sh
# Compila o plugin de lembretes do iPhone (e uma cópia para Mac, só para o editor/testes não
# reclamarem) e grava em game/addons/ImperioNotify/bin/. Precisa do godot-cpp 4.5:
#   git clone --depth 1 --branch godot-4.5-stable https://github.com/godotengine/godot-cpp.git \
#     /Volumes/MAGALHAES/build-cache/godot-cpp-4.5
set -e
cd "$(dirname "$0")"
HERE=$(pwd)
ROOT=$(cd ../../.. && pwd)
CPP=${GODOT_CPP_DIR:-/Volumes/MAGALHAES/build-cache/godot-cpp-4.5}
OUT="$ROOT/game/addons/ImperioNotify/bin"
WORK=${BUILD_DIR:-/Volumes/MAGALHAES/build-cache/imperio-notify}
mkdir -p "$WORK" "$OUT"

framework() {  # $1 = plataforma (ios|macos), $2 = dylib
  F="$WORK/$1/ImperioNotify.framework"
  rm -rf "$F" && mkdir -p "$F"
  cp "$2" "$F/ImperioNotify"
  MIN=$([ "$1" = ios ] && echo 17.0 || echo 12.0)
  PLAT=$([ "$1" = ios ] && echo iPhoneOS || echo MacOSX)
  cat > "$F/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>ImperioNotify</string>
<key>CFBundleIdentifier</key><string>br.com.imperiodebolso.notify</string>
<key>CFBundleName</key><string>ImperioNotify</string>
<key>CFBundlePackageType</key><string>FMWK</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleSupportedPlatforms</key><array><string>$PLAT</string></array>
<key>MinimumOSVersion</key><string>$MIN</string>
</dict></plist>
PLIST
}

cmake -S "$HERE" -B "$WORK/build-ios" -DGODOT_CPP_DIR="$CPP" -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=17.0 \
  -DCMAKE_OSX_SYSROOT="$(xcrun --sdk iphoneos --show-sdk-path)" > "$WORK/cmake-ios.log"
cmake --build "$WORK/build-ios" -j 8 > "$WORK/build-ios.log"
framework ios "$WORK/build-ios/ImperioNotify"

cmake -S "$HERE" -B "$WORK/build-macos" -DGODOT_CPP_DIR="$CPP" -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0 \
  -DCMAKE_OSX_SYSROOT="$(xcrun --sdk macosx --show-sdk-path)" > "$WORK/cmake-macos.log"
cmake --build "$WORK/build-macos" -j 8 > "$WORK/build-macos.log"
framework macos "$WORK/build-macos/ImperioNotify"

rm -rf "$OUT/ImperioNotify.xcframework" "$OUT/ImperioNotify.framework"
xcodebuild -create-xcframework -framework "$WORK/ios/ImperioNotify.framework" \
  -output "$OUT/ImperioNotify.xcframework" > /dev/null
cp -R "$WORK/macos/ImperioNotify.framework" "$OUT/ImperioNotify.framework"
echo "ImperioNotify compilado em $OUT"
