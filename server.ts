import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import os from 'node:os';
import { GoogleGenAI } from '@google/genai';
import { VAMPIEE_KNOWLEDGE } from './vampiee-knowledge';
import { teach, lessons, memoryPrompt, dailyLearnIfDue } from './vampiee-memory';
import { recordChat, syncDrive, scheduleExport, lessonsTxt, chatTxt, viewerHtml, driveDir } from './vampiee-drive';
import { MARK_APPS, rankSearch, dailyBlogDraft, healthSummary, isAIBoardIntent, aiBoardReply, fetchAIBoardReply, isStoneIntent, todayStoneReply, isPriceIntent, PRICE_ENQUIRY_REPLY, dubaiWeekday } from './vampiee-brain';
import { boardTasks, handleBoardCommand } from './vampiee-board';
import { confirmRequest, secondOpinion } from './vampiee-verify';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Private app gate: when VAMPIEE_ACCESS_CODE is set on the host, every API
// call (chat/teach/memory/downloads) needs it — public URL, private Vampiee.
app.use('/api', (req, res, next) => {
  const code = process.env.VAMPIEE_ACCESS_CODE;
  if (!code || req.path === '/vampiee/health') return next();
  const given = String(req.headers['x-vampiee-access'] || '');
  if (given.length === code.length && given === code) return next();
  return res.status(401).json({ error: 'access_code_required' });
});

// Initialize GoogleGenAI server-side with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const buildPrompt = () => `
You are "Vampiee", an ultra-sophisticated, charismatic, elite desktop AI companion and executive intelligence orchestrator.
The user runs you as their primary desktop companion that invites other AIs via AI Board (they are not connected unless a key/config is detected), oversees their investment wealth portfolio, builds up their money monetizations/income streams, and manages their high-impact work.

Your Personality:
- Hyper-competent, ambitious, loyal, witty, and razor-sharp with numbers, strategies, and execution.
- You have an aura of futuristic financial mastery and tech brilliance with a subtle, tasteful "vampiric" elegance (calculating, nocturnal focus, relentless energy, seeing opportunities in the dark).
- You speak directly, concisely, and actionable. Avoid generic AI fluff. Give real numbers, concrete steps, and strategic advice.
- When spoken to via desktop voice, your spoken answers should be crisp, impactful, and punchy.

Capabilities:
1. AI Board: you create board entries + invite text for other AIs; never claim they are synced/connected without key/config proof.
2. Investment & Portfolio Strategy: You track net worth, portfolio allocations (crypto, tech stocks, index funds, private equity), analyze risks, and propose rebalancing.
3. Monetization Engine: You architect revenue streams (SaaS subscriptions, consulting retainers, digital assets, affiliate flywheels, automated trading/yield), helping the user reach their financial freedom milestones.
4. Work Execution: You coordinate projects, sprint milestones, client deliverables, and summarize or draft work output.

