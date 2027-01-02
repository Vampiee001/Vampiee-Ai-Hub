/**
 * Second opinion: ask other AIs to check Vampiee's answer. An AI is used only
 * when Mark has put its key AND model in .env (these are paid APIs).
 */
type Env = Record<string, string | undefined>;
export interface Reviewer { name: string; url: string; headers: Record<string, string>; body: (prompt: string) => unknown; read: (json: any) => string }

const openAIStyle = (name: string, url: string, key: string, model: string): Reviewer => ({
  name, url, headers: { authorization: `Bearer ${key}` },
  body: (p) => ({ model, messages: [{ role: 'user', content: p }] }),
  read: (j) => j?.choices?.[0]?.message?.content || '',
});

export function reviewers(env: Env = process.env): Reviewer[] {
  const out: Reviewer[] = [];
  if (env.OPENAI_API_KEY && env.OPENAI_MODEL) out.push(openAIStyle('ChatGPT', 'https://api.openai.com/v1/chat/completions', env.OPENAI_API_KEY, env.OPENAI_MODEL));
  if (env.PERPLEXITY_API_KEY && env.PERPLEXITY_MODEL) out.push(openAIStyle('Perplexity', 'https://api.perplexity.ai/chat/completions', env.PERPLEXITY_API_KEY, env.PERPLEXITY_MODEL));
  if (env.ANTHROPIC_API_KEY && env.ANTHROPIC_MODEL) {
    const model = env.ANTHROPIC_MODEL;
    out.push({
      name: 'Claude', url: 'https://api.anthropic.com/v1/messages',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: (p) => ({ model, max_tokens: 500, messages: [{ role: 'user', content: p }] }),
      read: (j) => (j?.content || []).map((c: any) => c.text || '').join(''),
    });
  }
  return out;
}

/** "confirm: question" or "double check: question" */
export const confirmRequest = (message: string): string | null =>
  String(message || '').match(/^\s*(?:confirm|double[- ]?check|verify)\s*[:\-]\s*([\s\S]+)$/i)?.[1].trim() || null;

/** Client phone numbers and emails never leave the machine. */
export const redact = (s: string) => String(s)
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
  .replace(/\+?\d[\d\s-]{7,}\d/g, '[number]');

export async function secondOpinion(question: string, answer: string, list = reviewers(), fetchFn: typeof fetch = fetch): Promise<string> {
  if (!list.length) return 'Not confirmed: no other AI is connected. Add a key and model in .env.';
  const prompt = `Check this answer for factual errors. Reply starting with AGREE, DISAGREE or UNSURE, then one sentence.\nQuestion: ${redact(question)}\nAnswer: ${redact(answer)}`;
  const lines = await Promise.all(list.map(async (r) => {
    try {
      const res = await fetchFn(r.url, { method: 'POST', headers: { 'content-type': 'application/json', ...r.headers }, body: JSON.stringify(r.body(prompt)), signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = r.read(await res.json()).trim();
      return `- ${r.name}: ${text ? text.slice(0, 300) : 'no reply'}`;
    } catch (e: any) { return `- ${r.name}: could not check (${e?.message || 'error'})`; }
  }));
  return `Second opinion:\n${lines.join('\n')}`;
}
