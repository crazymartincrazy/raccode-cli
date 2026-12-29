#!/usr/bin/env node
// Updates the npm package to a published release.
// Usage: node scripts/update-release.cjs vX.Y.Z
"use strict";
const fs = require("fs");
const path = require("path");
const { sha256, selectPlatform, extract } = require("../lib/raccode.cjs");

const root = path.join(__dirname, "..");

function parseChecksums(text) {
  const sums = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = /^([0-9a-fA-F]{64}) [ *](\S+)$/.exec(line);
    if (!m) throw new Error("Invalid checksum line: " + line);
    if (sums.has(m[2])) throw new Error("Duplicate checksum for " + m[2]);
    sums.set(m[2], m[1].toLowerCase());
  }
  return sums;
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error("GET " + url + " failed: HTTP " + res.status);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const tag = process.argv[2];
  if (!tag || !/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error("Usage: node scripts/update-release.cjs vX.Y.Z");
  const base = "https://github.com/crazymartincrazy/raccode-cli/releases/download/" + tag;
  const sums = parseChecksums((await download(base + "/SHA256SUMS.txt")).toString("utf8"));
  const targets = [
    ["darwin", "arm64"],
    ["darwin", "x64"],
    ["linux", "x64"],
    ["linux", "arm64"],
    ["win32", "x64"],
  ].map(([p, a]) => selectPlatform(p, a, () => false));
  const assets = {};
  await Promise.all(targets.map(async (t) => {
    const expected = sums.get(t.asset);
    if (!expected) throw new Error("No checksum for " + t.asset);
    const archive = await download(base + "/" + t.asset);
    if (sha256(archive) !== expected) throw new Error("SHA-256 verification failed for " + t.asset);
    assets[t.asset] = { sha256: expected, binarySha256: sha256(extract(archive, t)) };
  }));
  const sorted = Object.fromEntries(Object.keys(assets).sort().map((k) => [k, assets[k]]));
  const version = tag.slice(1);
  const pkgPath = path.join(root, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  pkg.version = version;
  fs.writeFileSync(path.join(root, "release.json"), JSON.stringify({ version, assets: sorted }, null, 2) + "\n");
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  console.log("Prepared " + pkg.name + "@" + version);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
