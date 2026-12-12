# MIDNIGHT TECH

## Setup (Node 22.9+)
1. Create a key at https://aistudio.google.com/apikey
2. `cp .env.example .env` and paste the key after `GEMINI_API_KEY=`
3. `npm install`
4. `npm run dev`, then open http://localhost:5173

## Structure
- `server/index.js`: API, Gemini integration, validation, rate limit
- `src/App.tsx`: chat management, reactor, settings, tools
- `src/voice.ts`: speech recognition and text-to-speech
- `src/styles.css`: theme and reactor animations

## Deploy
On a Node host (Render, Railway, etc.): build `npm install && npm run build`, start `npm start`, set `GEMINI_API_KEY` as an environment variable. Use HTTPS (needed for the mic).
There is **no login**: anyone with the URL can spend your quota. Add authentication before sharing it. Behind a proxy, set Express `trust proxy` so rate limiting sees real IPs.

## Troubleshooting
- "Not connected": check the key, and that `GEMINI_MODEL` is available to your account; restart after editing `.env`.
- "Server unreachable": make sure port 3001 is free.
- No mic: use Chrome, Edge or Safari, allow microphone access.
- Errors mid-reply: see the server terminal.

## Test checklist
Status shows Connected; reply streams; follow-up remembers context; stop and regenerate; rename and delete; reload keeps history; image question; mic and spoken reply; narrow phone screen.

## Limits
History lives in this browser only (no database; images are not kept after reload). Attachments: images and small text files, no PDF. No web access or device control.
