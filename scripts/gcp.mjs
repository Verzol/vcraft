#!/usr/bin/env node
// Google Cloud setup and deploy (docs/deploy.md). Safe to re-run: existing resources are kept.
//   node scripts/gcp.mjs setup | deploy | seed   [--dry-run]
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ROOT, bold, capture, fail, ok, readEnv, step, warn } from './lib.mjs';

const PROJECT = process.env.GCP_PROJECT || 'vcraft-519110';
const PROJECT_NUMBER = process.env.GCP_PROJECT_NUMBER || '379565246622';
const REGION = process.env.GCP_REGION || 'asia-southeast1';

const DB_INSTANCE = 'vcraft-db';
const REPO = `${REGION}-docker.pkg.dev/${PROJECT}/vcraft`;
const SQL_CONNECTION = `${PROJECT}:${REGION}:${DB_INSTANCE}`;
const PUBLIC_BUCKET = `${PROJECT}-public`;
const PRIVATE_BUCKET = `${PROJECT}-private`;
// Cloud Run URLs are known before the first deploy, so both services can be configured in one pass.
const serviceUrl = (name) => `https://${name}-${PROJECT_NUMBER}.${REGION}.run.app`;
const API_URL = serviceUrl('vcraft-api');
const WEB_URL = serviceUrl('vcraft-web');

const serviceAccount = (name) => `${name}@${PROJECT}.iam.gserviceaccount.com`;
const API_SA = serviceAccount('vcraft-api');
const WEB_SA = serviceAccount('vcraft-web');
const SCHEDULER_SA = serviceAccount('vcraft-scheduler');
const BUILD_SA = serviceAccount('vcraft-build');

const APIS = [
  'artifactregistry',
  'cloudbuild',
  'cloudscheduler',
  'iam',
  'run',
  'secretmanager',
  'sqladmin',
  'storage',
];

/** One Cloud Scheduler job per cadence of backend/src/modules/jobs/scheduled-job.decorator.ts. */
const SCHEDULES = {
  outbox: '* * * * *',
  'every-minute': '* * * * *',
  'every-15-minutes': '*/15 * * * *',
  'daily-0200': '0 2 * * *',
};

const [command, ...flags] = process.argv.slice(2);
const dryRun = flags.includes('--dry-run');
const temp = mkdtempSync(join(tmpdir(), 'vcraft-gcp-'));
process.on('exit', () => rmSync(temp, { recursive: true, force: true }));

function stop(message) {
  fail(message);
  process.exit(1);
}

/** gcloud is a .cmd file on Windows, so it needs a shell; nothing passed here contains a quote. */
function gcloud(args, { input, quiet = false } = {}) {
  const full = [...args, `--project=${PROJECT}`, '--quiet'];
  const line = full.map((a) => (/^[\w@+=:,./\\-]+$/.test(a) ? a : `"${a}"`)).join(' ');
  return spawnSync(`gcloud ${line}`, {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
    input,
    stdio: quiet ? 'pipe' : [input === undefined ? 'inherit' : 'pipe', 'inherit', 'inherit'],
  });
}

const read = (args) => {
  const result = gcloud(args, { quiet: true });
  return result.status === 0 ? result.stdout.trim() : null;
};

/** Runs a command that changes the project. `secret` hides arguments that must not be printed. */
function change(args, { input, secret = false, retries = 0 } = {}) {
  const shown = secret ? `${args.slice(0, 4).join(' ')} …` : args.join(' ');
  if (dryRun) return console.log(`  gcloud ${shown}`);
  for (let attempt = 0; ; attempt++) {
    if (gcloud(args, { input }).status === 0) return;
    if (attempt >= retries) stop(`Failed: gcloud ${shown}`);
    warn('Retrying in 10 seconds (a new account can take a moment to appear)');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10_000);
  }
}

function ensure(label, describe, create, options) {
  if (read(describe) !== null) return ok(`${label} exists`);
  change(create, options);
  if (!dryRun) ok(`${label} created`);
}

function writeTemp(name, value) {
  const file = join(temp, name);
  writeFileSync(file, JSON.stringify(value, null, 2)); // JSON is valid YAML
  return file;
}

