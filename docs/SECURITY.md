# StudYah security and deployment checklist

Local review covers this workspace and its current build. It does not certify an external deployment.

| Item | Protection and remaining work |
| --- | --- |
| 1. Credentials | Groq and SMTP credentials stay in the server environment. The Google web client ID is public. Vite does not load .env or copy a public folder. Only the index and supported built assets are served. |
| 2. Environment | Development reads .env. Production ignores it and validates injected settings at startup. Provision separate production credentials and storage. |
| 3. Git | At review time the enclosing repository had no tracked project files, no project history across local refs and no remotes. Build checks scan source and output for configured values and common secret patterns. They cannot prove that every possible secret is absent. |
| 4. Administration | No admin routes, admin role or dashboard exist. Unknown routes return 404. There is no client-controlled admin flag. |
| 5. Authentication | Verified Google ID tokens or password accounts with email confirmation. Passwords use salted scrypt. Password changes require the current password and revoke other sessions and browser trust. Duplicate registration warnings disclose whether an email is registered, subject to rate limits. |
| 6. Authorization | Profile, password, library and AI actions derive identity from a server session. Verification and matching owner are required for library keys and AI. Guest study stays open. |
| 7. Validation | JSON only, limited to 32 KiB without compression. Bounds on credentials, names, avatar choices, confirmation attempts and AI excerpts. Groq receives only page and text fields. Model output is checked before use. |
| 8. XSS | React renders user content as text. No HTML rendering of PDF text. CSP limits scripts and frames, permits local workers and Google Identity Services. Inline styles support the UI and Google button. CSV cells guard against leading formula operators. |
| 9. SQL | User values are bound to SQLite prepared statements. Schema DDL and transaction statements are fixed. |
| 10. Storage | SQLite resides outside the public build with foreign keys enabled. Ownership checks run in the server. Signed-in library records use browser Web Crypto AES-GCM with a random IV and an authenticated account-specific key. |
| 11. Traffic | Per-IP ceilings of 120 API requests/minute, 60 authentication requests/10 minutes and 20 AI requests/minute. Also per-address attempt throttles. Counters for traffic are per process. Add upstream request and DDoS protection. |
| 12. Costs | Daily account and site AI limits, monthly site AI limit, daily confirmation email ceiling, one Groq call per accepted request and bounded input/output. Provider billing remains external. |
| 13. Files | PDF files are read locally. Check size, MIME when supplied, signature, parser result, pages and text length. PDF.js evaluation and XFA are disabled. The API has no binary upload route. |
| 14. CSRF | Strict cookies, JSON with a mandatory custom header, browser Fetch Metadata and exact Origin checks. Production requires Origin on every POST. |
| 15. CORS | Same origin only. No wildcard or credentialed cross-origin policy. Use the Vite proxy for local development. |
| 16. Transport | Public production needs native TLS or one trusted HTTPS terminator. Plain requests are rejected in production. Development HTTP is confined to loopback. |
| 17. Headers | CSP, HSTS on production HTTPS, nosniff, frame denial, referrer and permissions policies, same-origin resource policy, popup-compatible opener policy and no-store on API responses. |
| 18. Cookies | Production uses a host-only __Host-studyah cookie with Secure, HttpOnly, SameSite=Strict, Path=/ and a seven-day lifetime. A separate 30-day HttpOnly device cookie per account remembers browser verification across sign-outs. Both token types are stored as digests. Development uses the existing local cookie. |
| 19. Debug | No public stack traces. Production rejects debug flags and disabled TLS validation. Source maps are disabled. Do not enable verbose proxy logs or capture headers, bodies, passwords or codes. |
| 20. Deployment | Run tests and the build before release. Use the checklist below for live infrastructure. |

## Launch checklist

1. Use Node 24. Run `npm ci`, `npm test` and `npm run build`. The build runs `npm run check:secrets`. Use a dedicated project repository before publishing. Never push the enclosing home directory. Scan any separate remote and rotate exposed keys before use.
2. Set NODE_ENV=production in the host environment. Set PUBLIC_ORIGIN to the exact HTTPS origin, without a trailing slash, and DB_PATH to an absolute path on persistent private storage. Keep the database, backups, certificates and credentials outside dist. Restrict OS permissions to the service account. Use a single server instance. The Dockerfile runs as the node user with /data as the default database directory.
3. For direct HTTPS, mount a certificate chain and key, and set TLS_CERT_FILE and TLS_KEY_FILE to absolute paths. Leave TRUSTED_PROXY unset. Set HOST and PORT for the HTTPS listener. Alternatively set TRUSTED_PROXY to the exact IP of the TLS terminator. Isolate the app port from public access. The proxy must preserve Host and overwrite X-Forwarded-For and X-Forwarded-Proto. Redirect HTTP to HTTPS at the edge. Never trust arbitrary forwarded headers.
4. Register the production HTTPS origin with Google. Inject GOOGLE_CLIENT_ID, GROQ_API_KEY, SMTP_USER, SMTP_PASS and optional SMTP settings using the hosting secret manager. Do not reuse the local Gmail app password or development keys. Omit credentials for disabled services. Never copy local accounts.sqlite into a public image.
5. Configure AI_DAILY_LIMIT, AI_SITE_DAILY_LIMIT, AI_MONTHLY_LIMIT and MAIL_DAILY_LIMIT. Site daily and monthly caps must be explicit when enabling production Groq. Zero blocks requests. Caps use Philippine calendar days and months. Failed outbound attempts count. Keep Groq billing disabled for a free project. Review the provider's own billing controls, hosting costs and bandwidth separately.
6. After deploying, check HTTPS, cookies, headers, Google origins, outbound email, account isolation, PDF generation, usage limits and backups. Keep TLS renewal and upstream traffic protection active. Use the server for full protection. A static-only host cannot provide accounts or API enforcement.

## Data and recovery

Account decks stay on the user's device. The signed-in account needs a connection to retrieve its key when opening and saving decks. The server holds keys separately from the browser's encrypted records. The browser receives only the current account's key for local use. This is not end-to-end encryption against a compromised server, active session or malicious script. Legacy signed-in records are migrated when opened or listed by their owner. Guest decks are readable by anyone using the same browser profile. Use separate profiles on shared computers.

Back up the SQLite database securely. Losing library keys or clearing browser data can make decks unrecoverable. Export important decks as CSV and protect those plaintext files. Only configured email delivery and optional AI generation transmit the corresponding email details and selected text to providers.

