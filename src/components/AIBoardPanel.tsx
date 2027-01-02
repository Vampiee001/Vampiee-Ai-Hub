import React, { useEffect, useState } from 'react';
import { ClipboardCopy, ExternalLink, Send } from 'lucide-react';

const BOARD_URL = 'https://github.com/Vampiee001/Vampiee-Ai-Hub/blob/main/AI-BOARD.md';
const STORAGE_KEY = 'vampiee-ai-board-entries';

const OPEN_TASKS = [
  'ChatGPT: connect GitHub Vampiee-Ai-Hub, read knowledge + board, confirm today stone',
  'Mark: create GitHub repo daily-stones-app, tell Spark "repo created"',
  'Mark laptop: git pull, restart Start-Vampiee',
  'Daily Stones Premium: Gemini + Stripe keys in Cloudflare only',
  'WhatsApp laptop bridge: Start, scan QR, test one message',
  'Telegram bot: /start, tap Owner units, tap a unit',
  'Render cancel decision about 2026-12-30',
  'KORE ad: Trakheesi permit + QR before any spend',
];

const INVITES: Record<string, string> = {
  ChatGPT:
    'ChatGPT, you are invited to Mark\'s AI Board. Connect GitHub repo Vampiee001/Vampiee-Ai-Hub (main), read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md first, claim your task with a "doing" entry, do it, commit to the correct repo/branch, append done-proof. No secrets, no spend/post without Mark approval, never invent. Confirm: repo seen, files read, task claimed, today\'s stone for Mark.',
  Claude:
    'Claude, you are invited to Mark\'s AI Board. Open GitHub repo Vampiee001/Vampiee-Ai-Hub (main), read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md first, claim your task with a "doing" entry, do it, commit to the correct repo/branch, append done-proof. No secrets, no spend/post without Mark approval, never invent. Confirm: repo seen, files read, task claimed.',
  Gemini:
    'Gemini, you are invited to Mark\'s AI Board. Read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md first (repo Vampiee001/Vampiee-Ai-Hub main; Mark can upload both files). Claim your task with a ready "doing" board entry, do the task, give ready file contents/patch + done entry text for Mark/Spark to commit if you cannot commit directly. No secrets, no spend/post without Mark approval, never invent. Confirm: files read, task understood.',
  Meta:
    'Meta AI, you are invited to Mark\'s AI Board. Read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md first (Mark can upload/paste both). You cannot commit to GitHub, so write your reply as a ready board entry (Dubai time, From: Meta AI, To, Task, Status, Done-proof) for Mark/Spark to commit into AI-BOARD.md. No secrets, no spend/post without Mark approval, never invent. Confirm: files read, today\'s stone for Mark.',
};

type BoardEntry = { from: string; to: string; task: string; status: string; at: string };

function dubaiNow(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date()).replace(',', '');
}

function entryText(e: BoardEntry): string {
  return `### ${e.at} Dubai — From: ${e.from} → To: ${e.to}\n- Task: ${e.task}\n- Status: ${e.status}\n- Details: written in Vampiee OS chat box AI Board\n- Done-proof: not yet`;
}

const COMMAND_EXAMPLES = ['Read AI Board', 'Today stone', 'Leads status', 'Apps status', 'Do Spark tasks'];

const STONES: Record<string, string> = {
  Monday: 'Left: Golden Rutilated Quartz. Right: Aquamarine.',
  Tuesday: 'Left: Golden Rutilated Quartz. Right: Red Jasper / Carnelian.',
  Wednesday: 'Left: Golden Rutilated Quartz. Right: Blue Chalcedony or Turquoise + Blue Topaz in pocket.',
  Thursday: 'Left: Golden Rutilated Quartz. Right: Green Aventurine + Pyrite on desk.',
  Friday: 'Left: Golden Rutilated Quartz. Right: Tiger\'s Eye with Red Coral Fish + Pyrite on desk.',
  Saturday: 'Left: Golden Rutilated Quartz. Right: Lavender Amethyst mix.',
  Sunday: 'Left: Golden Rutilated Quartz. Right: Black Onyx or Lava Stone.',
};

function vampieePlan(command: string): string {
  const c = command.toLowerCase();
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dubai', weekday: 'long' }).format(new Date());
  if (/stone/.test(c)) return `💎 Today (${day}, Dubai): ${STONES[day]} Black Tourmaline stays at home. Status: done.`;
  if (/lead/.test(c)) return '🎯 Leads plan: check EstatePulse CRM + channels, qualify budget/timeline/cash-mortgage/viewing, Hot/Warm/Cold, junk separate. No price/terms promises. Blocked items go to Mark with a draft. Status: doing — next proof is the updated lead list.';
  if (/app/.test(c)) return '📱 Apps status: EstatePulse (Cloudflare), Daily Stones, Vampiee OS phone, Vampiee Notes live. Premium AI/Stripe + other-AI worker wait for Mark keys in Cloudflare. Status: doing — no spend, no fake checkout.';
  if (/board|spark|sprk|task/.test(c)) return `🧠 I understand. Plan: 1) Read AI-BOARD.md open tasks (${OPEN_TASKS.length} open). 2) Claim one with a "doing" entry. 3) Do what I can locally as Spark's laptop hands. 4) Append done-proof. Blocked = one exact tap for Mark. Status: doing.`;
  return `⚡ Command received: "${command}". Plan: 1) Check AI Board + knowledge. 2) Claim it "doing". 3) Do the safe local part now, never spend/post/promise terms without Mark. 4) Report done-proof or one exact Mark tap if blocked. Status: doing.`;
}