function checkAccess() {
  step(`Project ${PROJECT} (${REGION})`);
  const number = read(['projects', 'describe', PROJECT, '--format=value(projectNumber)']);
  if (number === null) stop('No access to the project. Run `gcloud auth login` with an Owner account.');
  if (number !== PROJECT_NUMBER) stop(`Project number is ${number}: set GCP_PROJECT_NUMBER.`);
  const billing = read(['billing', 'projects', 'describe', PROJECT, '--format=value(billingEnabled)']);
  if (billing === 'True') return ok('Access and billing');
  if (dryRun) return warn('Billing is off (ignored in a dry run)');
  stop('Billing is off. Start the free trial with the project owner account first (docs/deploy.md).');
}

const bind = (member, role) =>
  change(
    [
      'projects',
      'add-iam-policy-binding',
      PROJECT,
      `--member=serviceAccount:${member}`,
      `--role=${role}`,
      '--condition=None',
      '--format=none',
    ],
    { retries: 5 },
  );

function setSecret(name, value) {
  if (read(['secrets', 'describe', name]) !== null) return ok(`Secret ${name} exists`);
  change(['secrets', 'create', name, '--replication-policy=automatic', '--data-file=-'], {
    input: value,
  });
}

function setup() {
  const local = readEnv('backend/.env');
  if (!local.ZALOPAY_KEY1 || !local.ZALOPAY_KEY2) {
    stop('backend/.env needs ZALOPAY_KEY1 and ZALOPAY_KEY2 (docs/design/vendor/README.md).');
  }
  checkAccess();

  step('Enabling services');
  change(['services', 'enable', ...APIS.map((api) => `${api}.googleapis.com`)]);

  step('Service accounts');
  for (const [name, title] of [
    ['vcraft-api', 'vCraft API'],
    ['vcraft-web', 'vCraft web'],
    ['vcraft-scheduler', 'vCraft background jobs'],
    ['vcraft-build', 'vCraft image builds'],
  ]) {
    ensure(
      name,
      ['iam', 'service-accounts', 'describe', serviceAccount(name)],
      ['iam', 'service-accounts', 'create', name, `--display-name=${title}`],
    );
  }
  bind(API_SA, 'roles/cloudsql.client');
  bind(API_SA, 'roles/secretmanager.secretAccessor');
  bind(BUILD_SA, 'roles/cloudbuild.builds.builder');

  step('Image repository and storage');
  ensure(
    'Repository vcraft',
    ['artifacts', 'repositories', 'describe', 'vcraft', `--location=${REGION}`],
    ['artifacts', 'repositories', 'create', 'vcraft', '--repository-format=docker', `--location=${REGION}`],
  );
  for (const [bucket, extra] of [
    [PUBLIC_BUCKET, []],
    [PRIVATE_BUCKET, ['--public-access-prevention']],
  ]) {
    ensure(
      `Bucket ${bucket}`,
      ['storage', 'buckets', 'describe', `gs://${bucket}`],
      ['storage', 'buckets', 'create', `gs://${bucket}`, `--location=${REGION}`, '--uniform-bucket-level-access', ...extra],
    );
    change(
      [
        'storage',
        'buckets',
        'add-iam-policy-binding',
        `gs://${bucket}`,
        `--member=serviceAccount:${API_SA}`,
        '--role=roles/storage.admin',
        '--format=none',
      ],
      { retries: 5 },
    );
  }
  change([
    'storage',
    'buckets',
    'add-iam-policy-binding',
    `gs://${PUBLIC_BUCKET}`,
    '--member=allUsers',
    '--role=roles/storage.objectViewer',
    '--format=none',
  ]);

  step('Database (the first run takes about 10 minutes)');
  ensure(
    `Instance ${DB_INSTANCE}`,
    ['sql', 'instances', 'describe', DB_INSTANCE],
    [
      'sql',
      'instances',
      'create',
      DB_INSTANCE,
      '--database-version=POSTGRES_16',
      '--edition=enterprise',
      '--tier=db-f1-micro',
      '--storage-size=10',
      '--availability-type=zonal',
      '--backup-start-time=19:00',
      `--region=${REGION}`,
    ],
  );
  ensure(
    'Database vcraft',
    ['sql', 'databases', 'describe', 'vcraft', `--instance=${DB_INSTANCE}`],
    ['sql', 'databases', 'create', 'vcraft', `--instance=${DB_INSTANCE}`],
  );

  step('Secrets');
  // The password is only kept in the secret; without the secret, the database user gets a new one.
  if (read(['secrets', 'describe', 'vcraft-database-url']) === null) {
    const password = randomBytes(24).toString('hex');
    change(
      ['sql', 'users', 'create', 'vcraft', `--instance=${DB_INSTANCE}`, `--password=${password}`],
      { secret: true },
    );
    setSecret(
      'vcraft-database-url',
      `postgresql://vcraft:${password}@localhost/vcraft?host=/cloudsql/${SQL_CONNECTION}&connection_limit=5`,
    );
  } else ok('Secret vcraft-database-url exists');
  setSecret('vcraft-zalopay-key1', local.ZALOPAY_KEY1);
  setSecret('vcraft-zalopay-key2', local.ZALOPAY_KEY2);
  setSecret('vcraft-demo-password', `Vc${randomBytes(9).toString('hex')}9`);

  console.log(`\nNext: ${bold('npm run gcp:deploy')}`);
}

