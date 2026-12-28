#!/bin/sh
# Raccode CLI installer for Linux and macOS — https://raccode.dev
#
#   curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | sh
#
# Environment:
#   RACCODE_INSTALL_DIR  install directory (default: /usr/local/bin if writable, else ~/.local/bin)
#   RACCODE_VERSION      release tag to install, for example v0.1.1 (default: latest release)
set -eu

main() {
  fail() {
    printf 'raccode installer: %s\n' "$*" >&2
    exit 1
  }

  os=$(uname -s)
  arch=$(uname -m)
  case "$os" in
    Linux) platform=linux ;;
    Darwin) platform=macos ;;
    MINGW* | MSYS* | CYGWIN* | Windows_NT)
      fail "This script installs the Linux and macOS builds. In Windows PowerShell run: irm https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.ps1 | iex . Inside WSL, run this script from the Linux shell."
      ;;
    *)
      fail "Unsupported operating system: $os. Supported: Linux, macOS, Windows, WSL."
      ;;
  esac

  case "$arch" in
    x86_64 | amd64) cpu=x86_64 ;;
    aarch64 | arm64) cpu=aarch64 ;;
    *)
      fail "Unsupported architecture: $arch. Supported: x86_64 and arm64/aarch64."
      ;;
  esac

  # Apple Silicon running a shell under Rosetta reports x86_64; install the native build.
  if [ "$platform" = macos ] && [ "$cpu" = x86_64 ]; then
    if [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then
      cpu=aarch64
    fi
  fi

  if [ "$platform" = linux ] || [ "$cpu" = aarch64 ] || [ "$platform" = macos ]; then
    asset="raccode-cli-$platform-$cpu.tar.gz"
  fi

  [ -n "${HOME:-}" ] || fail "HOME is not set."

  for tool in curl tar awk mktemp install mv; do
    command -v "$tool" >/dev/null 2>&1 || fail "Required command not found: $tool"
  done
  if command -v sha256sum >/dev/null 2>&1; then
    sha_tool=sha256sum
  elif command -v shasum >/dev/null 2>&1; then
    sha_tool=shasum
  elif command -v openssl >/dev/null 2>&1; then
    sha_tool=openssl
  else
    fail "No SHA-256 tool found (sha256sum, shasum or openssl)."
  fi

  if [ -n "${RACCODE_VERSION:-}" ]; then
    case "$RACCODE_VERSION" in
      *[!A-Za-z0-9._-]*) fail "Invalid RACCODE_VERSION: $RACCODE_VERSION" ;;
    esac
    base_url="https://github.com/crazymartincrazy/raccode-cli/releases/download/$RACCODE_VERSION"
  else
    base_url="https://github.com/crazymartincrazy/raccode-cli/releases/latest/download"
  fi
  # Test hook: lets the release smoke test serve freshly built archives locally.
  if [ -n "${RACCODE_DOWNLOAD_BASE:-}" ]; then
    base_url=$RACCODE_DOWNLOAD_BASE
  fi

  tmp=$(mktemp -d "${TMPDIR:-/tmp}/raccode-install.XXXXXX")
  staged=""
  trap 'rm -rf "$tmp"; if [ -n "$staged" ]; then rm -f "$staged"; fi' 0
  trap 'exit 1' 1 2 3 15

  download() {
    case "$1" in
      file://*) cp "${1#file://}" "$2" ;;
      *)
        curl --fail --silent --show-error --location \
          --proto '=https' --proto-redir '=https' --tlsv1.2 \
          --retry 3 --output "$2" "$1"
        ;;
    esac
  }

  sha256_of() {
    case "$sha_tool" in
      sha256sum) sha256sum "$1" | awk '{ print $1 }' ;;
      shasum) shasum -a 256 "$1" | awk '{ print $1 }' ;;
      openssl) openssl dgst -sha256 "$1" | awk '{ print $NF }' ;;
    esac
  }

  printf 'Downloading Raccode CLI (%s %s)...\n' "$platform" "$cpu"
  download "$base_url/$asset" "$tmp/$asset" || fail "Failed to download $asset. This release may not include a build for $platform $cpu."
  download "$base_url/SHA256SUMS.txt" "$tmp/SHA256SUMS.txt" || fail "Failed to download SHA256SUMS.txt."

  expected=$(awk -v asset="$asset" '$2 == asset || $2 == "*" asset { count++; hash=$1 } END { if (count != 1) exit 1; print hash }' "$tmp/SHA256SUMS.txt") \
    || fail "SHA256SUMS.txt does not contain exactly one checksum for $asset."
  case "$expected" in
    *[!0-9a-fA-F]*) fail "Invalid SHA-256 checksum." ;;
  esac
  [ "${#expected}" -eq 64 ] || fail "Invalid SHA-256 checksum."

  actual=$(sha256_of "$tmp/$asset")
  expected_lower=$(printf '%s' "$expected" | tr 'A-F' 'a-f')
  actual_lower=$(printf '%s' "$actual" | tr 'A-F' 'a-f')
  [ -n "$actual_lower" ] && [ "$actual_lower" = "$expected_lower" ] \
    || fail "SHA-256 verification failed. Nothing was installed."

  entries=$(tar -tzf "$tmp/$asset") || fail "Could not read the release archive."
  [ "$entries" = "raccode-cli" ] || fail "Unexpected release archive contents."
  tar -xzf "$tmp/$asset" -C "$tmp" raccode-cli
  [ -f "$tmp/raccode-cli" ] && [ ! -L "$tmp/raccode-cli" ] || fail "Release archive does not contain a valid binary."
  chmod 755 "$tmp/raccode-cli"
  # A browser download gets macOS quarantine; curl does not, but clear it if present.
  if [ "$platform" = macos ] && command -v xattr >/dev/null 2>&1; then
    xattr -d com.apple.quarantine "$tmp/raccode-cli" 2>/dev/null || true
  fi
  "$tmp/raccode-cli" --version >/dev/null || fail "The downloaded binary cannot run on this system. Nothing was installed."

  if [ -n "${RACCODE_INSTALL_DIR:-}" ]; then
    install_dir=$RACCODE_INSTALL_DIR
  elif [ -d /usr/local/bin ] && [ -w /usr/local/bin ] && [ -x /usr/local/bin ]; then
    install_dir=/usr/local/bin
  else
    install_dir="$HOME/.local/bin"
  fi

  mkdir -p "$install_dir"
  [ ! -d "$install_dir/raccode-cli" ] || fail "$install_dir/raccode-cli is a directory."
  staged=$(mktemp "$install_dir/.raccode-cli.XXXXXX")
  install -m 755 "$tmp/raccode-cli" "$staged"
  mv -f "$staged" "$install_dir/raccode-cli"
  staged=""

  printf 'Installed %s\n' "$install_dir/raccode-cli"
  "$install_dir/raccode-cli" --version

  case ":$PATH:" in
    *":$install_dir:"*) ;;
    *)
      printf '\n%s is not on your PATH. Add it for the current shell with:\n' "$install_dir"
      printf '  export PATH="%s:$PATH"\n' "$install_dir"
      printf 'To make this permanent, add the same line to your shell profile (for example ~/.bashrc or ~/.zshrc).\n'
      ;;
  esac

  printf '\nGet started: raccode-cli check .\n'
}

main "$@"
