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

export const AIBoardPanel: React.FC = () => {
  const [entries, setEntries] = useState<BoardEntry[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
  });
  const [from, setFrom] = useState('Mark');
  const [to, setTo] = useState('Spark');
  const [status, setStatus] = useState('open');
  const [task, setTask] = useState('');
  const [note, setNote] = useState('');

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
      <div className="p-3 rounded-2xl bg-slate-950/70 border border-indigo-500/30">
        <p className="text-xs font-extrabold text-white">🧠 AI Board — inside Vampiee OS</p>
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
