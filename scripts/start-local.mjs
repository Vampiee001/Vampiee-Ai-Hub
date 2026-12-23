#!/usr/bin/env node
/**
 * Vampiee LOCAL launcher — laptop hosts, phone joins on same Wi-Fi.
 * No Render, no cloud. Double-click Start-Vampiee.bat (Windows) or run:
 *   node scripts/start-local.mjs [--build] [--no-open]
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const args = new Set(process.argv.slice(2));
const PORT = Number(process.env.PORT) || 3000;

// 1) .env — create from example, warn about missing Gemini key / access code
const envPath = path.join(root, '.env');
if (!fs.existsSync(envPath)) {
  fs.copyFileSync(path.join(root, '.env.example'), envPath);
  console.log('\n📝 Created .env — open it and paste your GEMINI_API_KEY + invent VAMPIEE_ACCESS_CODE.');
  console.log('   (Key stays on this laptop only. Never send it in chat.)\n');
}
const envText = fs.readFileSync(envPath, 'utf8');
const envVal = (k) => (envText.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1] || '').trim().replace(/^"|"$/g, '');
if (!envVal('GEMINI_API_KEY')) console.log('⚠️  No GEMINI_API_KEY in .env — Vampiee runs on her offline brain until you add it.');
if (!envVal('VAMPIEE_ACCESS_CODE')) console.log('⚠️  No VAMPIEE_ACCESS_CODE in .env — anyone on your Wi-Fi could open her. Set one.');
if (!envVal('VAMPIEE_DRIVE_DIR')) console.log('ℹ️  No VAMPIEE_DRIVE_DIR — lessons/chat export to ./data/export. Set it to your Google Drive folder (vampiee001) for auto Drive sync.');

// 2) Dependencies (first run)
if (!fs.existsSync(path.join(root, 'node_modules'))) {
  console.log('\n📦 First run: installing packages (one time, few minutes)…');
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['install', '--legacy-peer-deps'], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) { console.error('❌ npm install failed. Check internet + Node.js 20+ (nodejs.org), then run again.'); process.exit(1); }
}

// 3) Build if dist missing/stale or --build
const distIndex = path.join(root, 'dist', 'index.html');
const newest = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
const stale = !fs.existsSync(distIndex) ||
  Math.max(newest(path.join(root, 'server.ts')), newest(path.join(root, 'src', 'App.tsx'))) > newest(distIndex);
if (args.has('--build') || stale) {
  console.log('\n🔨 Building Vampiee…');
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'build'], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) { console.error('❌ Build failed — see errors above.'); process.exit(1); }
}

// 4) Addresses + QR for phone
const lanIps = Object.values(os.networkInterfaces()).flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
const lan = lanIps.find((ip) => ip.startsWith('192.168.')) || lanIps[0];
console.log('\n🧛 Vampiee is starting LOCAL (no Render, no cloud)');
console.log(`   💻 Laptop:  http://localhost:${PORT}`);
if (lan) console.log(`   📱 Phone:   http://${lan}:${PORT}   (same Wi-Fi)`);
else console.log('   📱 Phone:   no LAN IP found — connect laptop to Wi-Fi first.');
if (lan) {
  try {
    const qr = (await import('qrcode-terminal')).default;
    console.log('\n   Scan with phone camera:\n');
    qr.generate(`http://${lan}:${PORT}`, { small: true });
  } catch { /* QR optional, URL above works */ }
}
console.log('   Keep this window open. Ctrl+C stops Vampiee.\n');

// 5) Open laptop browser + run server
if (!args.has('--no-open')) {
  const openCmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', `http://localhost:${PORT}`]]
    : process.platform === 'darwin' ? ['open', [`http://localhost:${PORT}`]]
    : ['xdg-open', [`http://localhost:${PORT}`]];
  setTimeout(() => { try { spawn(openCmd[0], openCmd[1], { detached: true, stdio: 'ignore' }).unref(); } catch {} }, 2500);
}
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const server = spawn(process.execPath, [tsxCli, 'server.ts'], {
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT) },
});
server.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => server.kill('SIGINT'));