const apiEnv = () => ({
  NODE_ENV: 'production',
  PUBLIC_WEB_URL: WEB_URL,
  ADMIN_WEB_URL: `${WEB_URL}/admin`,
  CORS_ORIGINS: WEB_URL,
  COOKIE_SECURE: 'true',
  STORAGE_DRIVER: 'gcs',
  GCS_PUBLIC_BUCKET: PUBLIC_BUCKET,
  GCS_PRIVATE_BUCKET: PRIVATE_BUCKET,
  STORAGE_PUBLIC_BASE_URL: `https://storage.googleapis.com/${PUBLIC_BUCKET}`,
  SCHEDULER_MODE: 'http',
  JOBS_INVOKER_EMAIL: SCHEDULER_SA,
  JOBS_AUDIENCE: API_URL,
  PAYMENT_DRIVER: 'zalopay',
  ZALOPAY_APP_ID: readEnv('backend/.env').ZALOPAY_APP_ID || '554',
  ZALOPAY_ENDPOINT: 'https://sb-openapi.zalopay.vn/v2',
  ZALOPAY_CALLBACK_URL: `${API_URL}/api/v1/payments/webhooks/zalopay`,
  // The sandbox blocks refunds (docs/design/vendor/README.md), so a demo simulates that step.
  ZALOPAY_REFUND_MODE: 'mock',
  ALLOW_MOCK_PAYMENTS: 'true',
});

const DB_SECRET = 'DATABASE_URL=vcraft-database-url:latest';

function build(folder, image, buildArgs = {}) {
  const args = Object.entries(buildArgs).flatMap(([k, v]) => ['--build-arg', `${k}=${v}`]);
  const config = writeTemp(`${folder}.json`, {
    steps: [
      {
        name: 'gcr.io/cloud-builders/docker',
        args: ['build', '-t', image, ...args, '.'],
        env: ['DOCKER_BUILDKIT=1'],
      },
    ],
    images: [image],
    timeout: '1800s',
    serviceAccount: `projects/${PROJECT}/serviceAccounts/${BUILD_SA}`,
    options: { logging: 'CLOUD_LOGGING_ONLY' },
  });
  change(['builds', 'submit', resolve(ROOT, folder), `--config=${config}`]);
}

/** Runs a one-off command with the API image and waits for it to finish. */
function runJob(name, image, args, env, secrets) {
  change([
    'run',
    'jobs',
    'deploy',
    name,
    `--image=${image}`,
    `--region=${REGION}`,
    `--service-account=${API_SA}`,
    `--set-cloudsql-instances=${SQL_CONNECTION}`,
    `--env-vars-file=${writeTemp(`${name}.yaml`, env)}`,
    `--set-secrets=${secrets.join(',')}`,
    '--memory=1Gi',
    '--command=npx',
    `--args=${args.join(',')}`,
    '--max-retries=0',
    '--execute-now',
    '--wait',
  ]);
}

