# Audibly

A Chrome extension (Manifest V3, no dependencies) that reads selected text or whole webpages aloud with your own voice provider key: Google Cloud Text-to-Speech, Amazon Polly, or your own server with an OpenAI-compatible address. Independent project, not affiliated with Google or Amazon.

## Install for development

1. Open `chrome://extensions/` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. The Setup Guide opens. Accept the data notice, choose a provider and save your key.

## What it does

- Right-click selected text: **Read selection** or **Revise and read selection**. Right-click a page: **Read page** or **Revise and read page**.
- Toolbar popup: one voice per provider, speed (not for Amazon generative voices), pitch (Google Standard, WaveNet and Neural2 voices), pause, resume, stop, dark theme.
- Small player on the page while it reads, with an optional "review before sending" mode.
- Splits long text at sentence ends to stay within provider limits.
- Usage guard: stops near the Google or Amazon free limit, or at the monthly character limit set for an own server. A local count, not a billing cap.
- English voices only.

Version 1.1.2 removed OpenAI's own service, because OpenAI's speech models shut down on January 6, 2027. `leaveOpenAI()` in `settings-store.js` moves old settings.

Version 1.1.3 removed the optional Assisted Setup, which clicked through Google Cloud Console. The step-by-step picture guide stays. On an update, `background.js` gives back the console permission, because Chrome keeps it.

After changing the files of an unpacked copy, press **Reload** on `chrome://extensions/`. Until then Chrome can keep running the old background code.

## Privacy

Text goes only to the provider you chose. Keys are encrypted (AES-256-GCM) in `chrome.storage.local`; see `settings-store.js`. See [PRIVACY.md](PRIVACY.md).

## Build and test the store package

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-zip.ps1
```

```bash
# Unpack the zip into a new folder, then (headless, muted, no real keys, all hosts replaced by a local stand-in):
# The second path is needed for the upgrade tests; the 1.1.2, 1.1.0, 1.0.1 and 1.0.0 zips are looked up beside it.
node scripts/store-test/run.mjs <absolute path of the unpacked folder> <absolute path of audibly-chrome-v1.1.1.zip>
```

Store images are in `store-submission/images/`. The notes for submitting are kept outside this repository.
