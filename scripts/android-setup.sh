#!/usr/bin/env bash
# Installs the Android SDK pieces the phone app's test bed needs (ADR 0011):
# command-line tools, platform-tools, the emulator, an API 36 x86_64 image and
# an AVD named "cloudbox". Safe to run again.
set -euo pipefail

SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
API=36
IMAGE="system-images;android-${API};google_apis;x86_64"
TOOLS_ZIP_URL="https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip"

# A JDK for sdkmanager and Gradle: use JAVA_HOME or java on PATH, else a
# user-local Temurin 17 (no sudo).
JDK_DIR="$HOME/.local/share/jdk-17"
if [ -z "${JAVA_HOME:-}" ] && ! command -v java >/dev/null; then
  if [ ! -x "$JDK_DIR/bin/java" ]; then
    tmp="$(mktemp -d)"
    curl -fsSL "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse" -o "$tmp/jdk.tgz"
    mkdir -p "$JDK_DIR"
    tar xzf "$tmp/jdk.tgz" -C "$JDK_DIR" --strip-components=1
    rm -rf "$tmp"
  fi
  export JAVA_HOME="$JDK_DIR"
  export PATH="$JAVA_HOME/bin:$PATH"
fi

mkdir -p "$SDK"
if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
  tmp="$(mktemp -d)"
  curl -fsSL "$TOOLS_ZIP_URL" -o "$tmp/tools.zip"
  unzip -q "$tmp/tools.zip" -d "$tmp"
  mkdir -p "$SDK/cmdline-tools"
  rm -rf "$SDK/cmdline-tools/latest"
  mv "$tmp/cmdline-tools" "$SDK/cmdline-tools/latest"
  rm -rf "$tmp"
fi

export ANDROID_HOME="$SDK"
export PATH="$SDK/cmdline-tools/latest/bin:$SDK/platform-tools:$SDK/emulator:$PATH"

yes | sdkmanager --licenses >/dev/null || true
sdkmanager "platform-tools" "emulator" "platforms;android-${API}" "build-tools;${API}.0.0" "$IMAGE"

if ! emulator -list-avds | grep -qx cloudbox; then
  echo no | avdmanager create avd -n cloudbox -k "$IMAGE" -d pixel_8
fi

cat <<MSG
Android SDK ready in $SDK and AVD "cloudbox" created.
Add to your shell profile:
  export JAVA_HOME="${JAVA_HOME}"
  export ANDROID_HOME="$SDK"
  export PATH="\$JAVA_HOME/bin:\$ANDROID_HOME/cmdline-tools/latest/bin:\$ANDROID_HOME/platform-tools:\$ANDROID_HOME/emulator:\$PATH"
MSG
