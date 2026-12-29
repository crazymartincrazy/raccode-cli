# raccode

[Raccode](https://raccode.dev) is a local security scanner and MCP server for Next.js, Supabase and Python apps. Requires Node.js 18 or later.

```sh
npx raccode check .
```

Or install it globally:

```sh
npm install -g raccode
raccode check .
```

The npm wrapper also accepts `raccode scan` as an alias for `raccode check`.

On the first run, this package downloads the matching binary from [GitHub Releases](https://github.com/crazymartincrazy/raccode-cli/releases), checks its SHA-256 against the checksum included in the npm package, and runs it. Later runs verify the cached binary again and reuse it without downloading. Nothing is downloaded during `npm install`. Download messages go to stderr, so JSON, SARIF and MCP output on stdout are unchanged.

| Platform | Support |
| --- | --- |
| macOS 13 or later | Apple Silicon, Intel |
| Linux, including WSL | x86_64, arm64 |
| Windows | x86_64 |

## Cache and updates

| OS | Cache directory |
| --- | --- |
| macOS | `~/Library/Caches/raccode-npm` |
| Linux | `$XDG_CACHE_HOME/raccode-npm`, or `~/.cache/raccode-npm` |
| Windows | `%LOCALAPPDATA%\Raccode\npm-cache` |

The cache can be deleted safely. Set `RACCODE_NPM_CACHE` to an absolute path to use another directory.

Each npm package version runs the corresponding Raccode release. Use `npx raccode@latest check .` or `npm update -g raccode` to update. To remove the global installation, run `npm uninstall -g raccode`.

Full documentation: [crazymartincrazy/raccode-cli](https://github.com/crazymartincrazy/raccode-cli).
