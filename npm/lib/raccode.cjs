"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const { execFileSync } = require("child_process");

const MAX_SIZE = 200 * 1024 * 1024;

function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function selectPlatform(platform = process.platform, arch = process.arch, detectRosetta = defaultRosetta) {
  let a = arch;
  if (platform === "darwin" && a === "x64" && detectRosetta()) a = "arm64";
  const cpu = { x64: "x86_64", arm64: "aarch64" }[a];
  const named = { darwin: "macos", linux: "linux", win32: "windows" }[platform];
  if (!Object.prototype.hasOwnProperty.call({ x64: 1, arm64: 1 }, a) || !cpu || !named ||
      !["darwin", "linux", "win32"].includes(platform) || (platform === "win32" && a !== "x64")) {
    throw new Error(
      "Unsupported platform: " + platform + " " + arch + ". Supported: macOS and Linux (x64, arm64), Windows (x64). See https://github.com/crazymartincrazy/raccode-cli."
    );
  }
  const zip = platform === "win32";
  return {
    key: named + "-" + cpu,
    asset: "raccode-cli-" + named + "-" + cpu + (zip ? ".zip" : ".tar.gz"),
    binary: zip ? "raccode-cli.exe" : "raccode-cli",
    zip,
  };
}

function defaultRosetta() {
  try {
    return execFileSync("/usr/sbin/sysctl", ["-n", "sysctl.proc_translated"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
    }).trim() === "1";
  } catch {
    return false;
  }
}

function cacheDir(release, target, env = process.env, platform = process.platform, home = os.homedir()) {
  const p = platform === "win32" ? path.win32 : path.posix;
  let base;
  if (env.RACCODE_NPM_CACHE && p.isAbsolute(env.RACCODE_NPM_CACHE)) {
    base = env.RACCODE_NPM_CACHE;
  } else if (platform === "win32") {
    base = p.join(env.LOCALAPPDATA && p.isAbsolute(env.LOCALAPPDATA) ? env.LOCALAPPDATA : p.join(home, "AppData", "Local"), "Raccode", "npm-cache");
  } else if (platform === "darwin") {
    base = p.join(home, "Library", "Caches", "raccode-npm");
  } else {
    base = p.join(env.XDG_CACHE_HOME && p.isAbsolute(env.XDG_CACHE_HOME) ? env.XDG_CACHE_HOME : p.join(home, ".cache"), "raccode-npm");
  }
  return p.join(base, release.version, target.key);
}

function str(buf, start, end) {
  const s = buf.subarray(start, end);
  const z = s.indexOf(0);
  return s.subarray(0, z === -1 ? s.length : z).toString("utf8");
}

function extractTar(archive, expected) {
  const tar = zlib.gunzipSync(archive, { maxOutputLength: MAX_SIZE });
  if (tar.length < 1024) throw new Error("Invalid tar archive.");
  const name = str(tar, 0, 100);
  const type = tar[156];
  const prefix = str(tar, 345, 500);
  const sizeText = str(tar, 124, 136).trim();
  if (name !== expected || prefix || (type !== 0 && type !== 48) || !/^[0-7]+$/.test(sizeText)) {
    throw new Error("Unexpected release archive contents.");
  }
  const size = parseInt(sizeText, 8);
  const end = 512 + size;
  const next = 512 + Math.ceil(size / 512) * 512;
  if (!size || end > tar.length) throw new Error("Truncated release archive.");
  for (let i = next; i < tar.length; i++) {
    if (tar[i] !== 0) throw new Error("Unexpected release archive contents.");
  }
  return tar.subarray(512, end);
}

function extractZip(zip, expected) {
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Invalid zip archive.");
  const count = zip.readUInt16LE(eocd + 10);
  const cd = zip.readUInt32LE(eocd + 16);
  if (count !== 1 || cd + 46 > zip.length || zip.readUInt32LE(cd) !== 0x02014b50) {
    throw new Error("Unexpected release archive contents.");
  }
  const flags = zip.readUInt16LE(cd + 8);
  const method = zip.readUInt16LE(cd + 10);
  const compressed = zip.readUInt32LE(cd + 20);
  const size = zip.readUInt32LE(cd + 24);
  const nameLen = zip.readUInt16LE(cd + 28);
  const local = zip.readUInt32LE(cd + 42);
  const name = zip.subarray(cd + 46, cd + 46 + nameLen).toString("utf8");
  if (name !== expected || (flags & 1) || !size || size > MAX_SIZE) {
    throw new Error("Unexpected release archive contents.");
  }
  if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) {
    throw new Error("Invalid zip archive.");
  }
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  if (start + compressed > zip.length) throw new Error("Truncated release archive.");
  const data = zip.subarray(start, start + compressed);
  let out;
  if (method === 0) out = data;
  else if (method === 8) out = zlib.inflateRawSync(data, { maxOutputLength: MAX_SIZE });
  else throw new Error("Unsupported zip compression method: " + method);
  if (out.length !== size) throw new Error("Truncated release archive.");
  return out;
}

function extract(archive, target) {
  return target.zip ? extractZip(archive, target.binary) : extractTar(archive, target.binary);
}

function validCache(file, expected) {
  try {
    const st = fs.lstatSync(file);
    return st.isFile() && sha256(fs.readFileSync(file)) === expected;
  } catch {
    return false;
  }
}

async function ensureBinary(options) {
  const release = options.release;
  const target = options.target || selectPlatform();
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const fetchFn = options.fetch || globalThis.fetch;
  const log = options.log || ((s) => process.stderr.write(s + "\n"));
  const entry = release.assets[target.asset];
  if (!entry || !/^[a-f0-9]{64}$/.test(entry.sha256) || !/^[a-f0-9]{64}$/.test(entry.binarySha256)) {
    throw new Error("This package has no checksum for " + target.asset + ".");
  }
  const p = platform === "win32" && options.platform ? path.win32 : path;
  const dir = options.cacheDir || cacheDir(release, target, env, platform, options.home);
  const fp = options.cacheDir ? path : p;
  const file = fp.join(dir, target.binary);
  if (validCache(file, entry.binarySha256)) return file;

  const url = "https://github.com/crazymartincrazy/raccode-cli/releases/download/v" + release.version + "/" + target.asset;
  log("Downloading Raccode CLI v" + release.version + " for " + target.key + "...");
  const res = await fetchFn(url, { redirect: "follow", signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error("Download failed: " + url + " (HTTP " + res.status + ").");
  const chunks = [];
  let total = 0;
  for await (const chunk of res.body) {
    total += chunk.length;
    if (total > MAX_SIZE) throw new Error("Download is too large.");
    chunks.push(Buffer.from(chunk));
  }
  const archive = Buffer.concat(chunks);
  if (sha256(archive) !== entry.sha256) {
    throw new Error("SHA-256 verification failed for " + target.asset + ". Nothing was run.");
  }
  const binary = extract(archive, target);
  if (sha256(binary) !== entry.binarySha256) {
    throw new Error("SHA-256 verification failed for " + target.binary + ". Nothing was run.");
  }

  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = fp.join(dir, ".raccode-" + crypto.randomBytes(8).toString("hex") + ".tmp");
  try {
    fs.writeFileSync(temp, binary, { mode: 0o755, flag: "wx" });
    if (platform !== "win32") fs.chmodSync(temp, 0o755);
    try {
      fs.renameSync(temp, file);
    } catch (err) {
      // On Windows another process may already be running the same binary.
      if (!validCache(file, entry.binarySha256)) throw err;
    }
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return file;
}

module.exports = { sha256, selectPlatform, cacheDir, extract, ensureBinary };
