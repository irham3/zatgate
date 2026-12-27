#!/bin/sh
# Installs the Zatgate watcher. It picks the file for this computer, checks its SHA-256 and puts it in ~/.local/bin.
# Files and checksums: https://github.com/irham3/zatgate/releases/latest
set -eu

base="${ZATGATE_BASE:-https://github.com/irham3/zatgate/releases/latest/download}"
dir="${ZATGATE_DIR:-$HOME/.local/bin}"

stop() {
  echo "zatgate: $1" >&2
  exit 1
}

case "$(uname -s)" in
  Darwin) os=macos ;;
  Linux) os=linux ;;
  *) stop "this script is for macOS and Linux. On Windows, run in PowerShell: irm https://zatgate.pages.dev/install.ps1 | iex" ;;
esac
case "$(uname -m)" in
  arm64 | aarch64) arch=arm64 ;;
  x86_64 | amd64) arch=x64 ;;
  *) stop "there is no file for a $(uname -m) processor" ;;
esac
if [ "$os" = linux ] && ldd --version 2>&1 | grep -qi musl; then
  stop "this Linux uses musl, and the file needs glibc (Debian, Ubuntu, Fedora and similar)"
fi

file="zatgate-$os-$arch.tar.gz"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "Downloading $file"
curl -fsSL "$base/$file" -o "$tmp/$file" || stop "could not download $base/$file"
curl -fsSL "$base/SHA256SUMS" -o "$tmp/SHA256SUMS" || stop "could not download the checksums"

want="$(awk -v name="$file" '$2 == name { print $1 }' "$tmp/SHA256SUMS")"
if command -v sha256sum >/dev/null; then
  have="$(sha256sum "$tmp/$file" | cut -d ' ' -f 1)"
else
  have="$(shasum -a 256 "$tmp/$file" | cut -d ' ' -f 1)"
fi
[ -n "$want" ] && [ "$want" = "$have" ] || stop "the checksum does not match, so nothing was installed"

tar -xzf "$tmp/$file" -C "$tmp"
mkdir -p "$dir"
mv "$tmp/zatgate" "$dir/zatgate"

echo "Installed $dir/zatgate"
case ":$PATH:" in
  *":$dir:"*) echo "Try it: zatgate check" ;;
  *) echo "Your shell does not look in that folder yet. Run this, and add it to your shell's profile to keep it:"
     echo "  export PATH=\"$dir:\$PATH\""
     echo "Then try: zatgate check" ;;
esac
