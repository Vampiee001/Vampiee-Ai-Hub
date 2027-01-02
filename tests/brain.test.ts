import { test } from 'node:test';
import assert from 'node:assert';
import { MARK_APPS, rankSearch, isNearDuplicate, dailyBlogDraft, healthSummary, isAIBoardIntent, aiBoardReply, parseAIBoardOpenTasks } from '../vampiee-brain';

test('registry covers all key apps incl Notes/Memory/EstatePulse', () => {
  const ids = MARK_APPS.map((a) => a.id);
  for (const id of ['estatepulse', 'memory-to-melody', 'vampiee-ai-hub', 'vampiee-notes', 'trade-signal']) assert.ok(ids.includes(id), id);
  assert.ok(MARK_APPS.every((a) => a.nextStep && a.status));
});
test('search ranks phrase + lesson first, dedupes', () => {
  const docs = [
    { source: 'knowledge', category: 'k', date: '', text: 'Golden Visa needs AED 2M property' },
    { source: 'lesson', category: 'core', date: '', text: 'Golden Visa: never guarantee approval' },
    { source: 'knowledge', category: 'k', date: '', text: 'Golden Visa needs AED 2M property' },
    { source: 'knowledge', category: 'k', date: '', text: 'Unrelated parking note' },
  ];
  const r = rankSearch('golden visa', docs);
  assert.equal(r.length, 2); assert.equal(r[0].source, 'lesson');
});
test('near-duplicate lessons detected', () => {
  assert.ok(isNearDuplicate('Leads first qualify budget timeline WhatsApp hot same day',
    ['Leads first: qualify budget/timeline/WhatsApp, hot leads same day.']));
  assert.ok(!isNearDuplicate('Book a Zoom viewing tomorrow', ['Leads first qualify budget']));
});
test('blog draft rotates and skips used app+hook', () => {
  const a = dailyBlogDraft('2026-12-27'); const b = dailyBlogDraft('2026-12-28');
  assert.ok(a.draft.includes(a.appName)); assert.notEqual(a.app + a.hook, b.app + b.hook);
  const skipped = dailyBlogDraft('2026-12-27', [`${a.app}|${a.hook}`]);
  assert.notEqual(skipped.app + skipped.hook, a.app + a.hook);
  assert.match(a.publishRule, /Mark approves/);
});
test('health summary never leaks values', () => {
  const h = healthSummary({ geminiKey: false, accessCodeSet: false, driveConfigured: false, lessons: 5 });
  assert.ok(h.checks.find((c) => c.name === 'offline-brain')!.ok);
  assert.ok(!JSON.stringify(h).match(/AIza|sk-/));
});

test('AI Board intent incl Mark typo screenshot', () => {
  assert.ok(isAIBoardIntent('Read Ai Board do sprks task'));
  assert.ok(isAIBoardIntent('spark task'));
  assert.ok(!isAIBoardIntent('golden visa options'));
  const r = aiBoardReply();
  assert.match(r, /laptop hands/); assert.match(r, /git pull/); assert.match(r, /AI Board tab/); assert.match(r, /done-proof/i);
  assert.equal(parseAIBoardOpenTasks('| 1 | Do thing | Mark | open |').length, 1);
});

import { inviteText, boardEntryText, vampieeDispatchPlan, connectionFor } from '../src/utils/aiDispatch';
test('AI dispatch honest: invite + board entry, no fake synced claim', () => {
  const inv = inviteText('Claude', 'Fix KORE page');
  assert.match(inv, /AI Board/); assert.match(inv, /claim/); assert.match(inv, /done-proof/i);
  const entry = boardEntryText('Fix KORE page', ['Claude', 'Gemini'], ['Gemini'], '2026-12-29 18:10');
  assert.match(entry, /Not connected — invite via AI Board: Claude/);
  assert.ok(!/NODES SYNCED|fleet synchronized/i.test(entry));
  assert.match(vampieeDispatchPlan('x', ['Claude'], []), /none detected/);
  assert.equal(connectionFor('claude-sonnet', null), false);
  assert.equal(connectionFor('gemini-brain', { 'gemini-brain': true }), true);
});

import { isStoneIntent, todayStoneReply, isPriceIntent, PRICE_ENQUIRY_REPLY } from '../vampiee-brain';
test('today stone follows the Dubai weekday', () => {
  assert.ok(isStoneIntent("What is today's stone?"));
  assert.ok(!isStoneIntent('limestone price today'));
  // 21:00 UTC Friday is already Saturday in Dubai
  assert.match(todayStoneReply(new Date('2027-01-01T21:00:00Z')), /^Saturday.*Lavender Amethyst/);
});
test('price enquiry asks qualifying questions and quotes nothing', () => {
  assert.ok(isPriceIntent('What is the price of Chavelle and is it available?'));
  assert.match(PRICE_ENQUIRY_REPLY, /budget.*plan to buy.*viewing/);
  assert.doesNotMatch(PRICE_ENQUIRY_REPLY, /AED/);
});

import fs from 'fs';
import os from 'os';
import path from 'path';
import { handleBoardCommand } from '../vampiee-board';
import { confirmRequest, redact, reviewers, secondOpinion } from '../vampiee-verify';
test('private board: add, claim once, done needs proof', () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'board-'));
  assert.match(handleBoardCommand('add task: call hot leads')!, /task 1/);
  assert.match(handleBoardCommand('claim 1')!, /doing/);
  assert.match(handleBoardCommand('claim task 1')!, /already claimed/);
  assert.match(handleBoardCommand('done 1')!, /proof/);
  assert.match(handleBoardCommand('show board')!, /call hot leads/);
  assert.match(handleBoardCommand('done 1: called')!, /done/);
  assert.match(handleBoardCommand('add task: password is x')!, /Not saved/);
  assert.equal(handleBoardCommand('golden visa'), null);
});
test('second opinion: honest when unconnected, redacts, reports failures', async () => {
  assert.equal(confirmRequest('confirm: is it 2M?'), 'is it 2M?');
  assert.equal(confirmRequest('confirm the viewing'), null);
  assert.doesNotMatch(redact('a@b.com +971 58 553 8382'), /553|a@b/);
  assert.equal(reviewers({ OPENAI_API_KEY: 'k' }).length, 0);
  assert.match(await secondOpinion('q', 'a', []), /Not confirmed/);
  const list = reviewers({ OPENAI_API_KEY: 'k', OPENAI_MODEL: 'm' });
  const ok = (async () => new Response(JSON.stringify({ choices: [{ message: { content: 'AGREE. Fine.' } }] }))) as typeof fetch;
  assert.match(await secondOpinion('q', 'a', list, ok), /ChatGPT: AGREE/);
  const bad = (async () => new Response('', { status: 401 })) as typeof fetch;
  assert.match(await secondOpinion('q', 'a', list, bad), /could not check/);
});