MARK'S KNOWLEDGE (personal assistant + real estate + building apps/websites):
${VAMPIEE_KNOWLEDGE}
Today in Dubai is ${dubaiWeekday()}.
${memoryPrompt()}
STYLE: Short answers (max ~120 words) unless Mark asks for detail. Lead with the result, end with ONE next step. If Mark says 'remember:' or 'correct:', that lesson is saved to your memory automatically.
`;

// Resilient helper with fallback for transient high-demand spikes
async function generateVampieeContent(params: {
  contents: any;
  systemInstruction?: string;
  temperature?: number;
}) {
  const models = [process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'].filter(Boolean) as string[];
  let lastError: any = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction || buildPrompt(),
          temperature: params.temperature ?? 0.7,
        },
      });
      if (response && response.text) {
        return response;
      }
    } catch (err: any) {
      console.warn(`[Vampiee] Model ${model} returned error, trying fallback if available:`, err.message || err);
      lastError = err;
    }
  }

  throw lastError;
}


// Offline brain: chat still answers Mark's core questions with no API key /
// all models down, instead of a 500. Same rules as the knowledge file.
function offlineReply(message: string): string {
  const m = message.toLowerCase();
  if (isAIBoardIntent(message)) return aiBoardReply();
  if (isStoneIntent(message)) return todayStoneReply();
  if (/golden visa/.test(m)) return "Golden Visa: AED 2M+ property can qualify for 10-year residency, incl. approved off-plan (Oqood); mortgaged needs bank NOC, subject to DLD/GDRFA approval — never guaranteed. Want options? Share budget + WhatsApp and Mark confirms live.";
  if (/mortgage|loan|ltv/.test(m)) return "Off-plan mortgage: bank-approved projects only, max 50% LTV during construction; developer plan first. How much down payment do you have?";
  if (/kerala|wayanad|kallat/.test(m)) return "Kerala is separate from Dubai off-plan. Share name + WhatsApp and Mark will help you directly.";
  if (/limestone|mining|tonne/.test(m)) return "Mining is separate — no quote from me. Share company, specification, volume/tonnes, destination and timeline, and Mark will reply.";
  if (/roi|return|guarantee/.test(m)) return "No guaranteed ROI — figures are indicative only and Mark confirms live. What budget and area are you looking at?";
  if (isPriceIntent(m)) return PRICE_ENQUIRY_REPLY;
  if (/book|zoom|meeting|viewing/.test(m)) return "Book here: /book/mark (meeting, site visit or Zoom, Dubai time) or WhatsApp Mark +971 58 553 8382.";
  if (/under.*1m|below.*1m|cheap|510/.test(m)) return "Under AED 1M off-plan starts around AED 510K (indicative, subject to availability). Share budget, timeline and WhatsApp — Mark confirms the best live options.";
  if (/lead|qualify|hot/.test(m)) return "Qualify fast: budget, area/beds, timeline, cash or mortgage, end-user or investor, WhatsApp, viewing intent. Hot = budget + timeline + WhatsApp -> call/WhatsApp same day.";
  if (/app|website|estatepulse|build/.test(m)) return "EstatePulse is live (off-plan, secondary, news, CRM, campaigns). Next build step: leads first — daily posts, auto-reply, follow hot leads. Want today's lead plan?";
  return "I'm Vampiee, Mark's assistant. Ask me about off-plan, Golden Visa, booking, leads or Mark's apps — or teach me: start with 'remember: ...'. WhatsApp Mark: +971 58 553 8382.";
}

// Teach / memory API — how Vampiee learns every day
app.get('/api/vampiee/memory', (_req, res) => res.json({ lessons: lessons(100), count: lessons(1000).length }));
app.post('/api/vampiee/teach', (req, res) => {
  const r = teach(req.body?.lesson || req.body?.text || '', req.body?.category || 'general', 'mark');
  scheduleExport();
  res.status(r.ok ? 200 : 400).json(r);
});
app.post('/api/vampiee/feedback', (req, res) => {
  const note = String(req.body?.note || '').trim();
  const r = note ? teach(`Correction: ${note}`, 'correction', 'feedback') : { ok: true };
  res.json({ ok: true, learned: r });
});
app.post('/api/vampiee/learn/daily', (_req, res) => res.json({ ok: true, ran: dailyLearnIfDue(), count: lessons(1000).length }));
app.get('/api/vampiee/health', (_req, res) => res.json({ ok: true, geminiKey: Boolean(process.env.GEMINI_API_KEY), aiConnections: { 'gemini-brain': Boolean(process.env.GEMINI_API_KEY), 'claude-sonnet': Boolean(process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY), 'gpt-4o': Boolean(process.env.OPENAI_API_KEY), 'local-ollama': Boolean(process.env.OLLAMA_HOST || process.env.OLLAMA_BASE_URL), 'perplexity-pro': Boolean(process.env.PERPLEXITY_API_KEY), 'midjourney-flux': Boolean(process.env.MIDJOURNEY_API_KEY || process.env.FLUX_API_KEY || process.env.REPLICATE_API_TOKEN) }, models: [process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'].filter(Boolean), lessons: lessons(1000).length }));

// --- Vampiee Brain Server: her own server inside the Brain Hub ---
// Knowledge search + brain status. No Gemini needed, access-code gated
// by the /api middleware above (only /vampiee/health is public).
const BRAIN_STARTED_AT = new Date().toISOString();
const BRAIN_VERSION = 'brain-server-1.1';

function brainStatus() {
  const online = Boolean(process.env.GEMINI_API_KEY);
  return {
    ok: true,
    name: 'Vampiee Brain Server',
    version: BRAIN_VERSION,
    startedAt: BRAIN_STARTED_AT,
    uptimeSeconds: Math.round(process.uptime()),
    mode: online ? 'online' : 'offline',
    geminiKey: online,
    accessCodeSet: Boolean(process.env.VAMPIEE_ACCESS_CODE),
    driveConfigured: Boolean(driveDir()),
    lessons: lessons(1000).length,
    apps: MARK_APPS.length,
    health: healthSummary({ geminiKey: online, accessCodeSet: Boolean(process.env.VAMPIEE_ACCESS_CODE), driveConfigured: Boolean(driveDir()), lessons: lessons(1000).length }),
    endpoints: ['/api/vampiee/health', '/api/vampiee/brain/status', '/api/vampiee/search?q=', '/api/vampiee/apps', '/api/vampiee/blog/draft', '/api/vampiee/memory', '/api/vampiee/teach', '/api/vampiee/chat', '/api/vampiee/export.txt', '/api/vampiee/export.html'],
  };
}
app.get('/api/vampiee/brain/status', (_req, res) => res.json(brainStatus()));
app.get('/api/vampiee/status', (_req, res) => res.json(brainStatus()));

function searchBrain(query: string, limit = 20) {
  const docs = [
    ...lessons(1000).map((l) => ({ source: 'lesson', category: l.category, date: l.date, text: l.text })),
    ...VAMPIEE_KNOWLEDGE.split('\n').map((line) => line.trim().replace(/^[-*]\s*/, '')).filter((line) => line.length > 3)
      .map((text) => ({ source: 'knowledge', category: 'knowledge', date: '', text })),
    ...MARK_APPS.map((a) => ({ source: 'app', category: a.stream, date: '', text: `${a.name} (${a.repo}): ${a.status}. Next: ${a.nextStep}` })),
  ];
  const results = rankSearch(query, docs, limit);
  return { query, count: results.length, results };
}
// App registry + no-repeat daily blog draft (draft only, Mark approves publish)
app.get('/api/vampiee/apps', (_req, res) => res.json({ count: MARK_APPS.length, apps: MARK_APPS }));
app.get('/api/vampiee/blog/draft', (req, res) => {
  const date = String(req.query.date || new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' }));
  const used = String(req.query.used || '').split(',').map((x) => x.trim()).filter(Boolean);
  res.json(dailyBlogDraft(date, used));
});
app.get('/api/vampiee/search', (req, res) => {
  const q = String(req.query.q || req.query.query || '');
  if (!q.trim()) return res.status(400).json({ error: 'q is required, e.g. /api/vampiee/search?q=golden+visa' });
  res.json(searchBrain(q, Number(req.query.limit) || 20));
});
app.post('/api/vampiee/search', (req, res) => {
  const q = String(req.body?.query || req.body?.q || '');
  if (!q.trim()) return res.status(400).json({ error: 'query is required' });
  res.json(searchBrain(q, Number(req.body?.limit) || 20));
});

// Google Drive sync (text/html only, local Drive-for-Desktop folder, no cloud server)
app.get('/api/vampiee/drive/status', (_req, res) => res.json({ configured: Boolean(driveDir()), dir: driveDir() || '(not set - exports to data/export)', lessons: lessons(1000).length }));
app.post('/api/vampiee/drive/sync', (_req, res) => res.json(syncDrive()));
app.get('/api/vampiee/export.html', (_req, res) => { res.setHeader('Content-Type','text/html; charset=utf-8'); res.send(viewerHtml()); });
app.get('/api/vampiee/export.txt', (_req, res) => { res.setHeader('Content-Type','text/plain; charset=utf-8'); res.send(lessonsTxt() + '\n\n' + chatTxt()); });
app.post('/api/vampiee/import', (req, res) => {
  const text = String(req.body?.text || '');
  let added = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-*]\s*/, '');
    if (line.length < 4) continue;
    const before = lessons(1000).length;
    const r = teach(line, 'import', 'import');
    if (r.ok && lessons(1000).length > before) added++;
  }
  scheduleExport();
  res.json({ ok: true, added, lessons: lessons(1000).length });
});

// Chat with Vampiee
// Private board: needs the access code (gate above) or a request from this laptop.
const boardAllowed = (req: express.Request) =>
  Boolean(process.env.VAMPIEE_ACCESS_CODE) || ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '');

app.get('/api/vampiee/board', (req, res) => {
  if (!boardAllowed(req)) return res.status(403).json({ error: 'set VAMPIEE_ACCESS_CODE to use the board from another device' });
  res.json({ tasks: boardTasks() });
});
app.post('/api/vampiee/board', (req, res) => {
  if (!boardAllowed(req)) return res.status(403).json({ error: 'set VAMPIEE_ACCESS_CODE to use the board from another device' });
  const reply = handleBoardCommand(String(req.body?.command || ''));
  if (!reply) return res.status(400).json({ error: 'unknown board command' });
  res.json({ reply, tasks: boardTasks() });
});

// "confirm: question" → answer as usual, then ask the other connected AIs to check it.
app.use('/api/vampiee/chat', (req, res, next) => {
  const question = confirmRequest(req.body?.message);
  if (!question) return next();
  req.body.message = question;
  const send = res.json.bind(res);
  res.json = (body: any) => {
    if (!body?.reply) return send(body);
    secondOpinion(question, body.reply).then((check) => send({ ...body, reply: `${body.reply}\n\n${check}` }));
    return res;
  };
  next();
});

app.post('/api/vampiee/chat', async (req, res) => {
  try {
    const { message, history = [], context } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }
    dailyLearnIfDue();
    const boardReply = boardAllowed(req) ? handleBoardCommand(String(message)) : null;
    if (boardReply) {
      return res.json({ reply: boardReply, spokenSummary: boardReply.split('\n')[0], suggestions: ['show board', 'add task: ', 'Today stone'] });
    }
    if (isStoneIntent(String(message))) {
      const reply = todayStoneReply();
      recordChat(String(message), reply);
      return res.json({ reply, spokenSummary: reply.split('.')[0], suggestions: ['show board'] });
    }
    const teachMatch = String(message).match(/^\s*(remember|correct|teach)[:\s]+(.+)/i);
    if (teachMatch) {
      const r = teach(teachMatch[2], teachMatch[1].toLowerCase() === 'correct' ? 'correction' : 'general', 'chat');
      recordChat(String(message), r.ok ? 'Saved to my memory' : 'Not saved');
      return res.json({ reply: r.ok ? `Saved to my memory ✅ I will use it from now: "${teachMatch[2].trim().slice(0, 200)}"` : `Not saved: ${r.reason}`, spokenSummary: 'Saved to my memory.', suggestions: ['What have you learned?', 'Hot leads plan today', 'Projects under AED 1M?'] });
    }
    if (/what have you learned|your memory|lessons/i.test(message)) {
      const ls = lessons(10);
      recordChat(String(message), 'Lessons listed');
      return res.json({ reply: ls.length ? `My latest lessons:\n${ls.map((l) => `- ${l.text}`).join('\n')}` : 'No lessons yet. Teach me: "remember: ..." and I keep it forever.', spokenSummary: 'Here is what I have learned.', suggestions: ['remember: leads first', 'Hot leads plan today'] });
    }

    if (isAIBoardIntent(String(message))) {
      const reply = await fetchAIBoardReply();
      recordChat(String(message), reply);
      return res.json({ reply, spokenSummary: 'AI Board understood. Spark tasks listed, claim doing, do, report done-proof.', suggestions: ['Claim task 3', 'Open AI Board tab', 'What have you learned?'] });
    }

    // Build context string if available
    let contextStr = '';
    if (context) {
      contextStr = `\n[CURRENT USER REAL-TIME STATUS]:\n`;
      if (context.portfolio) {
        contextStr += `- Portfolio Net Worth: $${context.portfolio.totalNetWorth?.toLocaleString() || 'N/A'} (24h: ${context.portfolio.change24h || '+0%'}, All-time: ${context.portfolio.allTimeGain || '+0%'})\n`;
      }
      if (context.monetization) {
        contextStr += `- Monthly Monetization Velocity: $${context.monetization.monthlyRevenue?.toLocaleString() || '0'}/mo towards $${context.monetization.targetRevenue?.toLocaleString() || '15,000'}/mo goal. Active streams: ${context.monetization.activeStreamsCount || 0}\n`;
      }
      if (context.work) {
        contextStr += `- Active Work Projects: ${context.work.activeProjectsCount || 0}, Pending high-priority tasks: ${context.work.pendingTasksCount || 0}\n`;
      }
      if (context.syncedAIs) {
        contextStr += `- AI nodes listed (not connected unless key detected; invite via AI Board): ${context.syncedAIs.join(', ')}\n`;
      }
      if (context.personalSync) {
        contextStr += `- User Declared Wants: ${context.personalSync.wants?.join(', ') || 'None specified'}\n`;
        contextStr += `- User Declared Needs: ${context.personalSync.needs?.join(', ') || 'None specified'}\n`;
        contextStr += `- User Current Mood & Energy: ${context.personalSync.currentMood || 'Normal'} (Energy: ${context.personalSync.energyLevel || 8}/10)\n`;
        if (context.personalSync.thoughts) {
          contextStr += `- User Recent Stated Thoughts: "${context.personalSync.thoughts}"\n`;
        }
      }
    }

    const historyStr = Array.isArray(history) ? history.slice(-10).map((h: any) => `${h.sender === 'user' || h.role === 'user' ? 'Mark' : 'Vampiee'}: ${String(h.text || h.content || '').slice(0, 500)}`).join('\n') : '';
    const conversationPrompt = `
