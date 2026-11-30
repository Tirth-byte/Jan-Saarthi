# Jan Saarthi

**Your Voice. Your Right.**

Jan Saarthi is a Gujarati and Hindi voice-first prototype for the Scaler × Wispr Flow Build for Bharat Hackathon. It guides people through a reviewed crop-loss procedure. With optional provider keys, it also answers natural questions, reads uploaded document photos, and speaks in Gujarati and Hindi.

## Start

With Docker and Compose available, run the following from the project root and open [localhost:3000](http://localhost:3000).

```sh
docker compose up --build
```

Compose keeps SQLite in the named `jan-data` volume. No API keys are required. Copy `.env.example` to `.env` if you need to set a different host port. Use the corresponding URL in `APP_ORIGIN` if you set an explicit origin.

For local development, use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Vite serves the app on port 3000 and proxies API requests to Express on 3001. To serve the production bundle locally and test offline reloads, run `npm run build` followed by `NODE_ENV=production npm start`. Set `DB_PATH` to change the SQLite path and `PORT` to change the production listener. For HTTPS deployment behind a reverse proxy, set `APP_ORIGIN` to the public HTTPS origin, set `COOKIE_SECURE=true`, and mount a persistent volume for the SQLite directory.

On Render, Jan Saarthi also accepts the HTTPS origin provided by `RENDER_EXTERNAL_URL`. Set `APP_ORIGIN` if you serve the app through a custom domain. Configure the provider keys under the Render service’s **Environment** settings and keep `.env` local.

## Enable Gemini and Sarvam

Copy `.env.example` to `.env`, set `GEMINI_API_KEY` and `SARVAM_API_KEY` there, then restart the app. The Node server reads `.env` in local development, and Compose passes the named settings to the server process. Keep `.env` private. Either provider can be enabled independently, and the guided examples remain available with both keys empty.

| Setting | Default | Purpose |
| --- | --- | --- |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Multimodal questions and document extraction. The backend checks model access with the configured key before generation. If the requested model is missing or lacks generation support, it checks `gemini-3.8-flash` and `gemini-3.5-flash` as alternatives. |
| `SARVAM_STT_MODEL` | `saaras:v3` | Code-mixed transcripts from short WAV recordings. Set `saaras:v4` to use Sarvam's newer model. |
| `SARVAM_TTS_MODEL` | `bulbul:v4-flash` | Gujarati and Hindi WAV synthesis. |
| `SARVAM_SPEAKER` | `kavya_hi_conversational` | Consistent speaker for both languages. Set a compatible speaker when changing the TTS model. |
| `AI_DAILY_REQUEST_LIMIT` | `200` | Combined provider request cap for the SQLite database, reset at midnight UTC. |

The docs cover [Gemini model availability](https://ai.google.dev/gemini-api/docs/models), [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output), [Gemini image input](https://ai.google.dev/gemini-api/docs/image-understanding), [Sarvam transcription](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api), and [Sarvam voice synthesis](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api).

## Live demo

Use **Demo questions** on the home screen for one-click, source-linked answers in Gujarati or Hindi. The list covers Aadhaar name updates, bank KYC, failed UPI payments, PM-Kisan payment status, and finding government schemes. These reviewed answers work without a Gemini key. The crop-loss and sample bank notice shortcuts open their guided workflows.

1. Choose Gujarati. Tap the microphone, allow access, say “બેંકની પાસબુકમાં જમા અને ઉપાડ વચ્ચે શું ફરક છે?”, and tap again to finish recording. Review the transcript, then send it. The answer card shows Gemini’s response. Sarvam reads it aloud when configured.
2. Ask a follow-up such as “અને ઉપાડનું એક ઉદાહરણ?” or change the language to Hindi and ask “बैंक स्टेटमेंट में जमा और निकासी का क्या मतलब है?”
3. In Hindi, open **Show Document**, then **Explain my document**. Photograph or upload a newly made fictional bank notice with your own amount, date, and requested action. Review the preview and consent to sending the photo. The results show the visible text, dates, amounts, requested actions, and a separate Hindi explanation. Try a blurry photo to see the retake flow.
4. Return home and select the crop-loss example. Save a case with consent, refresh, resume, and print the Gujarati guide.

## Try the guided examples without keys

**Crop loss.** Leave Gujarati selected and tap the microphone. Say “વરસાદથી મારા પાકને નુકસાન થયું છે” or select the displayed example. Confirm the state, district, date, insurance status, and type of loss as prompted. For the insured demonstration, use hypothetical answers for a standing crop with local inundation and officially confirmed coverage. Unconfirmed coverage, post-harvest loss, and widespread loss lead to a local referral. The journey asks for consent before creating a case. Mark the three information groups as available. To test the spoken workflow, say “થઈ ગયું” and confirm with “હા”. The Report and Follow-up steps describe actions to perform outside Jan Saarthi. Pause the case, reload, and resume from **My Cases**. The print action opens a Gujarati guide with the current step, remaining checklist, and sources.

**Bank notice.** Open **Show Document** and select **Explain this notice**. The fictional notice and explanation show its purpose, amount, deadline, and requested action in Hindi. The understanding check asks where to verify the letter. Choose the official bank app or branch. You can decline saving or explicitly consent and resume the explanation from **My Cases**.

Common commands include “Repeat”, “Speak slowly”, “Go back”, “I've done this”, “I don't have that document”, “Continue my case”, “Print my guide”, and “Change language”. Gujarati and Hindi equivalents are available in the footer. You can type the same commands or use the on-screen controls.

## Behavior and limits

- **Speech.** Use localhost or HTTPS and allow microphone access. The configured Sarvam path sends up to 20 seconds of mono 16 kHz WAV through the server. Recognition and playback fall back to supported browser APIs and installed voices. Mixed-language accuracy depends on the provider. Browser recognition may use its own speech service. Recording and generated audio are kept in memory during use.
- **Questions.** Gemini sees the current question and up to three recent turns held in browser memory. The server owns verified PMFBY copy, source links, referrals, and workflow transitions. General explanations are labeled as such. Clear the conversation by leaving the home screen or changing languages.
- **Official procedure.** The crop workflow covers the localized inundation reporting path described in PMFBY's 2023 guidelines. The 72-hour instruction is conditional on applicable coverage. The app asks users to confirm local coverage with their insurer or agriculture office. It does not retrieve policies, determine eligibility, submit or approve claims, or generate official acknowledgments. See [PMFBY Operational Guidelines, §21.5](https://pmfby.amnex.co.in/pmfby/pdf/operational_guidelines_pmfby.pdf#page=103) and the [official crop reporting portal](https://pmfby.gov.in/claimProcess).
- **Documents.** Live photo analysis accepts JPEG, PNG, and WebP up to 5 MB, validates dimensions and signatures, and re-encodes the still image without metadata before sending it to Gemini. Only a consented photo is sent. Live photos and extracts are transient in the app. The separate crop photo preview remains local, and case storage keeps its readiness flag. Verify what a notice says with its purported issuer. Use redacted or fictional inputs for demonstrations and review [Google’s Gemini API terms](https://ai.google.dev/gemini-api/terms) before handling real sensitive documents.
- **Storage.** The API scopes access to a browser session via an opaque HttpOnly cookie. Cases and their event histories are saved to SQLite after consent. A local browser cache and pending operation queue support offline progress. The offline app shell is available in the production build after the first successful online load. Clearing site data, losing the session cookie, or using another device can make existing cases inaccessible. The browser cookie expires after 90 days. Case deletion removes the case and its events on sync.
- **Public access and costs.** The paid endpoints require a same-origin request and an anonymous browser session. SQLite tracks a 12-per-minute session limit, a 60-per-minute peer IP limit, and the daily cap. The app allows four in-flight provider operations per process and applies 16-second server deadlines. All visitors through a reverse proxy share its peer-IP bucket. Set provider billing limits and share the app over HTTPS for a public demo.
- **Scope.** Live providers need internet access and valid credentials. Cases and built-in guidance still work with the offline app shell. Cross-device accounts, claim submission, authenticity checks, and offline speech recognition are outside the prototype.

## Code layout

- `src/` holds the React screens, Gujarati and Hindi copy, browser speech adapter, intent matching, and sync queue.
- `shared/workflow.ts` defines the input schemas, source registry, and versioned state transitions used by both client and server.
- `server/providers/` implements the Gemini SDK and Sarvam REST adapters. `server/assistant.ts` validates paid requests, applies rate limits, and controls what can be presented as sourced advice.
- `server/` implements the Express API and SQLite persistence. Case updates and events are written in one transaction. Operation IDs make retries idempotent, and version checks reject stale updates.
- `tests/` covers model validation, session ownership, API persistence, and browser journeys against the production build.

## Verification

```sh
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

The default checks use mocks and never bill providers. They cover Gujarati and Hindi questions, follow-ups, new images, unreadable results, document prompt injection, consent, typed responses, request limits and timeouts, and the original crop, bank, and offline journeys.

Run this opt-in smoke suite with real keys configured to exercise the live adapters. It generates a new fictional bank notice with a random amount and date, and tests Gujarati and Hindi answers and speech. To test a human-recorded Gujarati utterance, also set `SARVAM_TEST_AUDIO_FILE` to the path of a short local WAV. Otherwise the test transcribes a Gujarati clip synthesized by Sarvam.

```sh
npm run test:providers
```

The live Gemini and Sarvam checks were skipped in the implementation environment because both keys were absent. Account access to the default Gemini model and actual provider output remain unverified there.

Implementation verification passed typecheck, lint, the production build, 12 unit and API tests, and five Chromium journeys. Docker Compose built and started on Linux ARM64 without keys, and a saved case survived a container restart.
