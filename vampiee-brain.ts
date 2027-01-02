/**
 * Vampiee Brain upgrades — pure, testable helpers (no secrets, no network).
 * App registry/status, ranked+deduplicated brain search, near-duplicate
 * lesson detection, no-repeat daily blog draft rotation, health summary.
 */

export interface MarkApp {
  id: string; name: string; repo: string; status: string;
  liveUrl?: string; nextStep: string; stream: 'leads' | 'ai-apps' | 'separate';
}

/** Single source of truth Vampiee uses when Mark asks "what apps / status?" */
export const MARK_APPS: MarkApp[] = [
  { id: 'estatepulse', name: 'EstatePulse', repo: 'Vampiee001/EstatePulse-', status: 'Live on Render; free Cloudflare version built+tested locally, deploy result unconfirmed; Render disk full (ENOSPC) — do not restart/redeploy until writable', liveUrl: 'https://estatepulse-uh8m.onrender.com', nextStep: 'Confirm Cloudflare deploy + Supabase/R2, backup leads, parallel test, only then cancel Render', stream: 'leads' },
  { id: 'memory-to-melody', name: 'Memory to Melody', repo: 'Vampiee001/memory-to-melody-studio', status: 'Lovable-free code pushed; own Cloudflare site not yet connected; free 3 previews/day, Creator AED29/300cr, Pro AED79/1200cr, Gift AED19', nextStep: 'Connect Cloudflare Workers to GitHub, env vars, Supabase credits migration + key rotation, test one Arabic song before advertising singer', stream: 'ai-apps' },
  { id: 'vampiee-ai-hub', name: 'Vampiee AI Brain Hub', repo: 'Vampiee001/Vampiee-Ai-Hub', status: 'Brain server (search/status/teach/memory/Drive text-html) built; runs local phone+laptop, no paid hosting; free landing page pushed, GitHub Pages not enabled', nextStep: 'Finish local install (Gemini key/access code/Drive in local .env), enable GitHub Pages main /docs', stream: 'ai-apps' },
  { id: 'vampiee-notes', name: 'Vampiee Notes', repo: 'Vampiee001/Vampiee-Notes-AI', status: 'Private smart notebook (Android/Windows/Web PWA), notes on-device/encrypted private server, no live deployment, last update 2026-11-16', nextStep: 'Security review + HTTPS/private storage before launch; keep notes private, never commit them', stream: 'ai-apps' },
  { id: 'trade-signal', name: 'Trade Signal (rename pending)', repo: 'Vampiee001/Trade-Signal-', status: 'AI trading-signal + MT5 bridge prototype; trust/financial-advice risk — parked, do not sell signals or promise profit', nextStep: 'Mark picks new name; keep parked behind leads + Memory to Melody', stream: 'separate' },
  { id: 'lux-estate', name: 'Lux Estate', repo: 'Vampiee001/Lux-Estate-', status: 'Android app with Play blockers (app id, google-services.json, signing keystore, privacy/testers)', nextStep: 'Fix blockers only after leads/Memory launch', stream: 'separate' },
  { id: 'off-plan-concierge', name: 'Off-plan Concierge', repo: 'Vampiee001/Off-plan-Concierge-', status: 'Merged into EstatePulse /offplan; not separately deployed', nextStep: 'No separate work — EstatePulse is canonical', stream: 'leads' },
  { id: 'aura', name: 'Aura', repo: 'Vampiee001/Aura-', status: 'Prototype, no launch decision', nextStep: 'Parked', stream: 'separate' },
  { id: 'vanguard-emailer', name: 'Vanguard Emailer', repo: 'Vampiee001/Vanguard-Emailer-', status: 'Prototype, no launch decision', nextStep: 'Parked', stream: 'separate' },
  { id: 'vampiee-property-bot', name: 'Vampiee Property Bot', repo: 'local: vampiee-property-bot', status: 'Prototype; EstatePulse Vampiee assistant is the live one', nextStep: 'Parked', stream: 'leads' },
];

const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s: string) => norm(s).split(' ').filter((w) => w.length > 1);

/** Jaccard similarity on word sets — catches near-duplicate lessons. */
export function similarity(a: string, b: string): number {
  const A = new Set(words(a)); const B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let hit = 0; for (const w of A) if (B.has(w)) hit++;
  return hit / (A.size + B.size - hit);
}
export const isNearDuplicate = (text: string, existing: string[], threshold = 0.8) =>
  existing.some((e) => norm(e) === norm(text) || similarity(text, e) >= threshold);

export interface BrainHit { source: string; category: string; date: string; text: string; score: number }

