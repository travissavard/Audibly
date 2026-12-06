# Chrome Web Store Publishing Guide — Audibly

## Before Uploading
1. Replace `https://buymeacoffee.com/YOUR_USERNAME` in [popup.html](popup.html) and [setup.html](setup.html) with your real Buy Me a Coffee URL, then rebuild the ZIP (command below).
2. Host [PRIVACY.md](PRIVACY.md) at a public URL (e.g., GitHub repo `PRIVACY.md` or GitHub Pages) to paste into the Chrome Web Store **Privacy practices** tab.
3. Open the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (one-time $5 Google developer registration if you haven't registered yet), click **+ New Item**, and upload `audibly-chrome-v1.0.0.zip`.

---

## Copy-Paste Store Listing Fields

### Name
`Audibly — Read Aloud for Google Cloud TTS`

### Summary (≤ 132 characters)
`Guided setup for Google Cloud Text-to-Speech & right-click read-aloud for selected text or pages using Google's free monthly tier.`

### Category
`Accessibility` (or `Productivity`)

### Detailed Description
```text
Audibly lets you turn any selected text or webpage into natural spoken audio directly in Chrome using your own Google Cloud Text-to-Speech API key—so you can use Google's generous free monthly allowance (Standard, WaveNet, Neural2, and Chirp 3: HD voices) with zero middleman fees or subscriptions.

KEY FEATURES
• Step-by-Step Visual Setup Guide: Interactive annotated walkthrough (plus optional user-consented Assisted Setup) that guides you through creating a Google Cloud project, enabling Cloud Text-to-Speech API, and creating a restricted API key.
• Right-Click "Send to Audibly": Highlight any text on a webpage, right-click, and either play instantly or stage it in the on-screen mini-player to inspect exact character count, token count, and % of your monthly free tier before sending.
• Spotify-Style Floating Mini-Player: Crisp Pause/Resume/Stop controls, deterministic progress ring, and auto-frosted browsing mode that stays out of your way while you scroll.
• 86+ Free-Tier Voices: Browse Standard, WaveNet, Neural2, and Chirp 3: HD voices with search/filter pills, bespoke vocalized orb icons, and voice speed & pitch controls.
• Gemini Speech Polishing: Optional one-click rewrite (powered locally by Chrome's Built-in AI) that spells out abbreviations, dates, currencies, and numbers for natural spoken delivery.
• Free-Tier Guard & Privacy: Local monthly usage tracker with an optional 95% Free-Tier Guard. Your API key is stored locally in Chrome and sent only to texttospeech.googleapis.com.
```

---

## Copy-Paste Privacy & Permission Justifications (CWS Review Form)

- **Single Purpose Description:**
  `Guides users through setting up their own Google Cloud Text-to-Speech API key and reads selected webpage text or pages aloud via Google Cloud TTS.`
- **`contextMenus`:** `Adds right-click "Send to Audibly", "Send page to Audibly", and "Stop reading" menu items.`
- **`storage`:** `Stores the user's Google Cloud TTS API key, voice/speed/pitch/theme preferences, and local monthly character usage estimates locally in Chrome.`
- **`offscreen`:** `Plays synthesized MP3 audio reliably in a Manifest V3 offscreen document so playback continues across tabs and bypasses page CSP restrictions.`
- **`activeTab` & `scripting`:** `Reads the user's selected text or main article text on the active tab only when explicitly invoked by the user, and displays the floating mini-player overlay on that tab.`
- **Host permission (`https://texttospeech.googleapis.com/*`):** `Sends user-selected text directly to Google Cloud Text-to-Speech API using the user's own API key and fetches the list of available voices.`
- **Optional host permission (`https://console.cloud.google.com/*`):** `Requested only if the user explicitly opts into Assisted Setup to help enable the Text-to-Speech API and create a restricted API key; revoked automatically upon completion.`
- **Remote code:** `No, I am not using remote code.`

---

## Rebuild Release ZIP After Editing Your Buy Me a Coffee URL
Run in PowerShell from `c:\Users\savar\Audibly`:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-zip.ps1
```
