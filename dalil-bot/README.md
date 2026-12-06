# Dalil Tajwid Bot

Separate Node.js application inside the existing GitHub repository, deployed as a NEW Vercel project with Root Directory = dalil-bot. This directory does not modify Tahsin code.

The answers are selected from reviewed rows in the existing Supabase project's dedicated public.dalil_tajwid_entries table. The table is protected with read-only RLS policies for anonymous users.

Production environment:
- SUPABASE_URL = existing project URL.
- SUPABASE_PUBLISHABLE_KEY = sb_publishable key (send via apikey header only).
- TELEGRAM_BOT_TOKEN = a NEW token obtained by the owner from BotFather.
- TELEGRAM_WEBHOOK_SECRET = a random secret, also configured when calling Telegram setWebhook.

Telegram webhook address: https://YOUR-NEW-PROJECT.vercel.app/api/telegram
Webhook must be set by the owner after saving the token and secret. Do not share tokens in GitHub or public chat.

Telegram commands: /start, /bantuan, /kategori, /sumber; examples include dalil ikhfa, makhraj ض, sifat hams.
Web search at / and /api/search?q=ikhfa. Health check at /api/health.
Tests: npm test.

## EZTajwid book answers (text only)

Ordinary Telegram questions search the reviewed JSONL book corpus first. Explicit matan requests retain the existing Supabase search. Existing `/start`, `/bantuan`, `/kategori`, `/sumber`, and explicit `/dalil`, `/makhraj`, `/tajwid`, `/sifat` routes continue to work. The corpus contains 97 checked-page facts across 20 chapters, but **does not cover every page or every item in any chapter**. See `data/LIPUTAN-KITAB.md` and the JSONL coverage row for exact inspected pages, gaps, and the resume point. Arabic is shown only where verified in the record; no absent source is inferred. Search accepts Malay, alternate or Indonesian wording, Arabic letters, and situational queries, while replying in Malaysian Malay.

The public repository and deployment contain visual IDs and page mappings but no screenshot assets. All book diagrams remain pending both user review and permission to display publicly. Telegram only sends text from this release. See `ROLLBACK-EZTAJWID.md` for the saved production recovery point.

If the separate Supabase matan table is temporarily unavailable, the bot uses `data/matan-fallback.json`, an exact export of the 51 reviewed rows in `supabase/seed.sql`. These matan entries retain their own titles, authors, verses and source links, and are labelled as a stored copy in Telegram. They are not attributed to Ahmad Annuri.

Text is a scholarly tajwid matan, NOT prophetic hadith. Source editions can have textual variants; this is an initial transcribed corpus that should undergo scholarly proofreading before being advertised as fully exhaustive or critically authenticated.
