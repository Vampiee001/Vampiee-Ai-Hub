/**
 * Vampiee Google Drive sync — text/HTML only, no cloud server.
 *
 * The local app reads/writes plain files in a Google Drive for Desktop
 * folder (signed in as vampiee001@gmail.com on Mark's laptop):
 *   vampiee-lessons.txt  — everything Mark taught her (import + export)
 *   vampiee-chat.txt     — chat history (import + export)
 *   vampiee.html         — pretty viewer, open in any browser / phone
 * Google Drive desktop syncs that folder to Drive automatically.
 * Set VAMPIEE_DRIVE_DIR in .env, e.g.  G:\My Drive\Vampiee
 * Without it, exports still land in DATA_DIR/export for manual upload.
 */
import fs from 'fs';
import path from 'path';
import { lessons, teach } from './vampiee-memory';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const CHAT_FILE = path.join(DATA_DIR, 'vampiee-chat.json');
const MAX_CHAT = 500;

export interface ChatMsg { date: string; role: 'mark' | 'vampiee'; text: string }

export function driveDir(): string {
  return String(process.env.VAMPIEE_DRIVE_DIR || '').trim();
}

function loadChat(): ChatMsg[] {
  try { const c = JSON.parse(fs.readFileSync(CHAT_FILE, 'utf8')); if (Array.isArray(c)) return c; } catch {}
  return [];
}
function saveChat(c: ChatMsg[]) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CHAT_FILE, JSON.stringify(c.slice(-MAX_CHAT), null, 2));
}

export function recordChat(markText: string, vampieeText: string) {
  const now = new Date().toISOString();
  const c = loadChat();
  if (markText) c.push({ date: now, role: 'mark', text: String(markText).slice(0, 2000) });
  if (vampieeText) c.push({ date: now, role: 'vampiee', text: String(vampieeText).slice(0, 4000) });
  saveChat(c);
  scheduleExport();
}

const oneLine = (s: string) => String(s || '').replace(/\s*\n\s*/g, ' ⏎ ').trim();
const esc = (s: string) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function lessonsTxt(): string {
  const ls = lessons(1000);
  return [
    'Vampiee lessons — what Mark taught her',
    'Edit/add lines below (one lesson per line), save, and the local app imports them on next sync.',
    `Updated: ${new Date().toISOString()}`,
    '',
    ...ls.map((l) => `[${l.date}] [${l.category}] ${oneLine(l.text)}`),
    '',
  ].join('\n');
}

export function chatTxt(): string {
  const c = loadChat();
  return [
    'Vampiee chat history',
    `Updated: ${new Date().toISOString()}`,
    '',
    ...c.map((m) => `[${m.date}] ${m.role === 'mark' ? 'Mark' : 'Vampiee'}: ${oneLine(m.text)}`),
    '',
  ].join('\n');
}

