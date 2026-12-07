// Runs Maestro flows against the phone app with a real box (ADR 0011).
//   node run.ts [--platform android|ios] [--seed N] [--recent N] [--apk path] --flows f1.yaml f2.yaml …
// Starts a sim boxd on 127.0.0.1:8443, sets up an account through core, makes
// a pairing link for the emulator's view of the host (Android 10.0.2.2, iOS
// simulator 127.0.0.1), optionally seeds N photos, and runs Maestro with
// PAIR_LINK, WRONG_PAIR_LINK, PASSWORD, BOX_DEV, JOBS_URL and the pinning values (BOX_ADDR,
// BOX_DEAD_ADDR, CERT_SHA256, WRONG_CERT_SHA256). JOBS_URL is plain HTTP on
// this machine (Maestro's scripts can't trust the box's certificate):
// POST JOBS_URL/replicate runs the box's replicate job; GET JOBS_URL/items
// answers {live, trashed}, the box's item counts (journeys 3 and 4). For
// journey 5: --recent N dates the last N seeded photos today; POST
// JOBS_URL/backup-out unplugs the box's backup drive (backup-in plugs it
// back); POST JOBS_URL/seed-old
// adds one more old photo to the phone; GET JOBS_URL/phone-photos answers
// {count}, the photos on the phone (not counting Recently Deleted). Prints
// step names only: never the password, the link or the code.
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Box, pairLink } from '@cloudbox/core';
import { nodePlatform } from '@cloudbox/core/testing';
import { ready } from '@cloudbox/crypto';
import { startBoxd } from '@cloudbox/testbox';
import { generate, OUT } from './fixtures/gen.ts';

const PORT = 8443;
// pnpm runs this from e2e-phone/; paths on the command line are relative to
// where pnpm was started (the repo root under make).
const fromCaller = (p: string) => resolve(process.env.INIT_CWD ?? process.cwd(), p);
const PASSWORD = 'correct horse battery staple';
const FAST_KDF = { opsLimit: 2, memLimitBytes: 67108864 };

type Args = {
  platform: 'android' | 'ios';
  flows: string[];
  seed: number;
  recent: number;
  apk?: string;
};

function parseArgs(argv: string[]): Args {
  const a: Args = { platform: 'android', flows: [], seed: 0, recent: 0 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--platform') a.platform = argv[++i] === 'ios' ? 'ios' : 'android';
    else if (k === '--seed') a.seed = Number(argv[++i]);
    else if (k === '--recent') a.recent = Number(argv[++i]);
    else if (k === '--apk') a.apk = argv[++i] ?? '';
    else if (k === '--flows')
      while (argv[i + 1] && !argv[i + 1]!.startsWith('--')) a.flows.push(argv[++i]!);
    else throw new Error(`unknown argument ${k}`);
  }
  if (a.flows.length === 0) throw new Error('--flows is required');
  return a;
}

function run(cmd: string, args: string[], quietArgs = false): number {
  console.log(`$ ${cmd} ${quietArgs ? '…' : args.join(' ')}`);
  return spawnSync(cmd, args, { stdio: 'inherit' }).status ?? 1;
}

/** Like run, without blocking: the jobs endpoint answers while it runs. */
function runAsync(cmd: string, args: string[]): Promise<number> {
  console.log(`$ ${cmd} …`);
  return new Promise((done) => {
    spawn(cmd, args, { stdio: 'inherit' })
      .on('exit', (c) => done(c ?? 1))
      .on('error', () => done(1));
  });
}

function must(code: number, what: string): void {
  if (code !== 0) throw new Error(`${what} failed (${code})`);
}

/** Puts every photo in dir on the phone or simulator. */
function seed(platform: Args['platform'], dir: string): void {
  if (platform === 'android') seedAndroid(dir);
  else
    must(
      run('xcrun', ['simctl', 'addmedia', 'booted', ...readdirSync(dir).map((f) => join(dir, f))]),
      'addmedia',
    );
}

/**
 * Photos in the phone's library, not counting Recently Deleted. Android:
 * MediaStore leaves out trashed rows by default. iOS simulator: the Photos
 * database (Task 16 runs this; untested on Linux).
 */
function phonePhotos(platform: Args['platform']): number {
  const out =
    platform === 'android'
      ? spawnSync(
          'adb',
          [
            'shell',
            'content',
            'query',
            '--uri',
            'content://media/external/images/media',
            '--projection',
            '_id',
          ],
          { encoding: 'utf8' },
        ).stdout
      : spawnSync(
          'sh',
          [
            '-c',
            'sqlite3 "$(xcrun simctl getenv booted SIMULATOR_SHARED_RESOURCES_DIRECTORY)/../data/Media/PhotoData/Photos.sqlite" "SELECT COUNT(*) FROM ZASSET WHERE ZTRASHEDSTATE = 0"',
          ],
          { encoding: 'utf8' },
        ).stdout;
  if (platform === 'android') return (out.match(/^Row: /gm) ?? []).length;
  return Number(out.trim());
}

