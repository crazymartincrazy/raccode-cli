<p align="center">
  <a href="https://raccode.dev">
    <img src="assets/raccode-mark.svg" width="96" height="96" alt="Raccode logo">
  </a>
</p>

<h1 align="center">Raccode CLI &amp; MCP</h1>

<p align="center">
  Local security checks for Next.js, Supabase and Python apps, from your terminal, your CI, or your AI coding agent.
</p>

<p align="center">
  <a href="https://github.com/crazymartincrazy/raccode-cli/releases/latest"><img src="https://img.shields.io/github/v/release/crazymartincrazy/raccode-cli" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-proprietary-lightgrey" alt="License: proprietary, free to use locally"></a>
  <img src="https://img.shields.io/badge/platforms-macOS%20%7C%20Linux%20%7C%20Windows-blue" alt="Platforms: macOS, Linux, Windows">
</p>

<p align="center">
  <a href="https://raccode.dev">Website</a> ·
  <a href="https://github.com/crazymartincrazy/raccode-cli/releases">Releases</a> ·
  <a href="https://x.com/raccodedev">X / @raccodedev</a>
</p>

Raccode reads your source code and reports problems such as SQL built from user input, Django debug mode left on, public database tables without Row Level Security, and secrets committed to the repository. The scan runs on your machine. It needs no account and does not upload your code.

This repository holds the compiled binaries, the installers and the GitHub Action.

## Contents