export function viewerHtml(): string {
  const ls = lessons(1000);
  const c = loadChat().slice(-200);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vampiee — Lessons & Chat</title>
<style>
body{font-family:system-ui,sans-serif;background:#0b0b12;color:#e8e8f0;max-width:760px;margin:0 auto;padding:20px;line-height:1.5}
h1{color:#fb7185}h2{color:#a5b4fc;margin-top:32px}
.lesson{background:#171724;border:1px solid #2a2a3d;border-radius:12px;padding:10px 14px;margin:8px 0}
.cat{color:#fbbf24;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
.msg{border-radius:14px;padding:10px 14px;margin:8px 0;max-width:85%;white-space:pre-wrap}
.mark{background:#312e81;margin-left:auto}.vampiee{background:#1f2937}
.who{font-size:11px;opacity:.65;margin-bottom:4px}
small{opacity:.6}
</style></head><body>
<h1>🧛 Vampiee</h1>
<small>Mark Stephen · Master Dubai Realtor · Updated ${esc(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dubai' }))} Dubai</small>
<h2>Lessons (${ls.length})</h2>
${ls.map((l) => `<div class="lesson"><span class="cat">${esc(l.category)}</span><br>${esc(l.text)}</div>`).join('\n') || '<p>No lessons yet. Teach her: “remember: …”</p>'}
<h2>Recent chat</h2>
${c.map((m) => `<div class="msg ${m.role}"><div class="who">${m.role === 'mark' ? 'Mark' : 'Vampiee'} · ${esc(m.date.slice(0, 16).replace('T', ' '))}</div>${esc(m.text)}</div>`).join('\n') || '<p>No chat yet.</p>'}
</body></html>`;
}

function writeExports(dir: string): string[] {
  fs.mkdirSync(dir, { recursive: true });
  const files: Array<[string, string]> = [
    ['vampiee-lessons.txt', lessonsTxt()],
    ['vampiee-chat.txt', chatTxt()],
    ['vampiee.html', viewerHtml()],
  ];
  for (const [name, content] of files) fs.writeFileSync(path.join(dir, name), content);
  return files.map(([n]) => n);
}

/** Import lessons + chat from Drive txt files (merge, dedupe, secrets refused by teach()). */
export function importFromDrive(): { importedLessons: number; importedChat: number; error?: string } {
  const dir = driveDir();
  if (!dir) return { importedLessons: 0, importedChat: 0 };
  let importedLessons = 0, importedChat = 0;
  try {
    const lf = path.join(dir, 'vampiee-lessons.txt');
    if (fs.existsSync(lf)) {
      for (const raw of fs.readFileSync(lf, 'utf8').split('\n')) {
        const line = raw.trim();
        if (!line || line.startsWith('Vampiee lessons') || line.startsWith('Edit/add') || line.startsWith('Updated:')) continue;
        const m = line.match(/^\[[^\]]+\]\s*\[([^\]]+)\]\s*(.+)$/) || line.match(/^[-*]\s*(.+)$/);
        const text = m ? (m[2] || m[1]) : line;
        const before = lessons(1000).length;
        const r = teach(text.replace(/ ⏎ /g, ' '), m && m[2] ? m[1] : 'drive', 'drive-import');
        if (r.ok && lessons(1000).length > before) importedLessons++;
      }
    }
    const cf = path.join(dir, 'vampiee-chat.txt');
    if (fs.existsSync(cf)) {
      const existing = loadChat();
      const seen = new Set(existing.map((m) => `${m.date}|${m.role}|${m.text}`));
      for (const raw of fs.readFileSync(cf, 'utf8').split('\n')) {
        const m = raw.trim().match(/^\[([^\]]+)\]\s*(Mark|Vampiee):\s*(.+)$/);
        if (!m) continue;
        const msg: ChatMsg = { date: m[1], role: m[2] === 'Mark' ? 'mark' : 'vampiee', text: m[3].replace(/ ⏎ /g, '\n') };
        const key = `${msg.date}|${msg.role}|${msg.text}`;
        if (!seen.has(key)) { existing.push(msg); seen.add(key); importedChat++; }
      }
      if (importedChat) saveChat(existing.sort((a, b) => a.date.localeCompare(b.date)));
    }
  } catch (e: any) {
    return { importedLessons, importedChat, error: String(e?.message || e) };
  }
  return { importedLessons, importedChat };
}

export function exportToDrive(): { files: string[]; dir: string; error?: string } {
  const localDir = path.join(DATA_DIR, 'export');
  try {
    const files = writeExports(localDir);
    const dir = driveDir();
    if (dir) writeExports(dir);
    return { files, dir: dir || localDir };
  } catch (e: any) {
    return { files: [], dir: driveDir(), error: String(e?.message || e) };
  }
}

/** Full sync: import Drive edits first, then export the merged result back. */
export function syncDrive() {
  const imp = importFromDrive();
  const exp = exportToDrive();
  return {
    ok: !imp.error && !exp.error,
    configured: Boolean(driveDir()),
    dir: exp.dir,
    files: exp.files,
    importedLessons: imp.importedLessons,
    importedChat: imp.importedChat,
    lessons: lessons(1000).length,
    chatMessages: loadChat().length,
    error: imp.error || exp.error || undefined,
  };
}

let timer: ReturnType<typeof setTimeout> | null = null;
export function scheduleExport() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { try { exportToDrive(); } catch {} }, 2000);
}
