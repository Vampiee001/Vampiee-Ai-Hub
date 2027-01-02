/**
 * Vampiee's private AI Board. Lives in DATA_DIR on Mark's machine (git-ignored),
 * used from the chat itself and from the AI Board tab. Never published.
 */
import fs from 'fs';
import path from 'path';

export interface BoardTask { id: number; at: string; task: string; status: 'open' | 'doing' | 'done'; proof: string }

const file = () => path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), 'vampiee-board.json');
const SECRET = /(api[_-]?key|password|secret|token\s*[:=]|sk-[a-z0-9]|AIza[0-9A-Za-z_-]{10,})/i;

export function boardTasks(): BoardTask[] {
  try { return JSON.parse(fs.readFileSync(file(), 'utf8')); }
  catch (e: any) { if (e?.code === 'ENOENT') return []; throw e; }
}
function save(tasks: BoardTask[]) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(tasks, null, 2));
}
const list = (tasks: BoardTask[]) => {
  const open = tasks.filter((t) => t.status !== 'done');
  return open.length
    ? `Private board:\n${open.map((t) => `${t.id}. [${t.status}] ${t.task}`).join('\n')}`
    : 'Private board: no open tasks. Say "add task: ..." to add one.';
};

/** Returns a reply when the message is a board command, otherwise null. */
export function handleBoardCommand(message: string): string | null {
  const m = String(message || '').trim();
  const add = m.match(/^add task\s*[:\-]\s*(.+)$/is);
  if (add) {
    if (SECRET.test(add[1])) return 'Not saved: that looks like a key or password.';
    const tasks = boardTasks();
    const id = tasks.reduce((n, t) => Math.max(n, t.id), 0) + 1;
    tasks.push({ id, at: new Date().toISOString(), task: add[1].trim().slice(0, 500), status: 'open', proof: '' });
    save(tasks);
    return `Added task ${id} to the private board.`;
  }
  const move = m.match(/^(claim|done)\s+(?:task\s+)?#?(\d+)\s*(?:[:\-]\s*(.+))?$/is);
  if (move) {
    const tasks = boardTasks();
    const t = tasks.find((x) => x.id === Number(move[2]));
    if (!t) return `No task ${move[2]} on the private board.`;
    const verb = move[1].toLowerCase();
    if (t.status === 'done') return `Task ${t.id} is already done.`;
    if (verb === 'claim' && t.status === 'doing') return `Task ${t.id} is already claimed.`;
    if (verb === 'done' && !move[3]) return `Add the proof: "done ${t.id}: what was done".`;
    if (move[3] && SECRET.test(move[3])) return 'Not saved: that looks like a key or password.';
    t.status = verb === 'claim' ? 'doing' : 'done';
    t.proof = move[3]?.trim().slice(0, 500) || t.proof;
    save(tasks);
    return `Task ${t.id} is now ${t.status}.`;
  }
  if (/^(show |read |open )?(my )?(ai )?(board|tasks)$/i.test(m)) return list(boardTasks());
  return null;
}
