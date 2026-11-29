#!/usr/bin/env node
// One-command local setup: `npm run setup` from the repo root.
// Safe to re-run at any time: it never overwrites your .env files or deletes data.
import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { MIN_NODE_MAJOR, ROOT, bold, capture, fail, nodeMajor, ok, run, step, warn } from './lib.mjs';

const ENV_FILES = [
  ['.env.example', '.env'],
  ['backend/.env.example', 'backend/.env'],
  ['frontend/.env.example', 'frontend/.env.local'],
];

step('Checking prerequisites');
if (nodeMajor() < MIN_NODE_MAJOR) {
  fail(`Node.js ${MIN_NODE_MAJOR}+ is required, found ${process.versions.node}. See docs/setup.md.`);
  process.exit(1);
}
ok(`Node.js ${process.versions.node}`);

if (capture('docker info --format "{{.ServerVersion}}"') === null) {
  fail('Docker is not running. Start Docker Desktop (or the docker service) and run `npm run setup` again.');
  process.exit(1);
}
ok('Docker is running');

step('Creating local env files (existing files are kept)');
for (const [example, target] of ENV_FILES) {
  if (existsSync(resolve(ROOT, target))) {
    ok(`${target} already exists — kept`);
  } else {
    copyFileSync(resolve(ROOT, example), resolve(ROOT, target));
    ok(`${target} created from ${example}`);
  }
}

step('Starting PostgreSQL and MinIO');
run('docker compose up -d --wait postgres minio');
run('docker compose run --rm minio-init');

step('Installing dependencies (root, backend, frontend)');
run('npm install --no-audit --no-fund');
run('npm ci --no-audit --no-fund', { cwd: resolve(ROOT, 'backend') });
run('npm ci --no-audit --no-fund', { cwd: resolve(ROOT, 'frontend') });

step('Preparing the database');
run('npx prisma generate', { cwd: resolve(ROOT, 'backend') });
run('npx prisma migrate deploy', { cwd: resolve(ROOT, 'backend') });
run('npm run db:seed', { cwd: resolve(ROOT, 'backend') });

console.log(`
${bold('vCraft is ready.')} Start both apps with:

  npm run dev

  Web        http://localhost:3000
  Login      http://localhost:3000/dev/login  (one click, no password)
  API        http://localhost:3001/api/v1/health
  Swagger    http://localhost:3001/api/docs
  MinIO      http://localhost:9001  (vcraft_minio / vcraft_minio_password)

Seed accounts: <role>@vcraft.vn, password Vcraft@2026 (admin, moderator, news, monitor,
artisan, artisan.new, artisan.paused, buyer, buyer2). Full list in docs/setup.md.
Run \`npm run doctor\` any time something looks wrong.`);

if (process.platform === 'win32') {
  warn('Windows: keep the repo on a local drive (not OneDrive) to avoid slow file watching.');
}
