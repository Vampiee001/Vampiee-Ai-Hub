# Teach Vampiee — how she becomes a good AI

Vampiee improves three ways, all the time:

1. **Mark teaches her in chat** (instant, permanent):
   - `remember: hot leads call same day` → saved as a lesson, used in every future answer.
   - `correct: never quote rent without cheques` → saved as a correction.
   - Ask `what have you learned?` to see her latest lessons.
   - Never teach keys/passwords/client private data — she refuses secrets.
2. **Daily learning loop**: once a day (Dubai date) she reviews recent lessons
   and distils them into a daily-review lesson (`POST /api/vampiee/learn/daily`
   also triggers it). Lessons live in `DATA_DIR/vampiee-memory.json`
   (gitignored — back this file up; on a host, use a persistent disk).
3. **Spark updates her knowledge** (`vampiee-knowledge.ts`) whenever business
   facts change: projects, prices guidance, rules, apps. Push = she knows it.

## Fix / run
- Chat model chain: `GEMINI_MODEL` env → `gemini-3.8-flash` →
  `gemini-flash-latest` → `gemini-3.5-flash-lite`. If the key is missing or
  all models fail, her offline brain still answers core questions
  (Golden Visa, mortgage, Kerala, mining, booking, leads, apps).
- Set `GEMINI_API_KEY` in the host env / local `.env` (never in chat/code).
- Health check: `GET /api/vampiee/health` (key present?, models, lesson count).
- Memory API: `GET /api/vampiee/memory`, `POST /api/vampiee/teach {lesson, category}`,
  `POST /api/vampiee/feedback {note}`.
- Run: `npm run dev` (or `npm start`), `PORT` env optional.

## Install as app — phone + laptop (PWA)
Vampiee is an installable PWA (manifest + icons + service worker already in
the build). She needs one live HTTPS URL first:
1. Deploy once on Render via `render.yaml` (Blueprint): set `GEMINI_API_KEY`
   and your own `VAMPIEE_ACCESS_CODE` in Render env (never in chat/code).
   The 1 GB disk at `/var/data` keeps her lessons forever.
2. **Android phone:** open the URL in Chrome → tap **Install App** (or ⋮ →
   Install / Add to Home screen) → icon on home screen, opens full-screen.
3. **Laptop:** open the URL in Chrome/Edge → **Install App** / address-bar
   install icon → shortcut on Desktop/Start/Dock, own window.
4. First open on each device: enter the access code once (saved on device).
   Phone + laptop share the same server memory — teach on one, she knows
   it on both.
5. Spark teaches her daily: a scheduled job reviews Mark's business changes
   and updates `vampiee-knowledge.ts` + pushes; Render auto-deploys, and
   installed apps auto-update (service worker autoUpdate).