- [Quick start](#quick-start)
- [Install](#install)
  - [Homebrew](#homebrew)
  - [npx](#npx)
  - [macOS, Linux and WSL](#macos-linux-and-wsl)
  - [Windows](#windows)
  - [Manual download](#manual-download)
- [Command line](#command-line)
  - [Example output](#example-output)
  - [Options](#options)
  - [Exit codes and `--fail-on`](#exit-codes-and---fail-on)
  - [Keys left in Git history](#keys-left-in-git-history)
  - [JSON and SARIF](#json-and-sarif)
  - [Configuration](#configuration)
- [MCP server](#mcp-server)
  - [Cursor](#cursor)
  - [Claude Code](#claude-code)
  - [VS Code](#vs-code)
  - [Windsurf](#windsurf)
  - [Claude Desktop](#claude-desktop)
  - [Tools](#tools)
- [GitHub Action](#github-action)
- [Cloud checks on raccode.dev](#cloud-checks-on-raccodedev)
- [Privacy](#privacy)
- [Uninstall](#uninstall)
- [License](#license)

## Quick start

macOS or Linux with Homebrew:

```sh
brew install crazymartincrazy/raccode/raccode
raccode-cli check .
```

macOS, Linux or WSL without Homebrew:

```sh
curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | sh
raccode-cli check .
```

Windows PowerShell:

```powershell
irm https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.ps1 | iex
raccode-cli check .
```

## Install

| Platform | Build |
| --- | --- |
| macOS Apple Silicon | `raccode-cli-macos-aarch64.tar.gz` |
| macOS Intel | `raccode-cli-macos-x86_64.tar.gz` |
| Linux x86_64, including WSL | `raccode-cli-linux-x86_64.tar.gz` |
| Linux aarch64 | `raccode-cli-linux-aarch64.tar.gz` |
| Windows x86_64 | `raccode-cli-windows-x86_64.zip` |

The Linux builds are statically linked, so they run on glibc distributions and on Alpine. The macOS builds target macOS 13 or newer.

### Homebrew

On macOS and Linux with [Homebrew](https://brew.sh):

```sh
brew install crazymartincrazy/raccode/raccode
```

This installs the same program as both `raccode` and `raccode-cli`. Update it with `brew update && brew upgrade crazymartincrazy/raccode/raccode`.

### npx

With Node.js 18 or later, on macOS, Linux and Windows:

```sh
npx raccode check .
```

See [npm](npm/README.md) for details.

### macOS, Linux and WSL

```sh
curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | sh
```

The installer detects your OS and CPU, checks the download against `SHA256SUMS.txt`, and installs `raccode-cli` into `/usr/local/bin` if that directory is writable, otherwise into `~/.local/bin`. It never uses `sudo`. If the directory is not on your `PATH`, it prints the line to add to your shell profile.

Choose a directory or a specific release:

```sh
curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | RACCODE_INSTALL_DIR="$HOME/.local/bin" sh
curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | RACCODE_VERSION=v0.1.1 sh
```

On Apple Silicon, a terminal running under Rosetta still gets the native arm64 build. Run the same command again to update.

### Windows

In PowerShell:

```powershell
irm https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.ps1 | iex
```

The script checks the download against `SHA256SUMS.txt`, installs `raccode-cli.exe` into `%LOCALAPPDATA%\Raccode\bin`, and adds that folder to your user `PATH`. Open a new terminal afterwards. Set `RACCODE_INSTALL_DIR` to choose another folder, or `RACCODE_NO_PATH=1` to leave `PATH` alone.

In WSL, use the Linux command above instead.

### Manual download

Download an archive and `SHA256SUMS.txt` from [Releases](https://github.com/crazymartincrazy/raccode-cli/releases), check the checksum, then unpack the archive and put the binary on your `PATH`.

macOS or Linux:

```sh
shasum -a 256 -c SHA256SUMS.txt --ignore-missing   # Linux: sha256sum -c SHA256SUMS.txt --ignore-missing
tar -xzf raccode-cli-macos-aarch64.tar.gz
./raccode-cli --version
```

Windows PowerShell:

```powershell
Get-FileHash .\raccode-cli-windows-x86_64.zip -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
Expand-Archive .\raccode-cli-windows-x86_64.zip -DestinationPath .
.\raccode-cli.exe --version
```

## Command line

```sh
raccode-cli check .
```

Scans respect `.gitignore`, except that files tracked by Git are still read. Dependency and build directories such as `node_modules`, `target` and `dist`, symbolic links, and files larger than 2 MiB are skipped.

### Example output

This is a real run on a small demo project with a Django settings file, a Python view and a Supabase migration:

```text
$ raccode-cli check .
app/settings.py
  [HIGH    ] [proven] app/settings.py:1  py/django-debug-true  Django DEBUG = True is hardcoded in settings, exposing stack traces, SQL queries, and environment variables in production.
  [HIGH    ] [proven] app/settings.py:2  py/django-allowed-hosts-wildcard  Django ALLOWED_HOSTS contains wildcard '*', enabling HTTP Host header injection and password-reset poisoning.

app/views.py
  [CRITICAL] [proven] app/views.py:2  py/sqli-execute  Dynamic SQL string constructed via formatting or concatenation is passed to execute(), enabling SQL injection.

supabase/migrations/001_init.sql
  [HIGH    ] [proven] supabase/migrations/001_init.sql:1  sql/table-missing-rls  Row Level Security (ENABLE ROW LEVEL SECURITY) is not enabled for table «plans» in the public schema in any SQL file of the repository.
  [HIGH    ] [proven] supabase/migrations/001_init.sql:2  sql/table-missing-rls  Row Level Security (ENABLE ROW LEVEL SECURITY) is not enabled for table «invoices» in the public schema in any SQL file of the repository.

Summary: 3 files scanned in 80 ms | 5 findings (critical: 1, high: 4, medium: 0, low: 0 | proven: 5, preview: 0) | routes: 0, tables: 2
```

These are static findings: Raccode found the pattern in the code, it did not run the app. To reproduce a finding against a running copy of the app in a sandbox, use [raccode.dev](https://raccode.dev).

### Options

| Option | Values | Description |
| --- | --- | --- |
| `--format` | `text`, `json`, `sarif` | Output format. Default: `text`. |
| `--severity` | `critical`, `high`, `medium`, `low` | Minimum severity to report. |
| `--fail-on` | `critical`, `high`, `medium`, `low`, `none` | Exit with code 1 if a reported finding is at or above this severity. Default: `high`. |
| `--only-proven` | flag | Leave out preview rules. |
| `--history` | flag | Also look for keys left in Git history. |
| `--config <PATH>` | file path | Use this file instead of `raccode.json` in the scanned directory. |
| `--include-test-code` | flag | Also report findings in test, fixture, example and benchmark code. |
| `--lang` | `en`, `ru` | Language of finding messages. |

```sh
# Scan a subdirectory and fail on medium or higher findings
raccode-cli check ./backend --fail-on medium

# Report only high and critical findings
raccode-cli check . --severity high
```

### Exit codes and `--fail-on`

| Code | Meaning |
| --- | --- |
| `0` | The check passed: no reported finding reached the `--fail-on` threshold. |
| `1` | A reported finding reached the `--fail-on` threshold. |
| `2` | Invalid argument or scan error. |

`--fail-on none` turns the threshold off, which is useful when you only want the report.

### Keys left in Git history

```sh
raccode-cli check . --history
```

`--history` reads the local Git history, including all branches and tags, and reports keys that were committed and later removed from the current files. Removing a key from the code does not make it safe: anyone with a clone still has it, so the key should be revoked at the provider. Found values are masked in the output.

```text
config_old.py
  [HIGH    ] [proven] config_old.py:1  secret/in-git-history  A Stripe key remains in Git history (commit 717a503 of 2026-12-29), although it was removed from the current code; Value: [secret]; Revoke or rotate the key at the provider: rewriting history is not enough, because the key has already leaked.
```

If the history cannot be read completely, the report says which part was not checked.

### JSON and SARIF

```sh
# JSON report with stack, summary, attack surface and findings
raccode-cli check . --format json --fail-on none > raccode-report.json

# SARIF 2.1.0, for example for GitHub code scanning
raccode-cli check . --format sarif --fail-on none > raccode.sarif
```

### Configuration

```sh
raccode-cli init
```

This creates a starter `raccode.json`. Check the example exclusions before you commit it. Raccode loads `raccode.json` from the scanned directory automatically. All fields are optional:

```json
{
  "ignore_paths": ["scripts/seed/*", "legacy/"],
  "ignore_rules": [],
  "public_routes": ["/api/health"],
  "public_tables": [],
  "min_severity": "low"
}
```

`raccode-cli init --force` overwrites an existing file.

## MCP server

`raccode-cli mcp` starts a [Model Context Protocol](https://modelcontextprotocol.io/) server over stdio, so an AI coding agent can scan the project while it works and show you the critical findings before you commit. Make sure `raccode-cli` is on your `PATH`. If the editor cannot find it, use the full path printed by `command -v raccode-cli` (Windows: `(Get-Command raccode-cli).Source`).

### Cursor

Add to `.cursor/mcp.json` in your project, or to `~/.cursor/mcp.json` for all projects:

```json
{
  "mcpServers": {
    "raccode": {
      "command": "raccode-cli",
      "args": ["mcp"]
    }
  }
}
```

### Claude Code

```sh
claude mcp add raccode -- raccode-cli mcp
```

### VS Code

Add to `.vscode/mcp.json` in your workspace:

```json
{
  "servers": {
    "raccode": {
      "type": "stdio",
      "command": "raccode-cli",
      "args": ["mcp"]
    }
  }
}
```

### Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "raccode": {
      "command": "raccode-cli",
      "args": ["mcp"]
    }
  }
}
```

### Claude Desktop

Add to `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`, Windows: `%APPDATA%\Claude\`):

```json
{
  "mcpServers": {
    "raccode": {
      "command": "raccode-cli",
      "args": ["mcp"]
    }
  }
}
```

### Tools

| Tool | What it does |
| --- | --- |
| `raccode_scan_repo` | Scans a repository directory and summarizes its attack surface. |
| `raccode_scan_file` | Scans one file from disk or from inline content. |
| `raccode_attack_surface` | Returns the detected stack, routes, tables and attack surface. |

Give the agent the absolute path of your project, for example: "Use Raccode to scan /home/me/my-app and explain the critical findings."

## GitHub Action

The action runs on Linux x86_64 runners.

```yaml
name: Raccode Security

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  security:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: crazymartincrazy/raccode-cli@v0.1.1
        with:
          path: .
          fail-on: high
```

| Input | Default | Description |
| --- | --- | --- |
| `path` | `.` | Directory or file to scan. |
| `fail-on` | `high` | `critical`, `high`, `medium`, `low` or `none`. |
| `severity` | empty | Minimum severity to report. |
| `only-proven` | `false` | Set to `true` to leave out preview rules. |
| `config` | empty | Path to a `raccode.json` file. |
| `format` | `text` | `text`, `json` or `sarif`. |
| `output-file` | empty | Write the report to this file instead of the workflow log. |

The `exit-code` output contains the exit code of `raccode-cli check`. To upload SARIF results to GitHub code scanning, run the action with `format: sarif` and `continue-on-error: true`, pass the file to `github/codeql-action/upload-sarif`, and fail the job afterwards if the exit code is not `0`.

## Cloud checks on raccode.dev

The CLI and MCP server do static analysis. [raccode.dev](https://raccode.dev) goes further: it runs your app in an isolated E2B sandbox, checks access between two test users, and can open a pull request with a fix that was tested against the finding.

## Privacy

`raccode-cli check` and `raccode-cli mcp` read files on your computer. They do not send your code or reports anywhere and do not need an account. The installers download the release archive and its checksums from GitHub. The npm wrapper downloads the release archive from GitHub on its first run and verifies it against checksums included in the npm package.

## Uninstall

npm:

```sh
npm uninstall -g raccode
```

Delete the npm cache directory listed in the [npm package documentation](npm/README.md#cache-and-updates) to remove its downloaded binary.

Homebrew:

```sh
brew uninstall raccode
```

macOS, Linux and WSL (curl installation):

```sh
rm "$(command -v raccode-cli)"
```

Windows PowerShell:

```powershell
Remove-Item "$env:LOCALAPPDATA\Raccode\bin\raccode-cli.exe"
```

## License

Proprietary software, free to use locally. See [LICENSE](LICENSE). © 2026 Raccode.
