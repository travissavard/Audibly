# Privacy Policy — Audibly (Google TTS Reader for Chrome)

**Last updated:** December 5, 2026

Audibly is designed to be privacy-first. We do **not** operate any backend servers, analytics, tracking, or advertising, and we do **not** collect, store, sell, or share any personal data.

## 1. Data Stored Locally on Your Device
Audibly uses Chrome's local storage (`chrome.storage.local`) solely to save:
- Your personal **Google Cloud Text-to-Speech API key**
- Your chosen voice, reading speed, voice pitch, theme, and optional feature preferences
- Local monthly character usage estimates (used for the Free-Tier Guard)

This data never leaves your browser except as described below.

## 2. External Network Requests
- **Google Cloud Text-to-Speech API (`https://texttospeech.googleapis.com`):** When you explicitly trigger read-aloud (via right-click *Send to Audibly*, the toolbar popup, or voice previews), Audibly sends only the selected/requested text along with your own API key directly from your browser to Google Cloud Text-to-Speech to synthesize audio. Google's handling of that request is governed by the [Google Cloud Terms of Service](https://cloud.google.com/terms) and [Google Privacy Policy](https://policies.google.com/privacy).
- **Optional Assisted Setup (`https://console.cloud.google.com`):** Only if you explicitly click *Allow & Run Assisted Setup* and approve Chrome's optional permission prompt does Audibly temporarily interact with Google Cloud Console to help you enable the Text-to-Speech API and create a restricted API key. Audibly automatically revokes this temporary permission upon completion.

## 3. On-Device AI Processing
When you use the optional **Polish with Gemini** feature, text normalization runs locally on your device via Chrome's Built-in AI (`LanguageModel` / Gemini Nano) or local regex rules—no third-party AI servers are called.

## 4. Contact
If you have questions about this privacy policy, please open an issue at https://github.com/travissavard/Audibly/issues or contact the developer via the Chrome Web Store listing.