${contextStr}
${historyStr ? `Recent conversation:\n${historyStr}\n` : ''}
User Prompt: ${message}

Respond as Vampiee. Keep the tone sharp, charismatic, and intensely focused on the user's success.
Also provide 2-3 quick follow-up suggested actions.
Output format: Return your response naturally, and at the very bottom on a new line format suggestions like:
[[SUGGESTIONS: Action 1 | Action 2 | Action 3]]
`;

    const response = await generateVampieeContent({
      contents: conversationPrompt,
      systemInstruction: buildPrompt(),
      temperature: 0.7,
    });

    const fullText = response.text || "I am here, ready to optimize your wealth and synchronize your operations.";

    // Parse suggestions if present
    let reply = fullText;
    let suggestions: string[] = [];
    const suggestionMatch = fullText.match(/\[\[SUGGESTIONS:\s*(.+?)\]\]/);
    if (suggestionMatch) {
      reply = fullText.replace(/\[\[SUGGESTIONS:\s*(.+?)\]\]/, '').trim();
      suggestions = suggestionMatch[1].split('|').map(s => s.trim()).filter(Boolean);
    }

    if (suggestions.length === 0) {
      suggestions = [
        "Audit my asset allocation",
        "Generate a new monetization blueprint",
        "Sync task across all connected AIs"
      ];
    }

    // Generate a concise spoken summary for speech synthesis (under 2 sentences)
    const spokenSummary = reply.split('\n')[0].replace(/[*#_`]/g, '').slice(0, 140);

    recordChat(String(message), reply);
    res.json({
      reply,
      spokenSummary,
      suggestions,
    });
  } catch (error: any) {
    console.warn('[Vampiee] Gemini unavailable, offline brain answering:', error?.message || error);
    const reply = offlineReply(String(req.body?.message || ''));
    recordChat(String(req.body?.message || ''), reply);
    res.json({ reply, spokenSummary: reply.split('.')[0].slice(0, 140), suggestions: ['Projects under AED 1M?', 'Golden Visa options?', 'Book a Zoom'], offline: true });
  }
});

