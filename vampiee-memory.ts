/**
 * Vampiee learning memory — lessons Mark teaches her, kept on disk so she
 * gets better every day instead of starting blank. No secrets: anything
 * that looks like a key/password/token is refused.
 */
import fs from 'fs';
import path from 'path';
import { isNearDuplicate } from './vampiee-brain';

export interface Lesson { id: string; date: string; category: string; text: string; source: string }
interface Store { lessons: Lesson[]; lastDailyLearn: string }

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'vampiee-memory.json');
const MAX = 300;
const SECRET = /(api[_-]?key|password|secret|token\s*[:=]|sk-[a-z0-9]|AIza[0-9A-Za-z_-]{10,})/i;

function load(): Store {
  try { const s = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (Array.isArray(s.lessons)) return { lessons: s.lessons, lastDailyLearn: s.lastDailyLearn || '' }; } catch {}
  const seed: Store = { lessons: [
    'Leads first: qualify budget/timeline/WhatsApp, hot leads same day.',
    'Short answers, one next step. Mark replies short (ok/done/do it).',
    'Never invent price/availability/ROI/permit; Mark confirms live.',
    'Personal branding only: Mark Stephen, Master Dubai Realtor.',
    'No sending, quoting terms, publishing or spending without Mark approval.',
  ].map((text, i) => ({ id: `seed-${i}`, date: new Date().toISOString(), category: 'core', text, source: 'seed' })), lastDailyLearn: '' };
  try { save(seed); } catch {}
  return seed;
}
function save(s: Store) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2));
}

export function teach(text: string, category = 'general', source = 'mark'): { ok: boolean; reason?: string; lesson?: Lesson } {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (clean.length < 4) return { ok: false, reason: 'too short' };
  if (SECRET.test(clean)) return { ok: false, reason: 'looks like a secret — never teach Vampiee keys/passwords' };
  const store = load();
  if (isNearDuplicate(clean, store.lessons.map((l) => l.text))) return { ok: true, reason: 'already known (near-duplicate skipped)' };
  const lesson: Lesson = { id: `l-${Date.now()}`, date: new Date().toISOString(), category: String(category).slice(0, 40), text: clean, source };
  store.lessons.push(lesson);
  store.lessons = store.lessons.slice(-MAX);
  save(store);
  return { ok: true, lesson };
}

export function lessons(limit = 40): Lesson[] { return load().lessons.slice(-limit); }

export function memoryPrompt(): string {
  const ls = lessons(40);
  if (!ls.length) return '';
  return `\nLESSONS MARK TAUGHT YOU (follow these; newest last):\n${ls.map((l) => `- [${l.category}] ${l.text}`).join('\n')}\n`;
}

/** Once a day: distil recent lessons into one dated reflection lesson. */
export function dailyLearnIfDue(): boolean {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
  const store = load();
  if (store.lastDailyLearn === today) return false;
  store.lastDailyLearn = today;
  save(store);
  const recent = store.lessons.filter((l) => l.source !== 'daily').slice(-5);
  if (recent.length) {
    teach(`Daily review ${today}: keep applying — ${recent.map((l) => l.text).join(' | ')}`.slice(0, 500), 'daily', 'daily');
  }
  return true;
}