function deploy() {
  const version = capture('git rev-parse --short HEAD');
  if (!version) stop('Run this inside the git repository.');
  if (capture('git status --porcelain') && !dryRun) {
    stop('Commit or stash your changes first: images are tagged with the current commit.');
  }
  checkAccess();
  const api = `${REPO}/api:${version}`;
  const web = `${REPO}/web:${version}`;

  step(`Building images ${version}`);
  build('backend', api);
  build('frontend', web, {
    API_INTERNAL_URL: API_URL,
    NEXT_PUBLIC_APP_URL: WEB_URL,
    NEXT_PUBLIC_ADMIN_URL: `${WEB_URL}/admin`,
  });

  step('Applying migrations');
  runJob('vcraft-migrate', api, ['prisma', 'migrate', 'deploy'], { NODE_ENV: 'production' }, [DB_SECRET]);

  step('Deploying the API');
  change([
    'run',
    'deploy',
    'vcraft-api',
    `--image=${api}`,
    `--region=${REGION}`,
    `--service-account=${API_SA}`,
    `--set-cloudsql-instances=${SQL_CONNECTION}`,
    `--env-vars-file=${writeTemp('api.yaml', apiEnv())}`,
    `--set-secrets=${DB_SECRET},ZALOPAY_KEY1=vcraft-zalopay-key1:latest,ZALOPAY_KEY2=vcraft-zalopay-key2:latest`,
    '--memory=1Gi',
    '--timeout=600',
    '--min-instances=0',
    '--max-instances=2',
    '--cpu-boost',
    '--allow-unauthenticated',
  ]);

  step('Deploying the web app');
  change([
    'run',
    'deploy',
    'vcraft-web',
    `--image=${web}`,
    `--region=${REGION}`,
    `--service-account=${WEB_SA}`,
    `--env-vars-file=${writeTemp('web.yaml', { API_INTERNAL_URL: API_URL })}`,
    '--memory=512Mi',
    '--min-instances=0',
    '--max-instances=2',
    '--cpu-boost',
    '--allow-unauthenticated',
  ]);

  step('Background jobs');
  for (const [cadence, cron] of Object.entries(SCHEDULES)) {
    const name = `vcraft-${cadence}`;
    const exists = read(['scheduler', 'jobs', 'describe', name, `--location=${REGION}`]) !== null;
    change([
      'scheduler',
      'jobs',
      exists ? 'update' : 'create',
      'http',
      name,
      `--location=${REGION}`,
      `--schedule=${cron}`,
      '--time-zone=Asia/Ho_Chi_Minh',
      `--uri=${API_URL}/api/v1/internal/jobs/schedules/${cadence}`,
      '--http-method=POST',
      `--oidc-service-account-email=${SCHEDULER_SA}`,
      `--oidc-token-audience=${API_URL}`,
      '--attempt-deadline=600s',
    ]);
  }
  return checkHealth();
}

async function checkHealth() {
  if (dryRun) return;
  step('Checking the site');
  let healthy = true;
  for (const url of [`${API_URL}/api/v1/health/ready`, `${WEB_URL}/api/v1/health/ready`, `${WEB_URL}/login`]) {
    const status = await fetch(url).then(
      (r) => r.status,
      (e) => e.message,
    );
    if (status === 200) ok(url);
    else {
      healthy = false;
      fail(`${url} (${status})`);
    }
  }
  if (!healthy) process.exitCode = 1;
  console.log(`\nWeb: ${bold(WEB_URL)}`);
}

function seed() {
  checkAccess();
  const image = dryRun
    ? `${REPO}/api:<deployed>`
    : read([
        'run',
        'services',
        'describe',
        'vcraft-api',
        `--region=${REGION}`,
        '--format=value(spec.template.spec.containers[0].image)',
      ]);
  if (!image) stop('Deploy first: npm run gcp:deploy');
  step('Loading demo data');
  runJob('vcraft-seed', image, ['tsx', 'prisma/seed.ts'], { ...apiEnv(), SEED_DEMO: 'true' }, [
    DB_SECRET,
    'SEED_DEMO_PASSWORD=vcraft-demo-password:latest',
  ]);
  console.log(
    `\nPassword of every demo account:\n  gcloud secrets versions access latest --secret=vcraft-demo-password --project=${PROJECT}`,
  );
}

const commands = { setup, deploy, seed };
if (!commands[command]) stop('Usage: node scripts/gcp.mjs setup | deploy | seed [--dry-run]');
if (capture('gcloud --version') === null) stop('Install the Google Cloud CLI: https://cloud.google.com/sdk/docs/install');
await commands[command]();