/** Ranked search: phrase match > all terms > frequency; deduped lines. */
export function rankSearch(query: string, docs: { source: string; category: string; date: string; text: string }[], limit = 20): BrainHit[] {
  const q = norm(query); const terms = words(query);
  if (!terms.length) return [];
  const seen = new Set<string>(); const hits: BrainHit[] = [];
  for (const d of docs) {
    const key = norm(d.text); if (!key || seen.has(key)) continue; seen.add(key);
    const hay = norm(`${d.category} ${d.text}`);
    let score = 0;
    if (q.length > 2 && hay.includes(q)) score += 10;
    for (const t of terms) { const n = hay.split(t).length - 1; if (n) score += 2 + Math.min(n - 1, 3); }
    if (terms.every((t) => hay.includes(t))) score += 5;
    if (d.source === 'lesson') score += 1; // Mark-taught lessons outrank static lines
    if (score > 1) hits.push({ ...d, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, Math.min(Math.max(limit, 1), 50));
}

const BLOG_HOOKS: Record<string, string[]> = {
  'memory-to-melody': ['Turn one photo into a song for someone you love', 'A gift song in Arabic, made from your memory', 'Free previews, honest pricing, no fake singer'],
  'vampiee-notes': ['Your notebook, but it thinks with you', 'Private notes, encrypted, yours only'],
  'estatepulse': ['Dubai off-plan, qualified before the call', 'Leads first: no junk, only qualified buyers'],
  'vampiee-ai-hub': ['Meet Vampiee: the assistant who learns every day', 'One brain for all of Mark\u2019s apps'],
};
const BLOG_APPS = Object.keys(BLOG_HOOKS);

/**
 * No-repeat daily blog draft: deterministic rotation by Dubai date,
 * skips any app/hook in `used` (pass tracking list), wraps to a new
 * cycle only when everything was used. Draft only — Mark approves publish.
 */
export function dailyBlogDraft(dateISO: string, used: string[] = []) {
  const day = Math.floor(Date.parse(`${dateISO}T00:00:00Z`) / 86400000);
  const usedSet = new Set(used.map((u) => norm(u)));
  for (let i = 0; i < 64; i++) {
    const app = MARK_APPS.find((a) => a.id === BLOG_APPS[(day + i) % BLOG_APPS.length])!;
    const hooks = BLOG_HOOKS[app.id]; const hook = hooks[Math.floor((day + i) / BLOG_APPS.length) % hooks.length];
    if (usedSet.has(norm(app.id)) && usedSet.has(norm(hook))) continue;
    if (usedSet.has(norm(`${app.id}|${hook}`))) continue;
    return {
      date: dateISO, app: app.id, appName: app.name, hook,
      draft: `${hook} 🦇\n\n${app.name}: ${app.status}.\nNext: ${app.nextStep}.\n\n— Vampiee AI, by Mark Stephen\n#VampieeAI #Dubai #AIapps`,
      publishRule: 'Draft only. Publish once, no repeat, only after Mark approves; Vampiee Facebook Page admin must be verified first.',
    };
  }
  return { date: dateISO, app: '', appName: '', hook: '', draft: '', publishRule: 'Cycle complete — start new cycle with fresh hooks.' };
}

export function healthSummary(input: { geminiKey: boolean; accessCodeSet: boolean; driveConfigured: boolean; lessons: number }) {
  const checks = [
    { name: 'offline-brain', ok: true, detail: 'search/teach/memory work with no API key' },
    { name: 'gemini', ok: input.geminiKey, detail: input.geminiKey ? 'key set (value never shown)' : 'no GEMINI_API_KEY — offline answers only' },
    { name: 'access-code', ok: input.accessCodeSet, detail: input.accessCodeSet ? 'API gated' : 'VAMPIEE_ACCESS_CODE not set — local use only' },
    { name: 'drive-sync', ok: input.driveConfigured, detail: input.driveConfigured ? 'Drive text/html sync on' : 'exports to data/export until Drive folder set' },
    { name: 'lessons', ok: input.lessons > 0, detail: `${input.lessons} lessons stored` },
    { name: 'app-registry', ok: MARK_APPS.length > 0, detail: `${MARK_APPS.length} apps registered` },
  ];
  return { ok: checks.every((c) => c.name === 'offline-brain' || c.ok || c.name !== 'lessons'), checks };
}

/** AI Board intent — Mark may type it short/typo'd: "Read Ai Board do sprks task". */
export const AI_BOARD_RAW_URL = 'https://raw.githubusercontent.com/Vampiee001/Vampiee-Ai-Hub/main/AI-BOARD.md';
export const AI_BOARD_OPEN_TASKS = [
  'ChatGPT: connect GitHub Vampiee001/Vampiee-Ai-Hub, read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md, confirm today\'s stone',
  'Mark: create GitHub repo daily-stones-app (public, no README), tell Spark "repo created"',
  'Mark laptop: git pull in Vampiee folder, restart Start-Vampiee',
  'Daily Stones Premium: Gemini + Stripe keys in Cloudflare secrets only, then switch AI Photos live',
  'WhatsApp laptop bridge: download zip, Start, scan QR, test one message',
  'Telegram Vampiee Property Bot: Mark /start, tap Owner units, tap a unit',
  'Render cancel decision about 2026-12-30 (Cloudflare primary)',
  'KORE ad: Trakheesi permit + Madmoun QR before any spend (paused)',
];
export function isAIBoardIntent(message: string): boolean {
  const m = ' ' + String(message || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  return /\b(ai board|board tasks?|sprk|sprks|sparks? tasks?|spark task|read .*board|do .*tasks?|laptop hands)\b/.test(m)
    || (m.includes(' board ') && /(read|do|task|spark|sprk)/.test(m));
}
export function parseAIBoardOpenTasks(boardText: string): string[] {
  const rows: string[] = [];
  for (const line of String(boardText || '').split('\n')) {
    const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
    if (cells.length >= 4 && /^\d+$/.test(cells[0])) rows.push(`${cells[1]} (${cells[2]}, ${cells[3]})`);
  }
  return rows;
}
export function aiBoardReply(boardText?: string): string {
  const live = boardText ? parseAIBoardOpenTasks(boardText) : [];
  const tasks = live.length ? live : AI_BOARD_OPEN_TASKS;
  return [
    'Yes Mark, I understand 🧠 AI Board = Spark\'s orders for me. I am Spark\'s laptop hands.',
    '',
    'Spark\'s tasks for me (Vampiee OS on laptop):',
    '1. git pull Vampiee-Ai-Hub in the laptop Vampiee folder, restart Start-Vampiee.',
    '2. Verify the 🧠 AI Board tab inside my chat box (💬 Chat Vampiee | 🧠 AI Board) and report screenshot/board entry to Mark/Spark.',
    '3. Every start: read AI-BOARD.md open tasks, claim one with a "doing" entry, do what I can locally (files/code/browser I control), append done-proof. Never spend/post/publish/promise price or terms/handle secrets.',
    '4. Blocked? I tell Mark ONE exact tap/step, nothing more.',
    '',
    (live.length ? 'Open tasks (live AI-BOARD.md just read):' : 'Open tasks (embedded copy — live board fetch unavailable):'),
    ...tasks.map((t, i) => `${i + 1}. ${t}`),
    '',
    'Protocol: read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md first → claim "doing" → do → append done-proof (append only, never delete others).',
    'If you cannot see the 🧠 AI Board tab in my chat box: Mark, run git pull in the Vampiee folder and restart Start-Vampiee, then tap the AI Board tab.',
    'Next step: Mark, tell me "claim task 3" or tap the AI Board tab and write my doing entry.',
  ].join('\n');
}
export async function fetchAIBoardReply(fetchFn: typeof fetch = fetch): Promise<string> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetchFn(AI_BOARD_RAW_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) throw new Error(String(r.status));
    return aiBoardReply(await r.text());
  } catch { return aiBoardReply(); }
}

/** Mark's daily stones, Sunday first (VAMPIEE-KNOWLEDGE.md). */
const RIGHT_WRIST = ['Black Onyx or Lava', 'Aquamarine', 'Red Jasper or Carnelian', 'Blue Chalcedony or Turquoise (Blue Topaz in pocket)', 'Green Aventurine (Pyrite on desk)', "Tiger's Eye with Red Coral Fish", 'Lavender Amethyst'];
export const dubaiWeekday = (now: Date = new Date()) => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dubai', weekday: 'long' }).format(now);
export const isStoneIntent = (m: string) => /\bstones?\b/i.test(m) && /\b(today|todays|wear|daily)\b/i.test(m);
export function todayStoneReply(now: Date = new Date()): string {
  const day = dubaiWeekday(now);
  const i = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(day);
  return `${day}: left wrist Golden Rutilated Quartz, right wrist ${RIGHT_WRIST[i]}. Black Tourmaline stays home. Traditional beliefs, for enjoyment only.`;
}
export const isPriceIntent = (m: string) => /\b(price|prices|pricing|how much|cost|available|availability|payment plan|discount)\b/i.test(m);
export const PRICE_ENQUIRY_REPLY = 'Thanks for your interest. Mark will confirm price and availability directly. To help him: what is your budget, when do you plan to buy, and would you like a viewing? WhatsApp Mark +971 58 553 8382.';
