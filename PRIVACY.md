# Privacy Policy — Audibly (Multi-Provider TTS Reader for Chrome)

**Last updated:** December 6, 2026

Audibly is designed to be privacy-first. We do **not** operate any backend servers, analytics, tracking, or advertising, and we do **not** collect, store, sell, or share any personal data.

## 1. Data Stored Locally on Your Device
Audibly uses Chrome's local storage (`chrome.storage.local`) solely to save:
- Your personal API credentials for whichever provider(s) you choose to connect (**Google Cloud Text-to-Speech API key**, **OpenAI / OpenAPI-compatible key**, and/or **Amazon Polly AWS Access Key ID & Secret Access Key**)
- Your chosen voice provider, voice, reading speed, voice pitch, theme, and optional feature preferences
- Local monthly character and estimated spend counters (used for the Free-Tier & Spend Guard) and cached voice catalogs

This data never leaves your browser except as described below.

## 2. External Network Requests
- **Google Cloud Text-to-Speech (`https://texttospeech.googleapis.com`):** Used only when you connect and use Google Cloud TTS. Governed by the [Google Cloud Terms of Service](https://cloud.google.com/terms) and [Google Privacy Policy](https://policies.google.com/privacy).
- **OpenAI Voices (`https://api.openai.com`) or Custom OpenAPI Endpoint:** Used only when you connect and use OpenAI (or a custom OpenAI-compatible `/v1/audio/speech` server for which you explicitly grant optional host permission). Governed by [OpenAI's Terms of Use](https://openai.com/policies/terms-of-use) and [OpenAI's Privacy Policy](https://openai.com/policies/privacy-policy).
- **Amazon Polly (`https://polly.*.amazonaws.com`):** Used only when you connect and use Amazon Polly. Requests are signed directly inside Chrome using AWS Signature Version 4 (Web Crypto). Governed by [AWS Service Terms](https://aws.amazon.com/service-terms/) and the [AWS Privacy Notice](https://aws.amazon.com/privacy/).
- **Adaptive Free-Tier Limits (`https://raw.githubusercontent.com/travissavard/Audibly/main/free-tier-limits.json`):** Periodically fetches a static public JSON file containing published free-tier character caps so the local Free-Tier Guard stays accurate if providers update their limits. No user data or keys are sent in this request.
- **Optional Assisted Setup (`https://console.cloud.google.com`):** Only if you explicitly click *Allow & Run Assisted Setup* and approve Chrome's optional permission prompt does Audibly temporarily interact with Google Cloud Console to help create a restricted API key, automatically revoking this permission upon completion.

## 3. On-Device AI Processing
When you use the optional **Auto Polish**, **Revise and read**, or **Gemini Diagnostics / Troubleshoot** features, processing runs locally on your device via Chrome's Built-in AI (`LanguageModel` / Gemini Nano) or local deterministic rules—no third-party AI servers are called.

## 4. Contact
If you have questions about this privacy policy, please open an issue at https://github.com/travissavard/Audibly/issues or contact the developer via the Chrome Web Store listing.
