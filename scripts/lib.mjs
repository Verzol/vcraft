// Small cross-platform helpers shared by setup.mjs and doctor.mjs (no dependencies).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MIN_NODE_MAJOR = 22;

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
export const green = paint('32');
export const red = paint('31');
export const yellow = paint('33');
export const bold = paint('1');

export const ok = (msg) => console.log(`${green('✔')} ${msg}`);
export const warn = (msg) => console.log(`${yellow('!')} ${msg}`);
export const fail = (msg) => console.log(`${red('✘')} ${msg}`);
export const step = (msg) => console.log(`\n${bold('→')} ${bold(msg)}`);

/** Runs a command, streaming its output. `shell: true` lets Windows resolve npm.cmd / npx.cmd. */
export function run(command, { cwd = ROOT, allowFail = false } = {}) {
  const result = spawnSync(command, { cwd, stdio: 'inherit', shell: true });
  if (result.status !== 0 && !allowFail) {
    fail(`Command failed (exit ${result.status}): ${command}`);
    process.exit(result.status ?? 1);
  }
  return result.status === 0;
}

/** Runs a command quietly and returns trimmed stdout, or null when it fails. */
export function capture(command, { cwd = ROOT } = {}) {
  const result = spawnSync(command, { cwd, encoding: 'utf8', shell: true });
  return result.status === 0 ? result.stdout.trim() : null;
}

export function nodeMajor() {
  return Number(process.versions.node.split('.')[0]);
}

/** Minimal KEY=VALUE parser for .env files (quotes stripped, comments ignored). */
export function readEnv(file) {
  const path = resolve(ROOT, file);
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}

/** Resolves true when something is already listening on 127.0.0.1:port. */
export function isPortInUse(port) {
  return new Promise((done) => {
    const socket = createConnection({ host: '127.0.0.1', port: Number(port) });
    socket.setTimeout(800);
    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      done(false);
    });
    socket.once('error', () => done(false));
  });
}