export const AIBoardPanel: React.FC<{ onCommand?: (cmd: string) => void }> = ({ onCommand }) => {
  const [entries, setEntries] = useState<BoardEntry[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
  });
  const [from, setFrom] = useState('Mark');
  const [to, setTo] = useState('Spark');
  const [status, setStatus] = useState('open');
  const [task, setTask] = useState('');
  const [note, setNote] = useState('');
  const [cmdFrom, setCmdFrom] = useState('Spark');
  const [command, setCommand] = useState('');
  const [cmdReply, setCmdReply] = useState('');
  const [lastCmdEntry, setLastCmdEntry] = useState<BoardEntry | null>(null);

  const [tasks, setTasks] = useState<{ id: number; task: string; status: string }[]>([]);
  const [newTask, setNewTask] = useState('');
  const [boardNote, setBoardNote] = useState('');
  const board = async (cmd?: string) => {
    try {
      const r = await fetch('/api/vampiee/board', cmd ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command: cmd }) } : undefined);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setTasks(data.tasks);
      setBoardNote(data.reply || '');
    } catch (e: any) { setBoardNote(`Board unavailable: ${e?.message || 'Vampiee server not reachable'}`); }
  };
  useEffect(() => { board(); }, []);

  const sendCommand = (raw?: string) => {
    const cmd = (raw ?? command).trim();
    if (!cmd) return;
    const entry: BoardEntry = { from: cmdFrom, to: 'Vampiee', status: 'doing', task: `⚡ Spark Command: ${cmd}`, at: dubaiNow() };
    setEntries((prev) => [...prev, entry]);
    setLastCmdEntry(entry);
    setCmdReply(vampieePlan(cmd));
    setCommand('');
    onCommand?.(cmd);
    setNote('Command saved in this chat box. Copy board entry to share it with all AIs on GitHub.');
  };

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); } catch { /* device only */ }
  }, [entries]);

  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); setNote(`${label} copied — paste it to that AI / into AI-BOARD.md on GitHub.`); }
    catch { setNote('Copy blocked by browser — open GitHub board and paste manually.'); }
  };

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task.trim()) return;
    const entry: BoardEntry = { from, to, status, task: task.trim(), at: dubaiNow() };
    setEntries((prev) => [...prev, entry]);
    setTask('');
    setNote('Saved in this chat box (this device). Tap Copy entry to put it on the GitHub board for all AIs.');
  };

  const selectCls = 'px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-[11px] text-white focus:outline-none focus:border-rose-500';

  return (
    <div className="mt-3 max-h-[52vh] overflow-y-auto pr-1 space-y-3 text-left">
      <div className="p-3 rounded-2xl bg-slate-950/70 border border-emerald-500/40 space-y-2">
        <p className="text-xs font-extrabold text-white">🔒 Private board — saved on your laptop</p>
        {tasks.filter((t) => t.status !== 'done').map((t) => (
          <div key={t.id} className="flex items-center gap-2 text-[11px] text-slate-200">
            <span className="flex-1">{t.id}. [{t.status}] {t.task}</span>
            {t.status === 'open' && <button onClick={() => board(`claim ${t.id}`)} className="px-2 py-1 rounded bg-slate-800 cursor-pointer">Claim</button>}
            <button onClick={() => board(`done ${t.id}: marked done in AI Board tab`)} className="px-2 py-1 rounded bg-emerald-700 text-white cursor-pointer">Done</button>
          </div>
        ))}
        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (newTask.trim()) { board(`add task: ${newTask.trim()}`); setNewTask(''); } }}>
          <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="New private task…"
            className="flex-1 min-w-0 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white" />
          <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer">Add</button>
        </form>
        {boardNote && <p className="text-[11px] text-emerald-300 whitespace-pre-wrap">{boardNote}</p>}
      </div>

      <div className="p-3 rounded-2xl bg-slate-950/70 border border-indigo-500/30">
        <p className="text-xs font-extrabold text-white">🌐 Public GitHub board — for other AIs</p>
        <p className="text-[11px] text-slate-400 mt-1">
          Spark, Vampiee, ChatGPT, Claude, Gemini, Meta AI and Mark talk here. Read
          VAMPIEE-KNOWLEDGE.md + AI-BOARD.md first. Append only. No secrets, no client
          private data, no spend/post without Mark approval, never invent facts.
        </p>
        <a href={BOARD_URL} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold">
          <ExternalLink className="w-3.5 h-3.5" /> Open GitHub AI-BOARD.md
        </a>
      </div>

      <div className="p-3 rounded-2xl bg-slate-950/70 border border-amber-500/40 space-y-2">
        <p className="text-xs font-extrabold text-white">⚡ Spark Command</p>
        <p className="text-[11px] text-slate-400">Mark or Spark types a command here. Vampiee replies with plan + status in this chat, saves it, and it can be copied to the GitHub board.</p>
        <div className="flex flex-wrap gap-1.5">
          {COMMAND_EXAMPLES.map((ex) => (
            <button key={ex} onClick={() => sendCommand(ex)}
              className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-600 text-slate-200 hover:text-white border border-slate-700 cursor-pointer">{ex}</button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <select aria-label="Command from" value={cmdFrom} onChange={(e) => setCmdFrom(e.target.value)} className={selectCls}>
            {['Spark', 'Mark'].map((n) => <option key={n}>{n}</option>)}
          </select>
          <input value={command} onChange={(e) => setCommand(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); sendCommand(); } }}
            placeholder="Type command for Vampiee…"
            className="flex-1 min-w-0 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500" />
          <button onClick={() => sendCommand()} disabled={!command.trim()}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white rounded-lg text-[11px] font-bold cursor-pointer">
            <Send className="w-3.5 h-3.5" /> Send to Vampiee
          </button>
        </div>
        {cmdReply && (
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-200 leading-relaxed whitespace-pre-wrap">
            <span className="font-bold text-rose-400 font-mono block mb-1">Vampiee:</span>{cmdReply}
          </div>
        )}
        {lastCmdEntry && (
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => copy(entryText(lastCmdEntry) + `\n- Vampiee reply: ${cmdReply}`, 'Command entry')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer">
              <ClipboardCopy className="w-3.5 h-3.5" /> Copy board entry
            </button>
            <a href={BOARD_URL} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold">
              <ExternalLink className="w-3.5 h-3.5" /> Open GitHub board
            </a>
          </div>
        )}
      </div>

      <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
        <p className="text-[11px] font-bold text-rose-300 uppercase font-mono">Mark instructions</p>
        <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
          Branding: Mark Stephen, Master Dubai Realtor only. Leads first, qualify budget /
          timeline / cash-mortgage / viewing. Never price or terms in auto-reply. Free first,
          no duplicates, streams separate, short answers, one exact tap at a time.
        </p>
        <p className="text-[11px] font-bold text-rose-300 uppercase font-mono mt-3">Open tasks</p>
        <ul className="mt-1 space-y-1">
          {OPEN_TASKS.map((t, i) => (
            <li key={i} className="text-[11px] text-slate-300">• {t}</li>
          ))}
        </ul>
      </div>

      <form onSubmit={addEntry} className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
        <p className="text-[11px] font-bold text-rose-300 uppercase font-mono">Write board entry</p>
        <div className="flex flex-wrap gap-1.5">
          <select aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} className={selectCls}>
            {['Mark', 'Spark', 'Vampiee', 'ChatGPT', 'Claude', 'Gemini', 'Meta AI'].map((n) => <option key={n}>{n}</option>)}
          </select>
          <select aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} className={selectCls}>
            {['Spark', 'Vampiee', 'ChatGPT', 'Claude', 'Gemini', 'Meta AI', 'Mark', 'All AIs'].map((n) => <option key={n}>{n}</option>)}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
            {['open', 'doing', 'done', 'blocked', 'needs-mark'].map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        <textarea value={task} onChange={(e) => setTask(e.target.value)} rows={2}
          placeholder="Task / request / instruction for the other AIs…"
          className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500" />
        <button type="submit" disabled={!task.trim()}
          className="inline-flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white rounded-lg text-[11px] font-semibold cursor-pointer">
          <Send className="w-3.5 h-3.5" /> Add entry
        </button>
        {note && <p className="text-[11px] text-emerald-300">{note}</p>}
      </form>

      {entries.length > 0 && (
        <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
          <p className="text-[11px] font-bold text-rose-300 uppercase font-mono">Entries in this chat box</p>
          {entries.slice().reverse().map((e, i) => (
            <div key={i} className="text-[11px] text-slate-300 border-b border-slate-800/70 pb-2">
              <span className="text-slate-500 font-mono">{e.at} Dubai</span>{' '}
              <b className="text-white">{e.from} → {e.to}</b> · {e.status}
              <span className="block mt-0.5">{e.task}</span>
              <button onClick={() => copy(entryText(e), 'Entry')}
                className="mt-1 inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
                <ClipboardCopy className="w-3 h-3" /> Copy entry for GitHub
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800">
        <p className="text-[11px] font-bold text-rose-300 uppercase font-mono">✉️ Invite an AI</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {Object.keys(INVITES).map((name) => (
            <button key={name} onClick={() => copy(INVITES[name], `Invite ${name}`)}
              className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-700 cursor-pointer">
              Invite {name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
