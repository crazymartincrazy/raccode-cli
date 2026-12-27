# Raccode CLI & MCP

Fast, local static security analysis for your terminal, AI coding agent, and CI. Raccode checks applications built with Next.js, React, Node.js, Supabase, and Python (FastAPI/Django), including authentication, database access rules, exposed secrets, and webhooks.

[Website](https://raccode.dev) · [Releases](https://github.com/crazymartincrazy/raccode-cli/releases) · [X / @raccodedev](https://x.com/raccodedev)

This repository is the official binary distribution for Raccode CLI.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | sh
```

Supported platform: **Linux x86_64**, including WSL on Windows. The binary is statically linked and works on both glibc-based distributions and Alpine Linux. Native macOS, Windows, and ARM builds are not available in this release.

The installer verifies the download against the release's `SHA256SUMS.txt`. It installs to `/usr/local/bin/raccode-cli` if that directory is writable, otherwise to `$HOME/.local/bin/raccode-cli`. It never invokes `sudo`. If the install directory is not on your `PATH`, the installer prints the command to add it.

To choose a different directory:

```sh
curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | RACCODE_INSTALL_DIR="$HOME/.local/bin" sh
```

Run the same installer again to update. You can also download the archive and checksums manually from [Releases](https://github.com/crazymartincrazy/raccode-cli/releases).

## Check a project locally

```sh
raccode-cli check .
```

The scan runs on your machine. It does not require an account or upload your source code.

```sh
# Scan a subdirectory and fail on medium or higher findings
raccode-cli check ./backend --fail-on medium

# Export JSON
raccode-cli check . --format json --fail-on none > raccode-report.json

# Export SARIF 2.1.0
raccode-cli check . --format sarif --fail-on none > raccode.sarif

# Report only high and critical findings
raccode-cli check . --severity high

# Use only deterministic proven rules, excluding preview rules
raccode-cli check . --only-proven

# Use a specific configuration file
raccode-cli check . --config ./raccode.json
```

| Option | Values | Description |
| --- | --- | --- |
| `--format` | `text`, `json`, `sarif` | Output format. Default: `text`. |
| `--severity` | `critical`, `high`, `medium`, `low` | Minimum severity to report. |
| `--fail-on` | `critical`, `high`, `medium`, `low`, `none` | Fail if a reported finding meets or exceeds this severity. Default: `high`. `none` disables the findings gate. |
| `--only-proven` | flag | Exclude preview rules. |
| `--config <PATH>` | file path | Use this configuration instead of `raccode.json` in the scanned directory. |

Exit codes: `0` means the check passed, `1` means findings reached the failure threshold, and `2` means an invalid argument or a scan error.

### Configuration

```sh
raccode-cli init
```

This creates a starter `raccode.json`. Review the generated example exclusions before committing it. Raccode loads `raccode.json` automatically from the scanned directory. All fields are optional:

```json
{
  "ignore_paths": ["scripts/seed/*", "legacy/"],
  "ignore_rules": [],
  "public_routes": ["/api/health"],
  "public_tables": [],
  "min_severity": "low"
}
```

Use `raccode-cli init --force` to overwrite an existing configuration.

Scans respect `.gitignore`, except that files tracked by Git are still read. Dependency and build directories such as `node_modules`, `target`, and `dist`, symbolic links, and files larger than 2 MiB are skipped.

## MCP server

`raccode-cli mcp` starts a Model Context Protocol server over stdio. Make sure `raccode-cli` is on your `PATH`, or use the absolute path printed by `command -v raccode-cli`.

### Cursor

Add the following to `.cursor/mcp.json` in your project:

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

Add the following to `.vscode/mcp.json`:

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

### Available tools

| Tool | Description |
| --- | --- |
| `raccode_scan_repo` | Scan a repository directory and summarize its attack surface. |
| `raccode_scan_file` | Scan a single file from disk or inline content. |
| `raccode_attack_surface` | Return the detected stack, routes, tables, and attack surface. |

Pass the absolute path of your project to the agent when asking it to run a scan, for example: "Use Raccode to scan /home/me/my-app and explain the high-severity findings."

## GitHub Action

Create `.github/workflows/raccode.yml`:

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
      - uses: crazymartincrazy/raccode-cli@v0.1.0
        with:
          path: .
          fail-on: high
```

The action downloads the pinned `v0.1.0` binary, verifies its SHA-256 checksum, and runs the check.

| Input | Default | Description |
| --- | --- | --- |
| `path` | `.` | Directory or file to scan. |
| `fail-on` | `high` | `critical`, `high`, `medium`, `low`, or `none`. |
| `severity` | empty | Minimum severity to report. Empty defers to project configuration or the CLI default. |
| `only-proven` | `false` | Set to `true` to exclude preview rules. |
| `config` | empty | Path to a configuration file. |
| `format` | `text` | `text`, `json`, or `sarif`. |
| `output-file` | empty | Write the report to this file instead of the workflow log. |

The `exit-code` output contains the exit code of `raccode-cli check`.

### Upload results to GitHub Code Scanning

```yaml
name: Raccode Code Scanning

on: [pull_request]

permissions:
  contents: read
  security-events: write

jobs:
  security:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - id: raccode
        uses: crazymartincrazy/raccode-cli@v0.1.0
        continue-on-error: true
        with:
          format: sarif
          output-file: raccode.sarif
          fail-on: high
      - if: ${{ !cancelled() && steps.raccode.outputs.exit-code != '' }}
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: raccode.sarif
      - if: ${{ !cancelled() && steps.raccode.outputs.exit-code != '0' }}
        name: Enforce Raccode result
        run: exit 1
```

## Free and cloud features

- **Free:** Local static checks with Raccode CLI, the local MCP server, and the GitHub Action.
- **Cloud:** For exploit reproduction in a cloud E2B sandbox and verified autofix pull requests, use [Raccode](https://raccode.dev).

## Uninstall

Remove the installed binary:

```sh
rm "$(command -v raccode-cli)"
```

## License

Proprietary software, free to use locally. See [LICENSE](LICENSE). © 2026 Raccode.
