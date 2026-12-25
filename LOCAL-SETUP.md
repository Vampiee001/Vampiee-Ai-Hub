# Vampiee LOCAL — phone + laptop, no Render

Your laptop is the server. Phone joins on the same Wi-Fi.
Lessons + chat save as **text/HTML only** in your Google Drive
(**vampiee001@gmail.com**). No cloud server, no monthly cost.

## 1. One-time setup (laptop)

1. Install **Node.js 20+** — https://nodejs.org (LTS).
2. Install **Google Drive for Desktop** — https://www.google.com/drive/download/
   Sign in with **vampiee001@gmail.com**. It creates a Drive folder
   (Windows usually `G:\My Drive\`).
3. Download this project (GitHub → Code → Download ZIP, or `git clone`),
   unzip anywhere, e.g. `Documents\Vampiee-Ai-Hub`.

## 2. Start (one click)

- **Windows:** double-click **`Start-Vampiee.bat`**
  (first run installs packages + builds, few minutes; after that seconds).
  If Windows Firewall asks, tick **Private networks** → Allow.
- **Mac/Linux:** `./start-vampiee.sh`

The black window shows:
```
💻 Laptop:  http://localhost:3000
📱 Phone:   http://192.168.x.x:3000   (same Wi-Fi)
[QR code]
```
Keep that window open — closing it stops Vampiee. Laptop must stay awake.

First run creates **`.env`** next to the launcher. Open it in Notepad and fill:

```
GEMINI_API_KEY=your-key-here
VAMPIEE_ACCESS_CODE=invent-a-private-code
VAMPIEE_DRIVE_DIR=G:\My Drive\Vampiee
```

- Gemini key = full chat. Blank = offline brain (basic answers only).
  Key stays in `.env` on your laptop — **never send it in chat**.
- Access code: you type it once on phone + laptop. Anyone on your Wi-Fi
  without it is blocked.
- Drive dir: any folder inside your Google Drive. Restart Vampiee after editing `.env`.

## 3. Phone (Android)

1. Phone on the **same Wi-Fi** as laptop.
2. Scan the **QR code** in the laptop window (or type the `192.168…` address in Chrome).
3. Enter your access code once.
4. Chrome **⋮ menu → Add to Home screen** → Vampiee icon like an app.

Honest note: over home Wi-Fi (`http://192.168…`) Android gives a home-screen
shortcut that opens Vampiee full-screen, but Chrome's true "Install app"
needs HTTPS or localhost. On the **laptop** (`localhost`) true install works:
Chrome/Edge → **Install App** button / address-bar install icon.
Want true install on phone too? Optional: install `mkcert`, make a local
HTTPS certificate, install its CA on the phone — ask Spark, it's fiddly.
The shortcut works fine day to day.

Outside home Wi-Fi the phone can't reach the laptop (that's what Render
would have done — you chose local + Drive instead). Lessons/chat are still
in Drive to read anywhere via `vampiee.html`.

## 4. Google Drive sync (text/HTML only)

With `VAMPIEE_DRIVE_DIR` set, Vampiee keeps these in that Drive folder:

| File | What |
|---|---|
| `vampiee-lessons.txt` | Everything you taught her. **Edit/add lines** (one lesson per line), save — she imports on next start/sync. |
| `vampiee-chat.txt` | Chat history (import + export, merged, no duplicates). |
| `vampiee.html` | Pretty viewer — open in any browser, phone included. |

- Sync runs on start, after every chat/teach (few seconds), and on demand:
  `POST /api/vampiee/drive/sync` (or ask her — status at `/api/vampiee/drive/status`).
- Downloads anytime: `/api/vampiee/export.html` · `/api/vampiee/export.txt`
- Import lessons by pasting text: `POST /api/vampiee/import` `{"text":"line1\nline2"}`
- Secrets are refused as lessons (keys/passwords never saved).
- No Drive dir set? Exports land in `data/export/` — upload manually.

Teach her in chat: **`remember: hot leads call same day`** ·
**`correct: …`** · ask **`what have you learned?`**

## 5. Troubleshooting

- **Phone can't open it:** same Wi-Fi? Laptop window still open? Firewall
  allowed Private? Try the exact `192.168…` address shown (it can change
  when router restarts — QR always shows the current one).
- **Port busy:** set `PORT=3100` in `.env`, restart.
- **Gemini not answering:** key in `.env`? Restart after editing. Offline
  brain answers basics meanwhile.
- **After `git pull` update:** launcher rebuilds automatically if files changed
  (or `Start-Vampiee.bat --build`).
- **Laptop sleep = Vampiee sleeps.** Set plugged-in sleep to Never while using.

## 6. Vampiee Brain Server (her own server, no domain/hosting cost)

Mark's own server inside the Brain Hub — runs on your laptop, phone on
same Wi-Fi. No domain to buy, no monthly hosting.

**Start (one tap):**
1. Windows: double-click `Start-Vampiee.bat` · Mac/Linux: `./start-vampiee.sh`
2. Laptop opens `http://localhost:3000`
3. Phone: scan the QR / open the `192.168…` address shown, same Wi-Fi,
   Add to Home Screen.

**Brain endpoints** (access code header `x-vampiee-access` if you set
`VAMPIEE_ACCESS_CODE` in `.env`; health is public):
- `GET /api/vampiee/health` — alive? Gemini key? lesson count
- `GET /api/vampiee/brain/status` — version, uptime, online/offline,
  Drive configured, lessons, endpoint list
- `GET /api/vampiee/search?q=golden+visa` — search her lessons +
  knowledge by keyword, no Gemini needed
- `POST /api/vampiee/teach` `{"lesson":"…"}` · `GET /api/vampiee/memory`
- `POST /api/vampiee/chat` `{"message":"…"}` — Gemini if key set,
  offline brain otherwise
- `GET /api/vampiee/export.txt` · `/api/vampiee/export.html` — Drive copies

Teach her in chat: `remember: …` · `correct: …` · `what have you learned?`
