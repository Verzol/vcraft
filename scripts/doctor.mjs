#!/usr/bin/env node
// `npm run doctor`: diagnoses the usual "it doesn't run on my machine" causes without changing anything.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  MIN_NODE_MAJOR,
  ROOT,
  bold,
  capture,
  fail,
  isPortInUse,
  nodeMajor,
  ok,
  readEnv,
  warn,
} from './lib.mjs';

let problems = 0;
const bad = (msg) => {
  problems += 1;
  fail(msg);
};

console.log(bold('vCraft doctor\n'));

// 1. Toolchain
if (nodeMajor() >= MIN_NODE_MAJOR) ok(`Node.js ${process.versions.node}`);
else bad(`Node.js ${MIN_NODE_MAJOR}+ required, found ${process.versions.node}`);

const dockerVersion = capture('docker info --format "{{.ServerVersion}}"');
if (dockerVersion) ok(`Docker engine ${dockerVersion}`);
else bad('Docker is not running — start Docker Desktop');

// 2. Env files
for (const file of ['.env', 'backend/.env', 'frontend/.env.local']) {
  if (existsSync(resolve(ROOT, file))) ok(`${file} present`);
  else bad(`${file} missing — run \`npm run setup\` (it copies the .example files)`);
}

// 3. Containers
const rootEnv = readEnv('.env');
const pgPort = rootEnv.POSTGRES_PORT || '5432';
const minioPort = rootEnv.MINIO_PORT || '9000';
if (dockerVersion) {
  const ps = capture('docker compose ps --format "{{.Service}} {{.State}} {{.Health}}"') ?? '';
  for (const service of ['postgres', 'minio']) {
    const line = ps.split('\n').find((l) => l.startsWith(`${service} `));
    if (line && line.includes('running')) ok(`container ${service}: ${line.slice(service.length + 1)}`);
    else bad(`container ${service} is not running — \`npm run infra:up\``);
  }
}

// 4. Ports: the API and web ports should be free unless the apps are already running.
const backendEnv = readEnv('backend/.env');
const dbUrl = backendEnv.DATABASE_URL ?? '';
if (dbUrl && !dbUrl.includes(`:${pgPort}/`)) {
  bad(`backend/.env DATABASE_URL does not use POSTGRES_PORT=${pgPort} from .env`);
}
if (backendEnv.MINIO_PORT && backendEnv.MINIO_PORT !== minioPort) {
  bad(`backend/.env MINIO_PORT=${backendEnv.MINIO_PORT} but .env MINIO_PORT=${minioPort}`);
}
for (const [port, name] of [
  [backendEnv.PORT || '3001', 'API'],
  ['3000', 'web'],
]) {
  if (await isPortInUse(port)) warn(`port ${port} (${name}) is in use — fine if vCraft is already running`);
  else ok(`port ${port} (${name}) free`);
}

// 5. Dependencies and Prisma client
for (const dir of ['backend', 'frontend']) {
  if (existsSync(resolve(ROOT, dir, 'node_modules'))) ok(`${dir}/node_modules installed`);
  else bad(`${dir}/node_modules missing — \`npm run setup\``);
}
if (existsSync(resolve(ROOT, 'backend/node_modules/.prisma/client/index.js'))) ok('Prisma client generated');
else bad('Prisma client not generated — `npm run db:generate`');

// 6. Migrations
if (dockerVersion) {
  const status = capture('npx prisma migrate status', { cwd: resolve(ROOT, 'backend') });
  if (status === null) bad('`prisma migrate status` reports pending or failed migrations — `npm run db:deploy`');
  else ok('database schema is up to date');
}

console.log(
  problems === 0
    ? `\n${bold('All good.')} Start with \`npm run dev\`.`
    : `\n${bold(`${problems} problem(s) found.`)} See docs/setup.md → Troubleshooting.`,
);
process.exit(problems === 0 ? 0 : 1);
