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