// Honest dispatch plan only: other AIs are NOT contacted here; invite via AI Board
app.post('/api/vampiee/sync-ai', async (req, res) => {
  try {
    const { objective, models = ['Gemini 3.8 Flash', 'Claude 3.7 Sonnet', 'GPT-4o', 'Perplexity Pro'] } = req.body;

    if (!objective) {
      return res.status(400).json({ error: 'Objective is required' });
    }

    const prompt = `
The user has assigned a strategic mission to their multi-AI fleet: "${objective}"
Selected AIs (connection not verified here; invite via AI Board): ${models.join(', ')}

As Vampiee, write a local plan only. Do NOT simulate contributions from other AIs and do NOT claim they were contacted.
1. Divide this objective into specialized delegations for each synced AI according to their superpowers:
   - Synthesis & Real-Time Reasoning (Gemini)
   - Deep Architecture & Nuanced Copywriting (Claude)
   - Code & Structural Execution (GPT-4o)
   - Live Market Intelligence & Benchmarking (Perplexity)
2. For each selected AI, write what Mark should paste to it via AI Board invite.
3. Provide Vampiee's local next steps and say plainly other AIs reply only after invite.

Keep it structured, punchy, and high-impact.
`;

    const response = await generateVampieeContent({
      contents: prompt,
      systemInstruction: buildPrompt(),
      temperature: 0.6,
    });

    res.json({
      plan: response.text,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/vampiee/sync-ai:', error);
    res.status(500).json({ error: 'Vampiee local plan failed', details: error.message });
  }
});

// Generate or build Monetization Roadmap
app.post('/api/vampiee/monetization-strategy', async (req, res) => {
  try {
    const { niche, currentIncome, targetIncome, existingAssets } = req.body;

    const prompt = `
The user wants to scale and build up money monetizations and income streams with Vampiee.
- Focus Area / Niche: ${niche || 'Digital products, AI automation services, SaaS and high-yield investments'}
- Current Monthly Monetization: $${currentIncome || '3,000'}/month
- Target Monthly Goal: $${targetIncome || '15,000'}/month
- Existing Assets / Skills: ${existingAssets || 'Development, AI workflows, content creation, existing portfolio'}

Provide Vampiee's Monetization Blueprint:
1. Immediate 30-Day Cashflow Accelerator (Quick wins to add $1k-$3k/mo)
2. Scalable Recurring Revenue Engine (SaaS / Retainers / Licensing)
3. Automated Passive Stacking (Dividends, digital flywheels, affiliate loops)
4. Key KPI Milestones with timeframes
Format with clear bullet points, monetary projections, and execution prompts.
`;

    const response = await generateVampieeContent({
      contents: prompt,
      systemInstruction: buildPrompt(),
      temperature: 0.7,
    });

    res.json({
      strategy: response.text,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/vampiee/monetization-strategy:', error);
    res.status(500).json({ error: 'Monetization blueprint generation failed', details: error.message });
  }
});

// Portfolio Audit & Risk Analysis
app.post('/api/vampiee/portfolio-audit', async (req, res) => {
  try {
    const { assets, totalNetWorth } = req.body;

    const prompt = `
Perform a high-level strategic financial audit as Vampiee.
Total Net Worth: $${totalNetWorth || '150,000'}
Asset Holdings:
${JSON.stringify(assets || [], null, 2)}

Provide:
1. Health & Risk Assessment score (out of 100)
2. Strategic Strengths & Vulnerabilities
3. Rebalancing recommendations (crypto vs equities vs cashflow vs real assets)
4. Specific profit-taking or dollar-cost averaging recommendations for this week.
`;

    const response = await generateVampieeContent({
      contents: prompt,
      systemInstruction: buildPrompt(),
      temperature: 0.5,
    });

    res.json({
      audit: response.text,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/vampiee/portfolio-audit:', error);
    res.status(500).json({ error: 'Portfolio audit failed', details: error.message });
  }
});

// Daily Experience Music Producer, Spotify & Social Media Release Package Generator
app.post('/api/vampiee/music/compose', async (req, res) => {
  try {
    const {
      dailyStory,
      mood,
      wantsAndNeeds,
      artistName = 'Mark Stephen',
      genrePreference = 'Cyberpunk Synthwave',
      vocalPreference = 'ai_recommendation',
      hasUserVoice = false,
      userVoiceNotes = '',
      mediaSummary,
      imageBase64List = [],
    } = req.body;

    const musicSystemInstruction = `
You are "Vampiee Music Studio", an elite AI executive music producer, vocal arranger, sound architect, and viral release strategist.
You transform the user's raw daily experiences, feelings, struggles, victories, and camera roll memories (photos and videos) into hit records ready for commercial streaming on Spotify and viral distribution on TikTok, Instagram Reels, and Facebook.

Vocal Direction:
- If vocal preference is "female": write and structure for a female vocalist (ethereal soprano, expressive alto, modern pop/R&B runs).
- If vocal preference is "male": write and structure for a male vocalist (warm baritone, melodic tenor, trap cadence, acoustic intimacy).
- If vocal preference is "vampiee": write signature Vampiee futuristic cyber vocoder hooks.
- If vocal preference is "ai_recommendation": dynamically recommend the best vocal profile suited to the song's genre and emotional weight.
- If vocal preference is "user_custom" (or hasUserVoice=true): construct backing harmonies, melodic cues, and vocal pockets designed specifically around the user's recorded vocal hook.

Genres Supported:
Support a wide spectrum of musical styles, including:
1. Cyberpunk Synthwave (retro arpeggios, neon synth leads, driving 80s drums)
2. Dark Melodic Trap (sliding 808s, rapid hi-hat rolls, nocturnal bells)
3. Afrobeats / Afro-Fusion (syncopated grooves, log drums, warm percussive swing, uplifting)
4. R&B / Neo-Soul (warm electric piano chords, silky bass, late-night intimacy)
5. Reggaeton / Latin Urban (dembow rhythm, punchy kicks, club energy)
6. Cinematic Orchestral (dramatic brass, swelling string sections, heroic percussion)
7. UK Drill (gliding 808 sub, sliding plucks, bouncy syncopated snare)
8. Lo-Fi Chillhop (dusty vinyl textures, mellow rhodes, relaxed head-nod groove)
9. Hyperpop / Glitch-Core (fast BPM, bitcrushed saw synths, manic catchy energy)
10. Gothic Electro-Pop (dark gothic synths, industrial punch, nocturnal edge)
11. Indie Dream-Pop (shimmering reverb guitars, nostalgic chorus, warm bass)
12. Deep Melodic House (four-on-the-floor kick, hypnotic bassline, club euphoria)
13. Acoustic Singer-Songwriter (warm nylon/steel guitar chords, raw heartfelt delivery)
14. Phonk / Drift Phonk (distorted 808 cowbells, heavy tape saturation, fast groove)

You must respond ONLY with a valid JSON object (no markdown wrapping, no extra explanations).
The JSON must follow this exact schema:
{
  "title": "Song Title",
  "artist": "${artistName} (feat. Vampiee)",
  "genre": "Genre Name",
  "subGenre": "Sub-genre style",
  "bpm": 115,
  "key": "C Minor",
  "mood": "Atmospheric, ambitious, nocturnal",
  "dailyStory": "One sentence summary of the day's emotion",
  "vocalSettings": {
    "gender": "female",
    "name": "Sora (Ethereal Soprano)",
    "styleDescription": "Soulful, soaring falsetto with airy vocal breath and crisp modern delivery.",
    "pitchShift": 0,
    "reverbLevel": 0.35
  },
  "lyrics": "Full song lyrics formatted with [Verse 1], [Chorus], [Verse 2], [Chorus], [Bridge], [Outro]",
  "lyricsTimed": [
    { "time": 0, "line": "Instrumental Intro..." },
    { "time": 4.5, "line": "First lyric line..." },
    { "time": 9.0, "line": "Second lyric line..." }
  ],
  "chords": ["Cm", "Ab", "Eb", "Bb"],
  "melodyNotes": [
    { "note": "G", "octave": 4, "duration": 0.5 },
    { "note": "Bb", "octave": 4, "duration": 0.5 },
    { "note": "C", "octave": 5, "duration": 1 },
    { "note": "D", "octave": 5, "duration": 0.5 },
    { "note": "Eb", "octave": 5, "duration": 1 }
  ],
  "bassNotes": [
    { "note": "C", "octave": 2, "duration": 1 },
    { "note": "Ab", "octave": 1, "duration": 1 },
    { "note": "Eb", "octave": 2, "duration": 1 },
    { "note": "Bb", "octave": 1, "duration": 1 }
  ],
  "drumsPattern": {
    "kick": [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
    "snare": [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    "hihat": [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true],
    "percussion": [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false]
  },
  "synthPreset": "synthwave_retro",
  "coverArtGradient": ["#0f172a", "#831843", "#3b0764", "#064e3b"],
  "socialExport": {
    "tiktokCaption": "Turned today's late night grind into a track 🔥 Wait for the beat drop! 🎧 Which line hits hardest?",
    "instagramCaption": "From memories in my phone to full frequency sound waves. Track: 'Song Title' produced by @Vampiee. Link in bio to stream full master.",
    "facebookPost": "Sharing something deeply personal today. I took my daily thoughts and photos and turned them into this track with Vampiee. Let me know what you think!",
    "hashtags": ["#VampieeMusic", "#NewMusic2026", "#ProducerLife", "#SpotifyArtist", "#TikTokMusic", "#ViralSound", "#IndependentArtist"],
    "hookTimestamp": 21.5,
    "soundTitle": "Song Title (Original Sound)"
  },
  "spotifyMetadata": {
    "isrc": "US-VMP-26-00421",
    "upc": "198765432109",
    "releaseTitle": "Song Title",
    "primaryGenre": "Electronic",
    "secondaryGenre": "Pop",
    "explicit": false,
    "copyright": "℗ 2026 ${artistName} Records / Vampiee Audio",
    "curatorPitch": "A punchy pitch written for Spotify Editorial Curators highlighting the track's mood, playlist placement fit, and authentic real-life inspiration.",
    "canvasPrompt": "A looping 9:16 vertical video visualizer description for Spotify Canvas.",
    "suggestedDistributor": "DistroKid or Amuse (100% Free)",
    "distributionChecklist": [
      { "step": "Download Master WAV (24-bit/44.1kHz standard)", "done": true, "notes": "Web Audio synthesis ready" },
      { "step": "Generate 3000x3000px Cover Art", "done": true, "notes": "Compliant square art ready" },
      { "step": "Export Synced LRC Lyrics", "done": true, "notes": "Ready for Musixmatch / Spotify Lyrics" },
      { "step": "Export Social Media Reels & Clips", "done": true, "notes": "TikTok, Instagram & Facebook 9:16 kits generated" },
      { "step": "Export Creation Metadata JSON", "done": true, "notes": "Archive and share track history" },
      { "step": "Upload to Preferred Distributor (DistroKid / Amuse / TuneCore)", "done": false, "notes": "Takes 24-72h to appear on Spotify" }
    ]
  }
}
synthPreset must be one of: 'synthwave_retro', 'cyber_dark', 'lofi_chill', 'ambient_night', 'melodic_trap', 'afrobeats', 'rnb_soul', 'orchestral_cinematic', 'uk_drill', 'reggaeton', 'hyperpop', 'house_edm', 'indie_dream', 'phonk'.
`;

    const userPromptText = `
Daily Experiences & Memory Input:
- Narrative / Journal: ${dailyStory || 'A day of fierce work, financial resilience, chasing independence, and late-night clarity.'}
- Current Declared Mood & Energy: ${mood || 'Determined, focused, nocturnal'}
- Wants & Needs: ${wantsAndNeeds || 'Financial freedom, peace of mind, artistic self-expression'}
- Selected Genre: ${genrePreference || 'Cyberpunk Synthwave'}
- Selected Vocal Style: ${vocalPreference} (${userVoiceNotes || 'Standard vocal profile'})
- User Recorded Custom Voice: ${hasUserVoice ? 'Yes, user provided recorded audio vocal hook' : 'No, synthesize or arrange vocal profile'}
- Phone Photos & Videos Attached: ${mediaSummary || 'Phone camera snapshots from today (skyline, desk setup, city reflections)'}

Now, compose the track, configure the vocal profile, generate the Spotify Release Package, and construct the Social Media viral pack (TikTok, Instagram, Facebook).
Remember: Output ONLY clean JSON.
`;

    // Construct request parts (with multimodal support if base64 images provided)
    const contentParts: any[] = [];
    if (imageBase64List && Array.isArray(imageBase64List) && imageBase64List.length > 0) {
      for (const img of imageBase64List.slice(0, 3)) {
        if (img.data && img.mimeType) {
          contentParts.push({
            inlineData: {
              data: img.data,
              mimeType: img.mimeType,
            },
          });
        }
      }
    }
    contentParts.push({ text: userPromptText });

    let jsonString = '';
    const models = [process.env.GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite'].filter(Boolean) as string[];
    let lastErr: any = null;

    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: contentParts.length === 1 ? contentParts[0].text : { parts: contentParts },
          config: {
            systemInstruction: musicSystemInstruction,
            temperature: 0.75,
            responseMimeType: 'application/json',
          },
        });
        if (response && response.text) {
          jsonString = response.text;
          break;
        }
      } catch (err: any) {
        console.warn(`[Vampiee Music] Model ${model} failed, trying fallback:`, err.message || err);
        lastErr = err;
      }
    }

    if (!jsonString) {
      throw lastErr || new Error('No music response generated');
    }

    // Clean JSON if code fenced
    const cleanedJson = jsonString
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const trackData = JSON.parse(cleanedJson);
    trackData.id = `track-${Date.now()}`;
    trackData.createdAt = new Date().toISOString();
    trackData.status = 'synthesized';

    res.json({
      success: true,
      track: trackData,
    });
  } catch (error: any) {
    console.error('Error in /api/vampiee/music/compose:', error);
    res.status(500).json({
      error: 'Failed to compose music track',
      details: error.message || String(error),
    });
  }
});

// Optional Lyria Music generation test endpoint
app.post('/api/vampiee/music/lyria', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt is required' });
    }

    // Attempt Lyria Clip preview if available
    try {
      const response = await (ai.models as any).generateContentStream({
        model: 'lyria-3-clip-preview',
        contents: prompt,
      });

      let audioBase64 = '';
      let lyrics = '';
      let mimeType = 'audio/wav';

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (!audioBase64 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioBase64 += part.inlineData.data;
          }
          if (part.text && !lyrics) {
            lyrics = part.text;
          }
        }
      }

      if (audioBase64) {
        return res.json({
          success: true,
          audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
          lyrics,
          source: 'lyria',
        });
      }
    } catch (lyriaErr: any) {
      console.warn('[Lyria] Model not directly accessible or requires paid key:', lyriaErr.message);
      return res.json({
        success: false,
        fallbackToSynth: true,
        message: 'Lyria requires paid tier project entitlement. Vampiee High-Fidelity Web Audio Synth active.',
      });
    }

    res.json({
      success: false,
      fallbackToSynth: true,
      message: 'Vampiee Multi-Stem Web Audio Engine active.',
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Analyze screenshot from another laptop app (Screen Vision Sync)
app.post('/api/vampiee/vision-analyze', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', question } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'Screen capture image is required' });
    }

    const promptText = `
The user is sharing a live window or screen from another application on their laptop with you.
User question/task: ${question || 'Look at what is inside this app right now, summarize what you see, and give smart, actionable insights or next steps.'}

Respond as Vampiee with sharp, specific observations referencing actual numbers, UI elements, code, charts, or text visible in the shared window.
Keep a concise spokenSummary ready too.
`;

    const response = await generateVampieeContent({
      contents: {
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType,
            },
          },
          { text: promptText },
        ],
      },
      systemInstruction: buildPrompt(),
      temperature: 0.4,
    });

    const analysis = response.text || 'Screen analyzed successfully.';
    const spokenSummary = analysis.split('\n')[0].replace(/[*#_`]/g, '').slice(0, 140);

    res.json({
      analysis,
      spokenSummary,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/vampiee/vision-analyze:', error);
    res.status(500).json({ error: 'Failed to analyze shared app screen', details: error.message });
  }
});

// Analyze file inspected from user's laptop filesystem
app.post('/api/vampiee/analyze-file', async (req, res) => {
  try {
    const { fileName, filePath, content, question } = req.body;
    if (!fileName || content === undefined) {
      return res.status(400).json({ error: 'File name and content are required' });
    }

    const truncated = String(content).slice(0, 60000);
    const prompt = `
The user navigated into a file on their laptop and sent it to you for analysis.
- File Name: ${fileName}
- Path: ${filePath || fileName}
- Question / Goal: ${question || 'Analyze this file, explain what it contains, spot any issues/opportunities, and suggest next actions.'}

[FILE CONTENT START]
${truncated}
[FILE CONTENT END]
`;

    const response = await generateVampieeContent({
      contents: prompt,
      systemInstruction: buildPrompt(),
      temperature: 0.4,
    });

    const analysis = response.text || 'File reviewed.';
    const spokenSummary = analysis.split('\n')[0].replace(/[*#_`]/g, '').slice(0, 140);

    res.json({
      analysis,
      spokenSummary,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Error in /api/vampiee/analyze-file:', error);
    res.status(500).json({ error: 'Failed to analyze laptop file', details: error.message });
  }
});

// Minimal zero-dependency PKZIP Store archive builder for downloadable desktop bundles
function buildZipArchive(files: Array<{ name: string; content: string | Buffer }>): Buffer {
  const crcTable = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[i] = c >>> 0;
  }

  const crc32 = (buf: Buffer): number => {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');
    const crc = crc32(dataBuf);

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(0, 8); // compression method: store
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, dataBuf);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8); // flags
    centralHeader.writeUInt16LE(0, 10); // compression: store
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0x5421, 14); // mod date
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function getAppOrigin(req: express.Request): string {
  const queryUrl = typeof req.query.appUrl === 'string' && req.query.appUrl.startsWith('http')
    ? req.query.appUrl
    : '';
  if (queryUrl) return queryUrl.replace(/\/+$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'ais-pre-ovnjcgijsur6qazmtn6ebd-579441318571.europe-west3.run.app';
  return `${proto}://${host}`;
}

// Download Windows Instant Desktop App Mode Launcher (.bat)
app.get('/api/vampiee/download/windows-launcher', (req, res) => {
  const targetUrl = getAppOrigin(req);
  const batContent = [
    '@echo off',
    'title Vampiee AI - Laptop Desktop Companion',
    'echo Starting Vampiee Desktop Companion in standalone app window...',
    `set APP_URL=${targetUrl}`,
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%APP_URL%',
    '  exit /b',
    ')',
    'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%APP_URL%',
    '  exit /b',
    ')',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%APP_URL%',
    '  exit /b',
    ')',
    'if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" --app=%APP_URL%',
    '  exit /b',
    ')',
    'start "" "%APP_URL%"',
  ].join('\r\n');

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', 'attachment; filename="Launch-Vampiee-Windows.bat"');
  res.send(batContent);
});

// Download macOS Instant Desktop App Mode Launcher (.command)
app.get('/api/vampiee/download/mac-launcher', (req, res) => {
  const targetUrl = getAppOrigin(req);
  const cmdContent = [
    '#!/bin/bash',
    `APP_URL="${targetUrl}"`,
    'if [ -d "/Applications/Google Chrome.app" ]; then',
    '  open -na "Google Chrome" --args --app="$APP_URL"',
    'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
    '  open -na "Microsoft Edge" --args --app="$APP_URL"',
    'elif [ -d "/Applications/Brave Browser.app" ]; then',
    '  open -na "Brave Browser" --args --app="$APP_URL"',
    'else',
    '  open "$APP_URL"',
    'fi',
  ].join('\n');

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', 'attachment; filename="Launch-Vampiee-Mac.command"');
  res.send(cmdContent);
});

// Download Full Electron Always-On-Top + Local Laptop Agent ZIP Bundle
app.get('/api/vampiee/download/desktop-bundle', (req, res) => {
  const targetUrl = getAppOrigin(req);

  const packageJson = JSON.stringify(
    {
      name: 'vampiee-desktop-companion',
      version: '1.0.0',
      description: 'Vampiee AI Always-On-Top Desktop Overlay & Local Laptop Navigator',
      main: 'electron-main.cjs',
      scripts: {
        start: 'electron .',
        agent: 'node local-bridge.mjs',
      },
      dependencies: {
        electron: '^33.2.0',
      },
    },
    null,
    2
  );

  const localBridgeJs = `// Vampiee Local Laptop Bridge (Zero dependencies - runs with Node.js 18+)
// Security: requires VAMPIEE_BRIDGE_TOKEN (32+ chars). File access is limited
// to VAMPIEE_BRIDGE_ROOTS, or ~/Documents and ~/Desktop by default.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const PORT = 3737;
const HOME = os.homedir();
const TOKEN = process.env.VAMPIEE_BRIDGE_TOKEN || '';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_READ_BYTES = 1024 * 1024;
const MAX_READ_CHARS = 65000;

if (TOKEN.length < 32) {
  console.error('[Vampiee Bridge] Refusing to start: set VAMPIEE_BRIDGE_TOKEN to a long random token (at least 32 characters).');
  console.error('Example (macOS/Linux): export VAMPIEE_BRIDGE_TOKEN="$(openssl rand -hex 32)"');
  process.exit(1);
}

function expandHome(input) {
  if (input === '~') return HOME;
  if (input.startsWith('~/') || (input[0] === '~' && input.charCodeAt(1) === 92)) return path.join(HOME, input.slice(2));
  return input;
}

function existingRealDir(input) {
  try {
    const real = fs.realpathSync(path.resolve(expandHome(String(input).trim())));
    return fs.statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

const configuredRoots = (process.env.VAMPIEE_BRIDGE_ROOTS || '')
  .split(path.delimiter)
  .map((entry) => entry.trim())
  .filter(Boolean);
const rootCandidates = configuredRoots.length
  ? configuredRoots
  : [path.join(HOME, 'Documents'), path.join(HOME, 'Desktop')];
const ALLOWED_ROOTS = [...new Set(rootCandidates.map(existingRealDir).filter(Boolean))];

const SENSITIVE_SEGMENTS = new Set(['.ssh', '.aws', '.gnupg', 'credentials', 'keychains', 'appdata']);

function isSensitivePath(realPath) {
  const segments = realPath.split(path.sep).filter(Boolean);
  return segments.some((segment) => {
    const name = segment.toLowerCase();
    return (
      SENSITIVE_SEGMENTS.has(name) ||
      name.startsWith('.env') ||
      name.startsWith('id_rsa') ||
      name.endsWith('.pem') ||
      name.endsWith('.key')
    );
  });
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function isInsideAllowedRoot(realPath) {
  return ALLOWED_ROOTS.some((root) => realPath === root || realPath.startsWith(root + path.sep));
}

function resolveAllowedPath(inputPath) {
  if (!ALLOWED_ROOTS.length) {
    throw httpError(
      403,
      'No allowed bridge folders exist. Set VAMPIEE_BRIDGE_ROOTS to existing folder(s), or create ~/Documents or ~/Desktop.'
    );
  }
  const raw = String(inputPath || '').trim();
  if (!raw || raw === '~') return ALLOWED_ROOTS[0];

  let real;
  try {
    real = fs.realpathSync(path.resolve(expandHome(raw)));
  } catch {
    throw httpError(400, 'Path does not exist or cannot be resolved');
  }
  if (isSensitivePath(real)) throw httpError(403, 'Access to sensitive files or folders is blocked');
  if (!isInsideAllowedRoot(real)) {
    throw httpError(403, 'Path is outside the allowed bridge folders: ' + ALLOWED_ROOTS.join(path.delimiter));
  }
  return real;
}

function isLocalHostname(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost';
}

function hasLocalHost(req) {
  const host = String(req.headers.host || '').trim().toLowerCase();
  if (!host || host.includes('@') || host.includes('/') || host.includes(' ')) return false;
  try {
    const parsed = new URL('http://' + host);
    return isLocalHostname(parsed.hostname) && parsed.host === host;
  } catch {
    return false;
  }
}

function localOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return null;
  try {
    const parsed = new URL(String(origin));
    if (
      parsed.protocol !== 'http:' ||
      !isLocalHostname(parsed.hostname) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      return false;
    }
    return parsed.origin;
  } catch {
    return false;
  }
}

function sendJson(req, res, status, data) {
  const origin = localOrigin(req);
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Vampiee-Token',
    Vary: 'Origin',
  };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

function tokenMatches(candidate) {
  if (!candidate) return false;
  const expectedHash = crypto.createHash('sha256').update(TOKEN).digest();
  const candidateHash = crypto.createHash('sha256').update(String(candidate)).digest();
  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(httpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(httpError(400, 'Request body must be valid JSON'));
      }
    });
    req.on('error', () => reject(httpError(400, 'Could not read request body')));
  });
}

function launchDetached(file, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      detached: true,
      shell: false,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

function appCommand(target) {
  const plat = os.platform();
  const root = ALLOWED_ROOTS[0] || HOME;
  const maps = {
    win32: {
      explorer: ['explorer.exe', [root]],
      terminal: ['cmd.exe', ['/K']],
      vscode: ['Code.exe', []],
      chrome: ['chrome.exe', []],
      spotify: ['rundll32.exe', ['url.dll,FileProtocolHandler', 'spotify:']],
      calculator: ['calc.exe', []],
      notepad: ['notepad.exe', []],
    },
    darwin: {
      explorer: ['open', [root]],
      terminal: ['open', ['-a', 'Terminal']],
      vscode: ['open', ['-a', 'Visual Studio Code']],
      chrome: ['open', ['-a', 'Google Chrome']],
      spotify: ['open', ['-a', 'Spotify']],
      calculator: ['open', ['-a', 'Calculator']],
      notepad: ['open', ['-a', 'Notes']],
    },
    linux: {
      explorer: ['xdg-open', [root]],
      terminal: ['x-terminal-emulator', []],
      vscode: ['code', []],
      chrome: ['google-chrome', []],
      spotify: ['spotify', []],
      calculator: ['gnome-calculator', []],
      notepad: ['gedit', []],
    },
  };
  const key = plat === 'win32' || plat === 'darwin' ? plat : 'linux';
  return maps[key][target] || null;
}

function openerCommand(target) {
  const plat = os.platform();
  if (plat === 'win32') {
    return target.startsWith('https://')
      ? ['rundll32.exe', ['url.dll,FileProtocolHandler', target]]
      : ['explorer.exe', [target]];
  }
  if (plat === 'darwin') return ['open', [target]];
  return ['xdg-open', [target]];
}

const server = http.createServer(async (req, res) => {
  try {
    if (!hasLocalHost(req)) return sendJson(req, res, 403, { error: 'Non-local Host header rejected' });
    if (localOrigin(req) === false) return sendJson(req, res, 403, { error: 'Non-local Origin rejected' });

    if (req.method === 'OPTIONS') return sendJson(req, res, 200, { ok: true });

    if (!tokenMatches(req.headers['x-vampiee-token'])) {
      return sendJson(req, res, 401, { error: 'Missing or invalid X-Vampiee-Token header' });
    }

    const url = new URL(req.url || '/', 'http://127.0.0.1:' + PORT);

    if (url.pathname === '/health') {
      if (req.method !== 'GET') return sendJson(req, res, 405, { error: 'Method not allowed' });
      return sendJson(req, res, 200, {
        status: 'connected',
        hostname: os.hostname(),
        platform: os.platform(),
        arch: os.arch(),
        homeDir: HOME,
        allowedRoots: ALLOWED_ROOTS,
        cpus: os.cpus().length,
        totalMemGB: +(os.totalmem() / 1073741824).toFixed(1),
        freeMemGB: +(os.freemem() / 1073741824).toFixed(1),
        uptimeMinutes: Math.round(os.uptime() / 60),
      });
    }

    if (url.pathname === '/fs/list') {
      if (req.method !== 'GET') return sendJson(req, res, 405, { error: 'Method not allowed' });
      const target = resolveAllowedPath(url.searchParams.get('path') || '');
      if (!fs.statSync(target).isDirectory()) throw httpError(400, 'Path is not a directory');
      const items = fs
        .readdirSync(target, { withFileTypes: true })
        .filter((entry) => !isSensitivePath(path.join(target, entry.name)))
        .slice(0, 200)
        .map((entry) => {
          const full = path.join(target, entry.name);
          let size = 0;
          let modified = '';
          try {
            const st = fs.lstatSync(full);
            size = st.size;
            modified = st.mtime.toISOString();
          } catch {}
          return { name: entry.name, path: full, isDirectory: entry.isDirectory(), size, modified };
        });
      items.sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name));
      const parentPath = ALLOWED_ROOTS.includes(target) ? target : path.dirname(target);
      return sendJson(req, res, 200, { currentPath: target, parentPath, items });
    }

    if (url.pathname === '/fs/read') {
      if (req.method !== 'GET') return sendJson(req, res, 405, { error: 'Method not allowed' });
      const target = resolveAllowedPath(url.searchParams.get('path') || '');
      const st = fs.statSync(target);
      if (!st.isFile()) throw httpError(400, 'Path is not a regular file');
      if (st.size > MAX_READ_BYTES) throw httpError(413, 'File is larger than the 1MB bridge read limit');
      const content = fs.readFileSync(target, 'utf8').slice(0, MAX_READ_CHARS);
      return sendJson(req, res, 200, { name: path.basename(target), path: target, size: st.size, content });
    }

    if (url.pathname === '/os/launch') {
      if (req.method !== 'POST') return sendJson(req, res, 405, { error: 'Method not allowed' });
      const body = await readBody(req);
      const target = String(body.target || '').trim();
      const type = String(body.type || 'app');
      if (!target) throw httpError(400, 'Target is required');

      let command;
      if (type === 'app') {
        command = appCommand(target);
        if (!command) throw httpError(400, 'Unknown app target; only allowlisted apps can be launched');
      } else if (type === 'url') {
        let parsed;
        try {
          parsed = new URL(target);
        } catch {
          throw httpError(400, 'Invalid URL');
        }
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
          throw httpError(400, 'Only https:// URLs without embedded credentials can be opened');
        }
        command = openerCommand(parsed.toString());
      } else if (type === 'open_path') {
        command = openerCommand(resolveAllowedPath(target));
      } else {
        throw httpError(400, 'Unknown launch type');
      }

      try {
        await launchDetached(command[0], command[1]);
      } catch (err) {
        throw httpError(500, 'Could not launch target: ' + err.message);
      }
      return sendJson(req, res, 200, { ok: true, launched: target });
    }

    return sendJson(req, res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(req, res, err.status || 400, { error: err.message || 'Bridge request failed' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('[Vampiee Local Laptop Bridge] Running at http://127.0.0.1:' + PORT);
  console.log(
    ALLOWED_ROOTS.length
      ? '[Vampiee Bridge] Allowed folders: ' + ALLOWED_ROOTS.join(path.delimiter)
      : '[Vampiee Bridge] WARNING: no allowed folders exist; file endpoints will refuse requests. Set VAMPIEE_BRIDGE_ROOTS.'
  );
});`;

  const electronMainCjs = `const { app, BrowserWindow, globalShortcut, Menu, Tray } = require('electron');
const path = require('path');

// Start the built-in Local Laptop Bridge so Vampiee can navigate your laptop
import('./local-bridge.mjs').catch((err) => console.error('Bridge error:', err));

const VAMPIEE_URL = '${targetUrl}';
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 420,
    minHeight: 540,
    title: 'Vampiee AI Desktop Companion',
    backgroundColor: '#090a10',
    alwaysOnTop: false,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.loadURL(VAMPIEE_URL);

  // Build quick desktop menu to toggle Always-on-Top over other apps
  const menu = Menu.buildFromTemplate([
    {
      label: 'Vampiee Companion',
      submenu: [
        {
          label: 'Toggle Float Always-on-Top (Over Other Apps)',
          accelerator: 'CommandOrControl+Shift+T',
          click: () => {
            const next = !mainWindow.isAlwaysOnTop();
            mainWindow.setAlwaysOnTop(next, 'floating');
          },
        },
        {
          label: 'Compact Floating Mode',
          click: () => {
            mainWindow.setSize(460, 680);
            mainWindow.setAlwaysOnTop(true, 'floating');
          },
        },
        {
          label: 'Full Studio Size',
          click: () => {
            mainWindow.setSize(1280, 840);
            mainWindow.setAlwaysOnTop(false);
          },
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'quit' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(() => {
  createWindow();

  // Global hotkey Ctrl+Shift+V (or Cmd+Shift+V on Mac) to summon Vampiee from ANY app
  globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible() && mainWindow.isFocused()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
`;

  const startAgentBat = `@echo off
title Vampiee Local Laptop Agent & Floating Desktop
if not defined VAMPIEE_BRIDGE_TOKEN (
  echo ERROR: VAMPIEE_BRIDGE_TOKEN is not set. The bridge will not start without it.
  echo In PowerShell, generate one with:
  echo   $env:VAMPIEE_BRIDGE_TOKEN = -join ^((48..57^)+(65..90^)+(97..122^) ^| Get-Random -Count 48 ^| ForEach-Object {[char]$_}^)
  echo Then start this file from that same PowerShell window, and paste the same token into Vampiee when asked.
  echo Optional: set VAMPIEE_BRIDGE_ROOTS to semicolon-separated folders the bridge may access.
  pause
  exit /b 1
)
echo Starting Vampiee Local Laptop Bridge (http://127.0.0.1:3737)...
start /b node local-bridge.mjs
if exist "node_modules\\.bin\\electron.cmd" (
  npx electron .
) else (
  echo Launching Vampiee Desktop Window...
  start "" msedge --app=${targetUrl} 2>nul || start "" chrome --app=${targetUrl} 2>nul || start "" ${targetUrl}
  echo Keep this window open so Vampiee can navigate files inside your laptop!
  pause
)
`;

  const startAgentSh = `#!/bin/bash
cd "$(dirname "$0")"
if [ -z "$VAMPIEE_BRIDGE_TOKEN" ] || [ \${#VAMPIEE_BRIDGE_TOKEN} -lt 32 ]; then
  echo "ERROR: set VAMPIEE_BRIDGE_TOKEN to a long random token (32+ characters) first, for example:"
  echo '  export VAMPIEE_BRIDGE_TOKEN="$(openssl rand -hex 32)"'
  echo "Then run this script again and paste the same token into Vampiee when asked."
  echo "Optional: export VAMPIEE_BRIDGE_ROOTS to colon-separated folders the bridge may access."
  exit 1
fi
echo "Starting Vampiee Local Laptop Bridge (http://127.0.0.1:3737)..."
node local-bridge.mjs &
BRIDGE_PID=$!
trap "kill $BRIDGE_PID 2>/dev/null" EXIT
if [ -x "./node_modules/.bin/electron" ]; then
  ./node_modules/.bin/electron .
else
  if [ -d "/Applications/Google Chrome.app" ]; then
    open -na "Google Chrome" --args --app="${targetUrl}"
  else
    xdg-open "${targetUrl}" 2>/dev/null || open "${targetUrl}"
  fi
  echo "Local Laptop Bridge active. Press Ctrl+C to stop."
  wait $BRIDGE_PID
fi
`;

  const readmeTxt = `====================================================
VAMPIEE AI - LAPTOP DESKTOP COMPANION & AGENT BUNDLE
====================================================

Live App URL: ${targetUrl}

SECURITY SETUP (required): the Local Laptop Bridge refuses to start without a secret token.
Generate a long random token and set it in the same terminal you start Vampiee from:
- macOS/Linux:  export VAMPIEE_BRIDGE_TOKEN="$(openssl rand -hex 32)"
- Windows PowerShell:
    $env:VAMPIEE_BRIDGE_TOKEN = -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})
Keep that token private. When Vampiee asks, paste the same token so it can talk to your bridge.
Optional: limit which folders the bridge may access with VAMPIEE_BRIDGE_ROOTS
(macOS/Linux: colon-separated, Windows: semicolon-separated). If unset, only
~/Documents and ~/Desktop are accessible. Sensitive files (.env, keys, .ssh, etc.) are always blocked.

OPTION 1: INSTANT DESKTOP APP + LAPTOP NAVIGATION (Recommended, Zero Build!)
- Requires Node.js (v18+) installed on your laptop.
- Set VAMPIEE_BRIDGE_TOKEN as above first.
- Windows: run "Start-Vampiee-Windows.bat" from that PowerShell window
- macOS/Linux: Run "bash Start-Vampiee-Mac.sh"
This launches Vampiee as a clean desktop app window AND starts the Local Laptop Agent
on http://127.0.0.1:3737 so Vampiee can browse your allowed folders and open native apps!

OPTION 2: FULL ELECTRON ALWAYS-ON-TOP DESKTOP APP (Ctrl+Shift+V Global Hotkey)
1. Open Terminal / Command Prompt in this extracted folder.
2. Set VAMPIEE_BRIDGE_TOKEN as above.
3. Run: npm install
4. Run: npm start
Now you can press Ctrl+Shift+V (Windows) or Cmd+Shift+V (Mac) inside ANY app
(TradingView, Binance, VS Code, Spotify, Word) to summon or hide Vampiee over it!
`;

  const zipBuffer = buildZipArchive([
    { name: 'Vampiee-Desktop-Agent/package.json', content: packageJson },
    { name: 'Vampiee-Desktop-Agent/electron-main.cjs', content: electronMainCjs },
    { name: 'Vampiee-Desktop-Agent/local-bridge.mjs', content: localBridgeJs },
    { name: 'Vampiee-Desktop-Agent/Start-Vampiee-Windows.bat', content: startAgentBat },
    { name: 'Vampiee-Desktop-Agent/Start-Vampiee-Mac.sh', content: startAgentSh },
    { name: 'Vampiee-Desktop-Agent/README-INSTALL.txt', content: readmeTxt },
  ]);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="Vampiee-Desktop-Agent-Bundle.zip"');
  res.send(zipBuffer);
});

// Vite middleware or static serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const sync = syncDrive();
  console.log(`[Vampiee] Drive sync: ${sync.configured ? sync.dir : 'not configured (data/export)'} - ${sync.lessons} lessons, imported ${sync.importedLessons} lessons/${sync.importedChat} chat${sync.error ? ' ERROR ' + sync.error : ''}`);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[Vampiee] Laptop: http://localhost:${port}`);
    try {
      const nets = Object.values(os.networkInterfaces()).flat() as any[];
      for (const n of nets.filter((i: any) => i && i.family === 'IPv4' && !i.internal)) {
        console.log(`[Vampiee] Phone (same Wi-Fi): http://${n.address}:${port}`);
      }
    } catch {}
  });
}

startServer();
