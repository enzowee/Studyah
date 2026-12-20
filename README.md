# StudYah

StudYah creates study decks locally using PDF.js and English-language rules. Guests need no account or key. AI questions require signing in with Google or a password account.

## Project layout

Run commands from the project root with Node 24. Install dependencies with `npm ci`, run `npm test`, then use `npm run build` and `npm start` to serve the app at http://localhost:8000. For frontend development, run `npm run dev` in a second terminal while the API is running.

| Location | Contents |
| --- | --- |
| `src/main.jsx`, `src/App.jsx` | React entry point, navigation, uploads and study screens |
| `src/components/` | Account and quiz screens, illustrations |
| `src/lib/` | PDF extraction, flashcard generation, AI requests and browser storage |
| `src/data/`, `src/styles/` | Sample decks and styles |
| `server/` | Express API, authentication and server security |
| `shared/` | Password and question filters used by the browser and server |
| `tests/` | Vitest suites |
| `scripts/` | Build and source credential checks |
| `docs/` | [Product](docs/PRODUCT.md), [design](docs/DESIGN.md) and [security](docs/SECURITY.md) notes |

Local settings stay in `.env` at the project root. The local account database defaults to `accounts.sqlite` there unless `DB_PATH` is set. Vite regenerates `dist/` on build.

## Sign in or register

After signing in with Google or confirming an email code, choose a display name and avatar color. Existing accounts with no profile preferences see the same setup. Choose **Account → Edit profile** to change these later. Preferences are saved on the server and do not affect verification, credits or decks.

Choose **Sign in** and **Create account**. Enter an email address and a password of at least 8 characters with at least one uppercase letter. Confirm the six-digit code in the same browser window. The code expires after ten minutes or five wrong guesses. You can request another after 60 seconds. Resending invalidates the previous code. Restarting the server clears pending registrations. Verified users sign in with email and password. Existing unverified email accounts require confirmation on their next sign-in. Google verifies the first Google signup. Returning users of either method must enter an emailed code on an unfamiliar browser. Verification lasts 30 days unless browser cookies are cleared or the password changes. Signing out ends the session and preserves browser trust. A duplicate registration opens Sign in with the email prefilled and the password cleared. Open Account to see your verified email, sign-in method and credits. Change your password using the current password. Other sessions are revoked. Google passwords are managed by Google. There is no forgotten password recovery.

### Email delivery

Configure SMTP_USER and SMTP_PASS in the private .env file. Save it and choose **Check email availability** in Create account or refresh the page. The check confirms that sender settings are present. SMTP authentication happens when sending a code. For Gmail, use the full sender email address and a [Google app password](https://support.google.com/accounts/answer/185833) with two-step verification enabled. Keep the app password private. Do not use your regular Google password. For a different SMTP service set SMTP_HOST, SMTP_PORT (465 for implicit TLS or 587 for STARTTLS) and optionally SMTP_FROM. The server needs outbound access to the mail service. Without SMTP credentials, new email registration is disabled. Google and guest access remain available.

Only the server sends verification emails. The database stores the verified profile email, a digest of the normalized email, a salt, a scrypt password verifier and verification status. Delivery and password attempts have per-process limits. Use a persistent rate limiter before scaling to multiple workers.

## Run locally

Use Node 24. In PowerShell, run these commands from the project directory.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:8000. Use the same browser profile and address to keep accessing your decks. For development, use `npm.cmd run dev`. Run `npm.cmd test` for tests.

## Study and storage

Select or drop a PDF with selectable text, up to 100 MB, 300 pages and 2 million extracted characters. Image-only scans need OCR first. Pages without text are skipped. Processing large files takes time and memory on the student's device.

The generator filters repeated text, headers and references. It finds definitions, cause-and-effect statements and processes. It keeps distinct definitions, causes and processes and samples up to ten additional missing-word questions per roughly 1,200 words. Decks above 2,000 cards are sampled across the document. Cards include the PDF page number. Check the wording against the original, especially for columns, equations, names or broken lines.

Study each question with its answer and use the arrow keys to move between cards. Choose **Test yourself** to pick multiple choice, identification or flip cards. Select or type an answer and press **Submit answer**. Choose feedback after each submission or review your answers alongside the answer key after the final submission. Use deck questions for free. Local multiple choice needs at least two distinct answers and uses other answers in the deck as alternatives. Identification accepts differences in capitalization, whitespace and final punctuation. You can accept equivalent wording after checking. Verified users can choose **Generate AI quiz** to send one selected set of up to 16 cards and 4,000 characters to Groq for one credit. Sets follow page order. The model is asked to cover each topic and add questions for distinct supporting concepts, up to the number of cards in the selected set. Retrying missed questions uses no credits. In flip mode, flip each card and rate your recall with **Got it** or **Review again**. Check your score and retry missed cards, or return to your previous study position. Scores only last for the current session. Edit generated questions and answers, shuffle, or download a two-column CSV. IndexedDB stores decks in the current browser for this origin. PDFs are read in memory. Clearing site data deletes decks. If storage is blocked you can still export the current deck. There is no cloud sync.

## Enable accounts and Groq

1. Create a [Google web client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Register the exact JavaScript origins you use, including http://localhost and http://localhost:8000 for development. Register http://127.0.0.1:8000 if using that address. Use an HTTPS origin in production. Only the public client ID is needed.
2. Create a [Groq API key](https://console.groq.com/keys) in a dedicated free-plan organization. Keep billing disabled. The app cannot verify the provider plan. Check [organization limits](https://console.groq.com/settings/limits) before adjusting quotas.
3. Fill in GOOGLE_CLIENT_ID and GROQ_API_KEY in the private .env file (see .env.example). Never prefix the key with VITE_. Restart npm start. For Vite development keep the Node server running on port 8000.
4. Choose Sign in and continue with Google. The first verified sign-in creates an account. Enable Add Groq AI questions before choosing a PDF. This applies to one PDF only.

At startup, check for "Google signing keys loaded." The server needs outbound HTTPS to Google for token verification and to Groq for AI questions. Use npm start with Node 24 and network access. The app continues to support guest and password use when Google is offline.

Each AI-assisted upload sends up to 4,000 characters across up to eight pages via the server to Groq. The server calls openai/gpt-oss-20b once for up to eight extra questions. It does not save PDF text. Local generation still processes all pages. Failed requests and provider limits leave local cards available when there is usable text.

AI_DAILY_LIMIT defaults to 3 attempts per verified email and AI_SITE_DAILY_LIMIT to 50 attempts across the site. Both reset daily at 12:00 AM Philippine time (PHT, UTC+8). Sign-in methods using the same verified address share one allowance. Gmail dots and plus tags are ignored for this limit. Guests and unverified accounts receive zero credits. Each reserved attempt counts even on provider failure. Groq can impose lower token and rate limits. No other model or paid fallback is selected.

SQLite stores account details, verification status, session digests, usage counters and account-specific library keys. Signed-in decks are encrypted locally and need a server connection to open or save. Existing signed-in decks migrate on opening My decks. Guest decks remain local and readable in the same browser profile. Back up the database securely and export important decks.

## Deployment

Read [SECURITY.md](docs/SECURITY.md) before deployment. Production requires an exact HTTPS origin, direct TLS or a trusted proxy, separate environment variables, persistent private storage and explicit site limits for Groq. The server ignores development .env settings in production. For local development use the existing loopback URL. The production build includes a credential scan.
