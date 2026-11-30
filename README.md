# Jan Saarthi

**Your Voice. Your Right.**

Jan Saarthi is a Gujarati and Hindi voice-first prototype for the Scaler × Wispr Flow Build for Bharat Hackathon. It guides people through a supported crop-loss reporting procedure and explains a fictional bank notice in simple Hindi.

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

Vite serves the app on port 3000 and proxies API requests to Express on 3001. To serve the production bundle locally and test offline reloads, run `npm run build` followed by `NODE_ENV=production npm start`. Set `DB_PATH` to change the SQLite path and `PORT` to change the production listener. For HTTPS deployment behind a reverse proxy, set `APP_ORIGIN` to the public HTTPS origin and set `COOKIE_SECURE=true`.

## Try the two journeys

**Crop loss.** Leave Gujarati selected and tap the microphone. Say “વરસાદથી મારા પાકને નુકસાન થયું છે” or select the displayed example. Confirm the state, district, date, insurance status, and type of loss as prompted. For the insured demonstration, use hypothetical answers for a standing crop with local inundation and officially confirmed coverage. Unconfirmed coverage, post-harvest loss, and widespread loss lead to a local referral. The journey asks for consent before creating a case. Mark the three information groups as available. To test the spoken workflow, say “થઈ ગયું” and confirm with “હા”. The Report and Follow-up steps describe actions to perform outside Jan Saarthi. Pause the case, reload, and resume from **My Cases**. The print action opens a Gujarati guide with the current step, remaining checklist, and sources.

**Bank notice.** Open **Show Document** and select **Explain this notice**. The fictional notice and explanation show its purpose, amount, deadline, and requested action in Hindi. The understanding check asks where to verify the letter. Choose the official bank app or branch. You can decline saving or explicitly consent and resume the explanation from **My Cases**.

Common commands include “Repeat”, “Speak slowly”, “Go back”, “I've done this”, “I don't have that document”, “Continue my case”, “Print my guide”, and “Change language”. Gujarati and Hindi equivalents are available in the footer. You can type the same commands or use the on-screen controls.

## Behavior and limits

- **Speech.** The app connects to the browser's recognition and speech synthesis APIs. Availability depends on the browser, operating system, network, and installed voices. Use localhost or HTTPS and allow microphone access. Gujarati and Hindi use separate recognition locales. Mixed-language sentences depend on what the provider recognizes. If speech fails, use the text field and on-screen controls. The app does not store audio. The browser may send recognition audio to its own speech provider.
- **Official procedure.** The crop workflow covers the localized inundation reporting path described in PMFBY's 2023 guidelines. The 72-hour instruction is conditional on applicable coverage. The app asks users to confirm local coverage with their insurer or agriculture office. It does not retrieve policies, determine eligibility, submit or approve claims, or generate official acknowledgments. See [PMFBY Operational Guidelines, §21.5](https://pmfby.amnex.co.in/pmfby/pdf/operational_guidelines_pmfby.pdf#page=103) and the [official crop reporting portal](https://pmfby.gov.in/claimProcess).
- **Documents.** The bank name, amount, and dates are demonstration data. There is no OCR. The crop photo tool checks file type, signature, size, and browser decodability, then lets the user inspect visibility. The chosen image stays in the page and disappears when leaving the step. Only the readiness flag is saved. Enter application numbers, bank details, and other private information directly with the official service.
- **Storage.** The API scopes access to a browser session via an opaque HttpOnly cookie. Cases and their event histories are saved to SQLite after consent. A local browser cache and pending operation queue support offline progress. The offline app shell is available in the production build after the first successful online load. Clearing site data, losing the session cookie, or using another device can make existing cases inaccessible. The browser cookie expires after 90 days. Case deletion removes the case and its events on sync.
- **Scope.** This prototype is a deterministic guide for the two supported paths. Requests outside that scope get a referral. Cross-device accounts, arbitrary document interpretation, and offline speech recognition are outside the prototype.

## Code layout

- `src/` holds the React screens, Gujarati and Hindi copy, browser speech adapter, intent matching, and sync queue.
- `shared/workflow.ts` defines the input schemas, source registry, and versioned state transitions used by both client and server.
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

The unit and API suite covers consent, validation, routing, required information, repeated and stale events, session isolation, and SQLite persistence across server restart. The Chromium suite covers both journeys, Gujarati printing, refresh and resume, language switching, deletion, speech fallback, and syncing progress after a mobile offline reload. The voice-flow test delivers deterministic transcripts through a test browser adapter. Live recognition quality and installed Gujarati and Hindi voices require a microphone-enabled browser on the target device.

The prototype passed typecheck, lint, production build, five unit and API tests, and three Chromium journeys. Desktop and mobile rendering were checked at 1440 px and 390 px. Docker Compose was verified on Linux ARM64. The app served its homepage and bundled assets on port 3000, and a consented case survived a container restart.
