export const AI_BOARD_URL = 'https://github.com/Vampiee001/Vampiee-Ai-Hub/blob/main/AI-BOARD.md';
export const AI_BOARD_STORAGE_KEY = 'vampiee-ai-board-entries';

export type AIConnectionState = Record<string, boolean>;

export function connectionFor(aiId: string, state: AIConnectionState | null): boolean {
  if (!state) return false;
  return Boolean(state[aiId]);
}

export function dubaiNow(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date).replace(',', '');
}

export function inviteText(aiName: string, objective: string): string {
  return `${aiName}, you are invited to Mark Stephen's AI Board inside Vampiee OS Brain Center.\nYour task: ${objective}\n\n1. Connect to GitHub repo Vampiee001/Vampiee-Ai-Hub, branch main (if you cannot, Mark can upload VAMPIEE-KNOWLEDGE.md + AI-BOARD.md).\n2. Read VAMPIEE-KNOWLEDGE.md and AI-BOARD.md first. Follow Mark's standing instructions there.\n3. Append a "doing" entry to AI-BOARD.md claiming your task (Dubai time, From/To/Task/Status/Done-proof). Append only, never delete others.\n4. Do the task. Commit code to the correct repo/branch, never keep changes only in this chat.\n5. Append a "done" entry with proof: commit link, live URL, tests, how Mark tests it.\nRules: no secrets, no client private data, no spending/posting/publishing/deleting or price/terms promises without Mark approval, never invent facts. If you cannot commit, give a ready patch + board entry text and say so plainly.\nStart by confirming: repo/files seen, knowledge+board read, task claimed.`;
}

export function boardEntryText(objective: string, selectedNames: string[], connectedNames: string[], at = dubaiNow()): string {
  const notConnected = selectedNames.filter((n) => !connectedNames.includes(n));
  return `### ${at} Dubai — From: Mark/Vampiee → To: ${selectedNames.join(', ') || 'All AIs'}\n- Task: ${objective}\n- Status: open\n- Details: Created in AI Sync Grid dispatch. Connected by key/config in Brain Hub: ${connectedNames.join(', ') || 'none detected'}. Not connected — invite via AI Board: ${notConnected.join(', ') || 'none'}. Each AI must read VAMPIEE-KNOWLEDGE.md + AI-BOARD.md, claim "doing", do the task, commit, append done-proof. No secrets/spend/post/terms without Mark approval, never invent.\n- Done-proof: not yet — waiting each AI claim + report`;
}

export function vampieeDispatchPlan(objective: string, selectedNames: string[], connectedNames: string[]): string {
  const notConnected = selectedNames.filter((n) => !connectedNames.includes(n));
  return [
    `🦇 Vampiee local plan (no fake fleet): "${objective}"`,
    `1. Board entry created in this device + copy text ready for GitHub AI-BOARD.md.`,
    `2. Connected by key/config here: ${connectedNames.join(', ') || 'none detected — I will not pretend otherwise'}.`,
    `3. Not connected: ${notConnected.join(', ') || 'none'} — Mark pastes each invite text into that AI; it reads knowledge+board, claims "doing", does, commits, appends done-proof.`,
    `4. I check replies on the board, merge honestly, and tell Mark one exact tap when blocked. No spend/post/terms promises without Mark.`,
  ].join('\n');
}
