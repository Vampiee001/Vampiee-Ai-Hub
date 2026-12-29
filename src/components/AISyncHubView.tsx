import React, { useEffect, useState } from 'react';
import { Layers, Cpu, Sparkles, Database, ClipboardCopy, ExternalLink, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { SyncedAIModel } from '../types';
import { AI_BOARD_URL, AI_BOARD_STORAGE_KEY, AIConnectionState, boardEntryText, connectionFor, dubaiNow, inviteText, vampieeDispatchPlan } from '../utils/aiDispatch';

interface AISyncHubViewProps {
  syncedAIs: SyncedAIModel[];
  onToggleSync: (id: string) => void;
  onDispatchMission: (objective: string, selectedModelNames: string[]) => Promise<string | null>;
  isDispatching: boolean;
  portfolioNetWorth: number;
  monthlyRevenue: number;
}

export const AISyncHubView: React.FC<AISyncHubViewProps> = ({ syncedAIs, portfolioNetWorth, monthlyRevenue }) => {
  const [objective, setObjective] = useState('');
  const [selectedModels, setSelectedModels] = useState<string[]>(syncedAIs.map((m) => m.name));
  const [activeSubTab, setActiveSubTab] = useState<'fleet' | 'dispatcher' | 'memory'>('dispatcher');
  const [connections, setConnections] = useState<AIConnectionState | null>(null);
  const [checked, setChecked] = useState(false);
  const [result, setResult] = useState('');
  const [entry, setEntry] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/vampiee/health')
      .then((r) => r.json())
      .then((d) => { if (alive) { setConnections(d.aiConnections || { 'gemini-brain': Boolean(d.geminiKey) }); setChecked(true); } })
      .catch(() => { if (alive) { setConnections({}); setChecked(true); } });
    return () => { alive = false; };
  }, []);

  const connected = syncedAIs.filter((ai) => connectionFor(ai.id, connections));
  const selectedConnected = connected.filter((ai) => selectedModels.includes(ai.name)).map((ai) => ai.name);

  const toggle = (name: string) => {
    setSelectedModels((prev) => prev.includes(name) ? (prev.length > 1 ? prev.filter((n) => n !== name) : prev) : [...prev, name]);
  };

  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); setNote(`${label} copied — paste it into that AI / AI-BOARD.md on GitHub.`); }
    catch { setNote('Copy blocked by browser — select the text below and copy manually.'); }
  };

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    const task = objective.trim();
    if (!task || selectedModels.length === 0) return;
    const text = boardEntryText(task, selectedModels, selectedConnected);
    setEntry(text);
    setResult(vampieeDispatchPlan(task, selectedModels, selectedConnected));
    try {
      const prev = JSON.parse(localStorage.getItem(AI_BOARD_STORAGE_KEY) || '[]');
      prev.push({ from: 'Mark/Vampiee', to: selectedModels.join(', '), status: 'open', task, at: dubaiNow() });
      localStorage.setItem(AI_BOARD_STORAGE_KEY, JSON.stringify(prev));
    } catch { /* device only */ }
    setNote('AI Board entry created on this device. Copy it to GitHub board + paste each invite into that AI. Nothing was sent to unconnected AIs.');
  };

  const statusLabel = (ai: SyncedAIModel) => !checked
    ? 'Checking key/config…'
    : connectionFor(ai.id, connections)
      ? 'Key/config detected in Brain Hub'
      : 'Not connected — invite via AI Board';

  return (
    <div className="flex flex-col h-full bg-[#0d0f17]/90 rounded-2xl border border-slate-800/80 shadow-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between px-6 py-4 bg-slate-900/60 border-b border-slate-800/70 backdrop-blur-md">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400"><Layers className="w-5 h-5" /></div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              AI Sync Grid — honest status
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                {checked ? `${connected.length}/${syncedAIs.length} KEY/CONFIG DETECTED` : 'CHECKING…'}
              </span>
            </h2>
            <p className="text-xs text-slate-400">No fake synced fleet. Unconnected AIs work only after Mark invites them via AI Board.</p>
          </div>
        </div>
        <div className="flex items-center p-1 rounded-xl bg-slate-800/80 border border-slate-700/60 mt-2 sm:mt-0">
          {([['dispatcher', '⚡ AI Board Dispatcher'], ['fleet', `🌐 AI Nodes (${syncedAIs.length})`], ['memory', '🧠 Memory (local/demo)']] as const).map(([id, label]) => (
            <button key={id} onClick={() => setActiveSubTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${activeSubTab === id ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {activeSubTab === 'dispatcher' && (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-900/90 via-[#121422] to-slate-950 border border-slate-800 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2"><Cpu className="w-5 h-5 text-rose-400" />
                  <h3 className="text-base font-bold text-white">Dispatch via AI Board (real)</h3></div>
                <span className="text-xs text-slate-400">Creates board entry + invite text. It does not magically message unconnected AIs.</span>
              </div>
              <div className="flex flex-wrap gap-2 mb-4">
                {syncedAIs.map((ai) => {
                  const isSelected = selectedModels.includes(ai.name);
                  const isConnected = connectionFor(ai.id, connections);
                  return (
                    <button key={ai.id} onClick={() => toggle(ai.name)} title={statusLabel(ai)}
                      className={`text-xs px-3 py-1.5 rounded-xl border flex items-center gap-2 transition-all cursor-pointer ${isSelected ? 'bg-slate-800 text-white border-rose-500/50' : 'bg-slate-900/60 text-slate-400 border-slate-800 opacity-60 hover:opacity-100'}`}>
                      <span className={`w-2 h-2 rounded-full ${checked && isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                      <span className="font-medium">{ai.name}</span>
                      <span className="text-[10px] text-slate-400 font-mono">({checked && isConnected ? 'key detected' : 'not connected'})</span>
                    </button>
                  );
                })}
              </div>
              <form onSubmit={handleDispatch} className="space-y-3">
                <textarea value={objective} onChange={(e) => setObjective(e.target.value)} rows={4}
                  placeholder="Task for the AIs (e.g. 'Review EstatePulse KORE landing page, claim on AI Board, commit fix, append done-proof')…"
                  className="w-full px-4 py-3 bg-slate-950/80 text-slate-100 placeholder-slate-500 rounded-xl border border-slate-800 focus:outline-none focus:border-rose-500 text-sm" />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <span className="text-xs text-slate-400 flex items-center">Presets:</span>
                    {[
                      ['💡 App task', 'Pick one open AI Board task for Mark\'s apps, claim it doing, do it, commit, append done-proof.'],
                      ['🎯 Leads task', 'Help qualify EstatePulse leads: budget/timeline/cash-mortgage/viewing, Hot/Warm/Cold, no price/terms promises. Claim on AI Board first.'],
                      ['⚡ Sprint delegation', 'Read AI-BOARD.md open tasks, claim one task that fits your strength, do it, commit, append done-proof.'],
                    ].map(([label, text]) => (
                      <button key={label} type="button" onClick={() => setObjective(text)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer">{label}</button>
                    ))}
                  </div>
                  <button type="submit" disabled={!objective.trim()}
                    className="px-6 py-2.5 bg-gradient-to-r from-rose-600 to-indigo-600 disabled:opacity-40 text-white font-semibold rounded-xl text-xs flex items-center gap-2 shadow-lg cursor-pointer">
                    <Sparkles className="w-4 h-4 text-rose-200" />
                    <span>Create AI Board dispatch for {selectedModels.length} AIs</span>
                  </button>
                </div>
              </form>
              {note && <p className="mt-3 text-xs text-emerald-300">{note}</p>}
            </div>

            {result && (
              <div className="p-6 rounded-2xl bg-slate-900/90 border border-indigo-500/40 shadow-2xl space-y-4">
                <h4 className="text-sm font-bold text-white uppercase tracking-wider font-mono">Vampiee local reply plan</h4>
                <div className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed bg-slate-950/60 p-5 rounded-xl border border-slate-800/70">{result}</div>
                <div>
                  <p className="text-xs font-bold text-slate-300 mb-2">1) Copy board entry → paste into GitHub AI-BOARD.md</p>
                  <pre className="text-[11px] text-slate-300 whitespace-pre-wrap bg-slate-950/60 p-4 rounded-xl border border-slate-800/70">{entry}</pre>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button onClick={() => copy(entry, 'Board entry')} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs cursor-pointer"><ClipboardCopy className="w-3.5 h-3.5" /> Copy board entry</button>
                    <a href={AI_BOARD_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"><ExternalLink className="w-3.5 h-3.5" /> Open GitHub board</a>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-300 mb-2">2) Copy invite per AI → paste into that AI</p>
                  <div className="flex flex-wrap gap-2">
                    {selectedModels.map((name) => (
                      <button key={name} onClick={() => copy(inviteText(name, objective.trim()), `Invite ${name}`)}
                        className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white border border-slate-700 cursor-pointer">Copy invite: {name}</button>
                    ))}
                    <button onClick={() => copy(selectedModels.map((n) => inviteText(n, objective.trim())).join('\n\n---\n\n'), 'All invites')}
                      className="text-[11px] px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white border border-rose-500 cursor-pointer">Copy all invites</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeSubTab === 'fleet' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div><h3 className="text-sm font-bold text-white">AI nodes — real connection status</h3>
                <p className="text-xs text-slate-400">Green only when Brain Hub server detects that AI's key/config (value never shown). Others: invite via AI Board.</p></div>
              <div className="text-xs font-mono text-amber-300 flex items-center gap-1.5 bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20">
                <AlertTriangle className="w-3.5 h-3.5" /> No continuous sync claimed
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {syncedAIs.map((ai) => {
                const isConnected = checked && connectionFor(ai.id, connections);
                return (
                  <div key={ai.id} className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center space-x-3">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${ai.avatarColor} flex items-center justify-center font-bold text-white text-xs shadow-md`}>{ai.name.slice(0, 2).toUpperCase()}</div>
                        <div>
                          <div className="flex items-center gap-2"><h4 className="text-sm font-bold text-white">{ai.name}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded font-mono bg-slate-800 text-slate-300 border border-slate-700">{ai.provider}</span></div>
                          <p className="text-xs text-rose-400 font-medium">{ai.role}</p>
                        </div>
                      </div>
                      <span className={`text-[10px] px-2.5 py-1 rounded-lg font-mono font-medium border ${isConnected ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-300 border-amber-500/30'}`}>
                        {isConnected ? 'KEY DETECTED' : 'NOT CONNECTED'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{ai.specialty}</p>
                    <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className={isConnected ? 'text-emerald-400' : 'text-amber-300'}>{statusLabel(ai)}</span>
                      {!isConnected && (
                        <button onClick={() => copy(inviteText(ai.name, objective.trim() || 'Read AI-BOARD.md open tasks, claim one, do it, commit, append done-proof.'), `Invite ${ai.name}`)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-indigo-600 text-slate-200 cursor-pointer"><ClipboardCopy className="w-3 h-3" /> Copy invite</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeSubTab === 'memory' && (
          <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
            <div className="flex items-center space-x-2"><Database className="w-5 h-5 text-indigo-400" />
              <h3 className="text-base font-bold text-white">Memory — local + AI Board files (not auto-broadcast)</h3></div>
            <p className="text-xs text-slate-300">Real shared memory is the files other AIs read: VAMPIEE-KNOWLEDGE.md + AI-BOARD.md on GitHub. This app does not automatically embed memory into Claude/GPT/Perplexity/Midjourney, and wealth numbers below are demo/local until Mark enters real numbers.</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[11px] text-slate-400 uppercase font-mono">Wealth (demo/local)</span>
                <p className="text-lg font-bold text-amber-400 font-mono mt-1">${portfolioNetWorth.toLocaleString()}</p>
                <span className="text-[11px] text-slate-400">Demo numbers — not bank/broker synced</span></div>
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[11px] text-slate-400 uppercase font-mono">Revenue (demo/local)</span>
                <p className="text-lg font-bold text-amber-400 font-mono mt-1">${monthlyRevenue.toLocaleString()}/mo</p>
                <span className="text-[11px] text-slate-400">Edit with real numbers before trusting</span></div>
              <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span className="text-[11px] text-slate-400 uppercase font-mono">Shared files</span>
                <p className="text-sm font-bold text-indigo-300 mt-1 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> GitHub AI Board</p>
                <a href={AI_BOARD_URL} target="_blank" rel="noopener noreferrer" className="text-[11px] text-indigo-300 underline">Open AI-BOARD.md</a></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
