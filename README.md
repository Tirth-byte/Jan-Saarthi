<div align="center">

<img src="public/mark.svg" width="72" height="72" alt="Jan Saarthi mark" />

# Jan Saarthi

**Your Voice. Your Right.**

A voice-first assistant for understanding everyday documents, public-service guidance, and the next step — in Gujarati and Hindi.

**Team ORIGIN** · Scaler × Wispr Flow · Build for Bharat Hackathon

**[Explore the live app](https://jan-saarthi.onrender.com/)** · [Run with Docker](#run-locally) · [Explore the journeys](#experience-the-product)

</div>

---

## The idea

A person should not need to be fluent in English, comfortable with complex forms, or confident navigating websites to understand an important document or a public-service process.

**Jan Saarthi turns a spoken question into an understandable answer, a guided next step, and a case that can be resumed.** It is designed around clarity, language accessibility, and the ability to continue where you left off.

> **Prototype, not an official government service.** Jan Saarthi offers information and guided preparation. It does not verify insurance coverage, establish eligibility, submit applications or claims, approve benefits, or issue official acknowledgments. Always confirm consequential details with the appropriate official authority.

## What the prototype does

| Experience | What the user can do | Works without provider keys? |
| :--- | :--- | :---: |
| **Gujarati + Hindi** | Switch language across the main experience | Yes |
| **Reviewed questions** | Open source-linked demonstrations about common public-service and banking topics | Yes |
| **Crop-loss guidance** | Follow a structured, conditional PMFBY-related journey with safe referrals | Yes |
| **Bank notice explainer** | Understand a fictional example notice and its next step | Yes |
| **My Cases** | Save with consent, resume, delete, and print a guide | Yes |
| **Natural-language questions** | Ask open-ended questions and relevant follow-ups through Gemini | Gemini key |
| **New document photographs** | Upload a photo with explicit consent for Gemini-based extraction and explanation | Gemini key |
| **Speech transcription + playback** | Use Sarvam for Gujarati/Hindi speech input and spoken responses | Sarvam key |

Browser speech recognition and installed browser voices are used as fallbacks where supported; they depend on the browser and device and do not guarantee offline recognition.

## Experience the product

### 01 — Ask in your language

Open the **[live demo](https://jan-saarthi.onrender.com/)** and choose Gujarati or Hindi. Start with one of the built-in reviewed questions, or ask a new question when Gemini is configured.

Example Gujarati question:

> બેંકની પાસબુકમાં જમા અને ઉપાડ વચ્ચે શું ફરક છે?

With Sarvam configured, the microphone records a short utterance for transcription, and the response can be read aloud. Typed questions remain available.

### 02 — Follow a guided crop-loss journey

Open the crop-loss example and answer the prompts about location, loss, and insurance status. The prototype provides condition-specific guidance and official-source referrals. It asks for consent before saving a case.

Pause, refresh, and continue through **My Cases**. The print view summarizes the current step, remaining checklist, and references.

**Important:** The PMFBY-related 72-hour reporting guidance applies only under the relevant policy conditions. Jan Saarthi cannot independently confirm a user's coverage or submit the report.

### 03 — Understand a bank notice

Open **Show Document** to explain the built-in fictional bank notice in Hindi. The example distinguishes the notice's purpose, amount, date, requested action, and where to verify it.

With Gemini configured, **Explain my document** can instead process a new JPEG, PNG, or WebP photo after an explicit consent step. Do not use real sensitive banking documents for a public demo.

### 04 — Resume without starting again

Consent-based cases have versioned transitions and SQLite persistence. The application also includes a browser-side pending-operation queue and an offline-capable production app shell after a successful initial load.

---

## Run locally

**The required first-run experience works without Gemini or Sarvam API keys.**

Prerequisites: Docker with Docker Compose.

```bash
git clone https://github.com/Tirth-byte/Jan-Saarthi.git
cd Jan-Saarthi
docker compose up --build
```

Open **http://localhost:3000**.

Compose exposes the app on port **3000** and uses the named `jan-data` volume for SQLite. The homepage, reviewed demos, sample bank notice, and guided case journeys do not require provider credentials. AI-only controls report their unavailable state when their provider is not configured.

To optionally enable the providers, create a private local environment file:

```bash
cp .env.example .env
```

Then set `GEMINI_API_KEY` and/or `SARVAM_API_KEY` in `.env` and restart Compose. **Never commit `.env` or API credentials.**

<details>
<summary><strong>Local development without Docker</strong></summary>

Requires Node.js 24 and npm.

```bash
npm ci
npm run dev
```

Vite serves the frontend on http://localhost:3000 and proxies API requests to Express on port 3001.

To test the production build locally:

```bash
npm run build
NODE_ENV=production npm start
```

Use `PORT` to change the production port and `DB_PATH` to change the SQLite path.

</details>

## Architecture

```text
React + TypeScript + Vite
          |
          v
   Express API (Node 24)
      /            \
     v              v
SQLite cases    Provider adapters
and events       |         |
             Gemini      Sarvam
          Q&A, images   STT, TTS
```

| Layer | Responsibility |
| :--- | :--- |
| `src/` | React interfaces, language copy, recording, browser speech, cases, offline queue |
| `shared/` | Schemas, reviewed guidance, source registry, deterministic workflows |
| `server/app.ts` | Express routes, sessions, origin checks, case API |
| `server/assistant.ts` | Provider access, request validation, quotas, grounded guidance and referrals |
| `server/providers/` | Gemini SDK and Sarvam REST adapters |
| `server/store.ts` | Session-scoped SQLite persistence and request metering |
| `tests/` | Unit, API, provider-fixture, and browser journey tests |

The workflow and case APIs use version checks and idempotent operation IDs to make retries safer. The production app serves the built frontend and API from the same origin.

## Providers and configuration

Keys are **optional for starting the app** and required only for the corresponding live-provider features. Provider requests are made from the server; keys are never intended to be placed in client code.

| Environment variable | Example / default | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Empty by default | Enables Gemini questions and document analysis |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Preferred Gemini model; backend checks supported alternatives |
| `SARVAM_API_KEY` | Empty by default | Enables Sarvam voice features |
| `SARVAM_STT_MODEL` | `saaras:v3` | Speech-to-text |
| `SARVAM_TTS_MODEL` | `bulbul:v4-flash` | Text-to-speech |
| `SARVAM_SPEAKER` | `kavya_hi_conversational` | Voice choice |
| `AI_DAILY_REQUEST_LIMIT` | `200` | Global daily paid-request cap |
| `APP_ORIGIN` | The public origin, if configured | Accepted origin for API requests |
| `COOKIE_SECURE` | `true` behind HTTPS | Secure session cookie setting |

For Render, use the service's **Environment** settings for credentials, not files in Git. The app accepts Render's `RENDER_EXTERNAL_URL` origin, or an explicit `APP_ORIGIN` for a custom domain. Set `COOKIE_SECURE=true` when served over HTTPS.

**Storage note:** Docker Compose uses a persistent named volume. A free cloud host without a persistent disk can lose SQLite cases across restarts or redeployments; the hosted demo is not a guarantee of durable records.

Provider documentation: [Gemini models](https://ai.google.dev/gemini-api/docs/models) · [Gemini image input](https://ai.google.dev/gemini-api/docs/image-understanding) · [Sarvam speech-to-text](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api) · [Sarvam text-to-speech](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api)

## Safety and operating boundaries

- **Guidance is not approval.** Official-sounding or high-stakes questions are constrained by reviewed information and referrals. Users must verify their circumstances with the relevant office, bank, or insurer.
- **Document consent.** Live photo analysis requires explicit consent. Supported images are checked, normalized, and re-encoded without metadata before the provider request. Uploaded images and extracted text are not saved as case documents.
- **Case privacy.** Case access is scoped to an anonymous browser session using an HttpOnly cookie. Clearing cookies or switching devices can make prior cases inaccessible.
- **Provider limits.** Server-side rate limits, request caps, input validation, concurrency limits, and timeouts restrict paid requests. Provider access and accuracy remain dependent on third-party services.
- **Not included.** Government integrations, real claim submissions, automatic entitlement decisions, cross-device accounts, authenticity guarantees, and offline AI speech recognition are outside this prototype.

Sources for the demonstration's crop-loss guidance: [PMFBY Operational Guidelines, `21.5](https://pmfby.amnex.co.in/pmfby/pdf/operational_guidelines_pmfby.pdf#page=103) · [Official PMFBY claim process](https://pmfby.gov.in/claimProcess)

## Testing

```bash
npm run typecheck
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Tests use mocked providers by default, so they do not require or bill Gemini/Sarvam. An opt-in live-provider test is available when private credentials have been configured:

```bash
npm run test:providers
```

The implementation report recorded passing type checks, lint, production build, 12 unit/API tests, and five Chromium journeys, plus a Linux ARM64 Docker Compose startup without keys. These are implementation-time results, not a claim of continuous production monitoring. Live-provider behavior should be checked separately using configured credentials and fictional test data.

---

<div align="center">

**The right to access should not depend on the ability to read.**

Jan Saarthi · **Team ORIGIN**

[Launch the live demo](https://jan-saarthi.onrender.com/)

</div>
