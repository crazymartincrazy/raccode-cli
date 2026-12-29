"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { execFileSync } = require("child_process");
const { sha256, selectPlatform, cacheDir, extract, ensureBinary } = require("../lib/raccode.cjs");
const release = require("../release.json");
const pkg = require("../package.json");

const platforms = [
  ["darwin", "arm64", "raccode-cli-macos-aarch64.tar.gz"],
  ["darwin", "x64", "raccode-cli-macos-x86_64.tar.gz"],
  ["linux", "x64", "raccode-cli-linux-x86_64.tar.gz"],
  ["linux", "arm64", "raccode-cli-linux-aarch64.tar.gz"],
  ["win32", "x64", "raccode-cli-windows-x86_64.zip"],
];

function tar(name, content) {
  const h = Buffer.alloc(512);
  h.write(name, 0);
  h.write(content.length.toString(8).padStart(11, "0"), 124);
  h.write("0", 156);
  const pad = Buffer.alloc((512 - (content.length % 512)) % 512);
  return zlib.gzipSync(Buffer.concat([h, content, pad, Buffer.alloc(1024)]));
}

function zip(name, content, method = 8) {
  const n = Buffer.from(name);
  const data = method === 8 ? zlib.deflateRawSync(content) : content;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(n.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(method, 10);
  cd.writeUInt32LE(data.length, 20);
  cd.writeUInt32LE(content.length, 24);
  cd.writeUInt16LE(n.length, 28);
  cd.writeUInt32LE(0, 42);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(cd.length + n.length, 12);
  end.writeUInt32LE(local.length + n.length + data.length, 16);
  return Buffer.concat([local, n, data, cd, n, end]);
}

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "raccode-npm-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixture(platform, arch) {
  const target = selectPlatform(platform, arch, () => false);
  const content = Buffer.from("binary for " + target.key);
  const archive = target.zip ? zip(target.binary, content) : tar(target.binary, content);
  const rel = {
    version: "1.2.3",
    assets: { [target.asset]: { sha256: sha256(archive), binarySha256: sha256(content) } },
  };
  return { target, content, archive, rel };
}

test("package and checksum metadata have the same version", () => {
  assert.equal(pkg.version, release.version);
  assert.deepEqual(Object.keys(release.assets).sort(), platforms.map((p) => p[2]).sort());
  for (const entry of Object.values(release.assets)) {
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
    assert.match(entry.binarySha256, /^[a-f0-9]{64}$/);
  }
});

for (const [platform, arch, asset] of platforms) {
  test(platform + " " + arch + ": downloads, verifies, caches and repairs the binary", async (t) => {
    const f = fixture(platform, arch);
    assert.equal(f.target.asset, asset);
    const dir = temp(t);
    const calls = [];
    const options = {
      release: f.rel,
      target: f.target,
      cacheDir: dir,
      platform,
      log() {},
      fetch: async (url) => {
        calls.push(url);
        return new Response(f.archive);
      },
    };
    const file = await ensureBinary(options);
    assert.equal(path.basename(file), platform === "win32" ? "raccode-cli.exe" : "raccode-cli");
    assert.deepEqual(fs.readFileSync(file), f.content);
    assert.deepEqual(calls, ["https://github.com/crazymartincrazy/raccode-cli/releases/download/v1.2.3/" + asset]);
    if (platform !== "win32" && process.platform !== "win32") {
      assert.equal(fs.statSync(file).mode & 0o111, 0o111);
    }
    await ensureBinary(options);
    assert.equal(calls.length, 1, "cached binary should not be downloaded again");
    fs.writeFileSync(file, "changed");
    await ensureBinary(options);
    assert.equal(calls.length, 2);
    assert.deepEqual(fs.readFileSync(file), f.content);
    assert.deepEqual(fs.readdirSync(dir), [f.target.binary]);
  });
}

test("Rosetta selects the native Apple Silicon build", () => {
  assert.equal(selectPlatform("darwin", "x64", () => true).asset, "raccode-cli-macos-aarch64.tar.gz");
  assert.equal(selectPlatform("linux", "x64", () => true).asset, "raccode-cli-linux-x86_64.tar.gz");
});

test("unsupported platforms fail clearly", () => {
  for (const [p, a] of [["win32", "arm64"], ["win32", "ia32"], ["freebsd", "x64"], ["linux", "ia32"], ["toString", "x64"], ["linux", "__proto__"]]) {
    assert.throws(() => selectPlatform(p, a, () => false), /Unsupported platform/);
  }
});

