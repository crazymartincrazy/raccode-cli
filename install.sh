#!/bin/sh
# Raccode CLI installer — https://raccode.dev
set -eu

main() {
  fail() {
    printf 'raccode installer: %s\n' "$*" >&2
    exit 1
  }

  os=$(uname -s)
  arch=$(uname -m)
  case "$os" in
    Linux) ;;
    Darwin)
      fail "macOS is not supported by this release. Raccode CLI is currently available for Linux x86_64. See https://raccode.dev for alternatives."
      ;;
    MINGW*|MSYS*|CYGWIN*|Windows_NT)
      fail "Native Windows is not supported by this release. Run this installer inside WSL (Linux x86_64), or see https://raccode.dev."
      ;;
    *)
      fail "Unsupported operating system: $os. Raccode CLI is currently available for Linux x86_64."
      ;;
  esac

  case "$arch" in
    x86_64|amd64) ;;
    *)
      fail "Unsupported architecture: $arch. Raccode CLI is currently available for Linux x86_64."
      ;;
  esac

  [ -n "${HOME:-}" ] || fail "HOME is not set."

  for tool in curl tar awk sha256sum mktemp install mv; do
    command -v "$tool" >/dev/null 2>&1 || fail "Required command not found: $tool"
  done

  base_url="https://github.com/crazymartincrazy/raccode-cli/releases/latest/download"
  asset="raccode-cli-linux-x86_64.tar.gz"

  tmp=$(mktemp -d "${TMPDIR:-/tmp}/raccode-install.XXXXXX")
  staged=""
  trap 'rm -rf "$tmp"; if [ -n "$staged" ]; then rm -f "$staged"; fi' 0
  trap 'exit 1' 1 2 3 15

  download() {
    curl --fail --silent --show-error --location \
      --proto '=https' --proto-redir '=https' --tlsv1.2 \
      --retry 3 --output "$2" "$1"
  }

  printf 'Downloading Raccode CLI...\n'
  download "$base_url/$asset" "$tmp/$asset" || fail "Failed to download $asset."
  download "$base_url/SHA256SUMS.txt" "$tmp/SHA256SUMS.txt" || fail "Failed to download SHA256SUMS.txt."

  expected=$(awk -v asset="$asset" '$2 == asset { count++; hash=$1 } END { if (count != 1) exit 1; print hash }' "$tmp/SHA256SUMS.txt") \
    || fail "SHA256SUMS.txt does not contain exactly one checksum for $asset."
  case "$expected" in
    *[!0-9a-fA-F]*) fail "Invalid SHA-256 checksum." ;;
  esac
  [ "${#expected}" -eq 64 ] || fail "Invalid SHA-256 checksum."

  printf '%s  %s\n' "$expected" "$tmp/$asset" | sha256sum --check --status \
    || fail "SHA-256 verification failed. Nothing was installed."

  entries=$(tar -tzf "$tmp/$asset") || fail "Could not read the release archive."
  [ "$entries" = "raccode-cli" ] || fail "Unexpected release archive contents."
  tar -xzf "$tmp/$asset" -C "$tmp" raccode-cli
  [ -f "$tmp/raccode-cli" ] && [ ! -L "$tmp/raccode-cli" ] || fail "Release archive does not contain a valid binary."
  chmod 755 "$tmp/raccode-cli"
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