/** Copies the photos into the emulator's Camera folder and asks Android to index them. */
function seedAndroid(dir: string): void {
  must(run('adb', ['shell', 'mkdir', '-p', '/sdcard/DCIM/Camera']), 'mkdir');
  must(run('adb', ['push', `${dir}/.`, '/sdcard/DCIM/Camera/']), 'adb push');
  must(
    run('adb', [
      'shell',
      'content',
      'call',
      '--method',
      'scan_volume',
      '--uri',
      'content://media',
      '--arg',
      'external_primary',
    ]),
    'media scan',
  );
}

const args = parseArgs(process.argv.slice(2));
await ready();
console.log('starting boxd');
const box = await startBoxd({ addr: `127.0.0.1:${PORT}` });
let code = 1;
try {
  console.log('setting up the account');
  const p = nodePlatform(box.fetch);
  await box.pressButton();
  const prepared = await Box.connect(box.baseUrl, p).prepareSetup({
    password: PASSWORD,
    kdf: FAST_KDF,
  });
  const me = await prepared.commit('Laptop');
  const { code: pairing } = await me.createPairingCode();
  const info = await Box.connect(box.baseUrl, p).info();
  const host = args.platform === 'android' ? '10.0.2.2' : '127.0.0.1';
  const wrongCert = createHash('sha256').update(info.certSha256).digest('hex');
  const pair = { v: 1 as const, addresses: [`${host}:${PORT}`], code: pairing };
  const link = pairLink({ ...pair, certSha256: info.certSha256 });
  // The same code with a fingerprint that isn't the box's: refused before the
  // code is sent, so the real link still works after it (pair.yaml).
  const wrongLink = pairLink({ ...pair, certSha256: wrongCert });

  if (args.apk) must(run('adb', ['install', '-r', fromCaller(args.apk)]), 'adb install');
  if (args.seed > 0) {
    console.log(`making ${args.seed} photos`);
    await generate(args.seed, { recent: args.recent });
    seed(args.platform, OUT);
  }
  // A fresh iOS simulator keeps Apple's sample photos (erase doesn't remove
  // them, and deleting its media folder breaks addmedia), so the flows add
  // EXTRA, the photos on the phone that weren't seeded, to their counts.
  const extra = args.seed > 0 ? phonePhotos(args.platform) - args.seed : 0;
  if (extra < 0) throw new Error(`the phone shows fewer photos than the ${args.seed} seeded`);
  if (extra > 0) console.log(`${extra} photos were on the phone already`);

  // The box's jobs for flows, on this machine only.
  const jobs = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/items') {
      me.library.sync().then(
        () => {
          let live = 0;
          let trashed = 0;
          for (const item of me.library.snapshot().items.values()) {
            if (item.trashedAt) trashed++;
            else live++;
          }
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ live, trashed }));
        },
        () => res.writeHead(500).end(),
      );
      return;
    }
    if (req.method === 'GET' && req.url === '/phone-photos') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ count: phonePhotos(args.platform) }));
      return;
    }
    const drive = /^\/backup-(out|in)$/.exec(req.url ?? '')?.[1];
    if (req.method === 'POST' && drive) {
      box.setBackupPresent(drive === 'in').then(
        () => res.writeHead(200).end('ok'),
        () => res.writeHead(500).end(),
      );
      return;
    }
    if (req.method === 'POST' && req.url === '/seed-old') {
      // Numbered after the seeded ones, dated in 2024 like them.
      const more = `${OUT}-more`;
      generate(1, { out: more, from: args.seed }).then(
        () => {
          seed(args.platform, more);
          res.writeHead(200).end('ok');
        },
        () => res.writeHead(500).end(),
      );
      return;
    }
    const job = /^\/(replicate|purge|cleanup|light)$/.exec(req.url ?? '')?.[1];
    if (req.method !== 'POST' || !job) {
      res.writeHead(404).end();
      return;
    }
    box.runJob(job).then(
      () => res.writeHead(200).end('ok'),
      () => res.writeHead(500).end(),
    );
  });
  await new Promise<void>((r) => jobs.listen(0, '127.0.0.1', r));
  const jobsUrl = `http://127.0.0.1:${(jobs.address() as AddressInfo).port}`;

  const maestro = existsSync(join(process.env.HOME ?? '', '.maestro/bin/maestro'))
    ? join(process.env.HOME ?? '', '.maestro/bin/maestro')
    : 'maestro';
  code = await runAsync(maestro, [
    'test',
    '-e',
    `JOBS_URL=${jobsUrl}`,
    '-e',
    `EXTRA=${extra}`,
    '-e',
    `PAIR_LINK=${link}`,
    '-e',
    `WRONG_PAIR_LINK=${wrongLink}`,
    '-e',
    `PASSWORD=${PASSWORD}`,
    '-e',
    `BOX_DEV=https://${host}:${PORT}`,
    // For pinning.yaml: the box, a port nothing listens on, the real
    // fingerprint and one that is not the box's.
    '-e',
    `BOX_ADDR=${host}:${PORT}`,
    '-e',
    `BOX_DEAD_ADDR=${host}:1`,
    '-e',
    `CERT_SHA256=${info.certSha256}`,
    '-e',
    `WRONG_CERT_SHA256=${wrongCert}`,
    ...args.flows.map(fromCaller),
  ]).finally(() => jobs.close());
} finally {
  await box.stop();
}
process.exit(code);