test("cache directories for each operating system", () => {
  const t = (p, a) => selectPlatform(p, a, () => false);
  const r = { version: "1.2.3" };
  assert.equal(cacheDir(r, t("darwin", "arm64"), {}, "darwin", "/Users/u"), "/Users/u/Library/Caches/raccode-npm/1.2.3/macos-aarch64");
  assert.equal(cacheDir(r, t("linux", "x64"), {}, "linux", "/home/u"), "/home/u/.cache/raccode-npm/1.2.3/linux-x86_64");
  assert.equal(cacheDir(r, t("linux", "x64"), { XDG_CACHE_HOME: "/x" }, "linux", "/home/u"), "/x/raccode-npm/1.2.3/linux-x86_64");
  assert.equal(cacheDir(r, t("win32", "x64"), { LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" }, "win32", "C:\\Users\\u"), "C:\\Users\\u\\AppData\\Local\\Raccode\\npm-cache\\1.2.3\\windows-x86_64");
  assert.equal(cacheDir(r, t("win32", "x64"), {}, "win32", "C:\\Users\\u"), "C:\\Users\\u\\AppData\\Local\\Raccode\\npm-cache\\1.2.3\\windows-x86_64");
  assert.equal(cacheDir(r, t("linux", "x64"), { RACCODE_NPM_CACHE: "/custom" }, "linux", "/home/u"), "/custom/1.2.3/linux-x86_64");
});

test("checksum mismatch and HTTP errors install nothing", async (t) => {
  for (const [p, a] of platforms) {
    const f = fixture(p, a);
    const dir = temp(t);
    const bad = Buffer.from(f.archive);
    bad[bad.length - 1] ^= 1;
    await assert.rejects(
      ensureBinary({ release: f.rel, target: f.target, cacheDir: dir, log() {}, fetch: async () => new Response(bad) }),
      /SHA-256 verification failed/
    );
    await assert.rejects(
      ensureBinary({ release: f.rel, target: f.target, cacheDir: dir, log() {}, fetch: async () => new Response("missing", { status: 404 }) }),
      /HTTP 404/
    );
    assert.deepEqual(fs.readdirSync(dir), []);
  }
});

test("archives must contain only the expected binary", () => {
  const unix = selectPlatform("linux", "x64");
  const win = selectPlatform("win32", "x64");
  const data = Buffer.from("data");
  assert.deepEqual(extract(zip(win.binary, data, 0), win), data);
  assert.throws(() => extract(tar("../raccode-cli", data), unix), /Unexpected/);
  assert.throws(() => extract(zip("../raccode-cli.exe", data), win), /Unexpected/);
  assert.throws(() => extract(Buffer.from("not a zip archive, definitely not"), win), /Invalid zip/);
});

test("concurrent first runs produce one valid binary", async (t) => {
  const f = fixture("linux", "x64");
  const dir = temp(t);
  const options = { release: f.rel, target: f.target, cacheDir: dir, platform: process.platform, log() {}, fetch: async () => new Response(f.archive) };
  await Promise.all([ensureBinary(options), ensureBinary(options), ensureBinary(options)]);
  assert.deepEqual(fs.readdirSync(dir), [f.target.binary]);
  assert.deepEqual(fs.readFileSync(path.join(dir, f.target.binary)), f.content);
});

test("command forwards arguments, stdin, stdout and exit codes", (t) => {
  if (process.platform !== "linux" && process.platform !== "darwin") {
    t.skip("uses a Node.js shebang script as a fake binary");
    return;
  }
  const dir = temp(t);
  const root = path.join(__dirname, "..");
  for (const part of ["bin", "lib"]) fs.cpSync(path.join(root, part), path.join(dir, part), { recursive: true });
  const target = selectPlatform();
  const script = Buffer.from(
    "#!" + process.execPath + "\n" +
    "let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',()=>{" +
    "process.stdout.write(JSON.stringify({args:process.argv.slice(2),stdin:s}));" +
    "process.exitCode=1;});\n"
  );
  const archive = tar(target.binary, script);
  fs.writeFileSync(path.join(dir, "release.json"), JSON.stringify({
    version: "1.2.3",
    assets: { [target.asset]: { sha256: sha256(archive), binarySha256: sha256(script) } },
  }));
  const cache = path.join(dir, "cache");
  const cached = cacheDir({ version: "1.2.3" }, target, { RACCODE_NPM_CACHE: cache });
  fs.mkdirSync(cached, { recursive: true });
  fs.writeFileSync(path.join(cached, target.binary), script, { mode: 0o755 });
  const link = path.join(dir, "raccode");
  fs.symlinkSync(path.join(dir, "bin", "raccode.cjs"), link);
  let result;
  try {
    execFileSync(process.execPath, [link, "scan", "a b", "--format", "json"], {
      input: "input\n",
      env: { ...process.env, RACCODE_NPM_CACHE: cache },
      encoding: "utf8",
    });
  } catch (err) {
    result = err;
  }
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout), { args: ["check", "a b", "--format", "json"], stdin: "input\n" });
});
