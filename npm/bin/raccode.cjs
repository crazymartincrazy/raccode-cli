#!/usr/bin/env node
"use strict";
const os = require("os");
const { spawn } = require("child_process");
const { ensureBinary } = require("../lib/raccode.cjs");
const release = require("../release.json");

function run(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: "inherit" });
    const signals = process.platform === "win32" ? ["SIGINT", "SIGTERM", "SIGHUP"] : ["SIGINT", "SIGTERM", "SIGHUP", "SIGQUIT"];
    const handlers = new Map();
    for (const sig of signals) {
      const handler = () => {
        // The terminal already sends Ctrl+C to the whole foreground process group.
        if (sig === "SIGINT" || sig === "SIGQUIT") return;
        child.kill(sig);
      };
      handlers.set(sig, handler);
      process.on(sig, handler);
    }
    const cleanup = () => {
      for (const [sig, handler] of handlers) process.removeListener(sig, handler);
    };
    child.once("error", (err) => {
      cleanup();
      reject(err);
    });
    child.once("exit", (code, signal) => {
      cleanup();
      if (signal) resolve(128 + (os.constants.signals[signal] || 1));
      else resolve(code === null ? 1 : code);
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  // Also accept "scan" as an alias for the CLI's "check" command.
  if (args[0] === "scan") args[0] = "check";
  const file = await ensureBinary({ release });
  process.exitCode = await run(file, args);
}

if (require.main === module) {
  main().catch((err) => {
    process.stderr.write("raccode: " + err.message + "\n");
    process.exitCode = 2;
  });
}

module.exports = { run };
