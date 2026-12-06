# Audibly — Google TTS Reader for Chrome

A minimal, zero-dependency Chrome Extension (Manifest V3) that walks you through setting up your own **Google Cloud Text-to-Speech API** key and lets you right-click selected text (or any webpage) to hear it read aloud using Google's free monthly tier.

## Install in Chrome (Unpacked)

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** and select this folder (`c:\Users\savar\Audibly`).
4. The **Audibly Setup Guide** tab will open automatically—follow Steps 1–4 to create, restrict, and verify your Google Cloud TTS API key.

## Features

- **Guided API Setup (`setup.html`)**: Step-by-step walkthrough with direct links to Google Cloud Console, live key validation, and a built-in **Test Voice** button.
- **Right-Click Context Menu**:
  - Highlight any text → right-click → **Read selected text aloud**
  - Right-click anywhere on a page → **Read page aloud**
  - Right-click while playing → **Stop reading (Audibly)**
- **Automatic Chunking**: Long selections and full articles are split cleanly on sentence boundaries to stay within Google TTS's 5,000-byte per-request limit.
- **Voice & Speed Controls (`popup.html`)**: Switch between **Standard** voices (4M free chars/month) and **Neural2 / WaveNet** voices (1M free chars/month), adjust speed (`0.75×`–`2.0×`), pause/resume/stop, and track estimated monthly usage locally.
- **Privacy**: Your API key is stored only in local Chrome storage (`chrome.storage.local`) and sent directly to `https://texttospeech.googleapis.com`.
