# Privacy Policy — Audibly

**Last updated:** December 24, 2026 (version 1.1.3)

Audibly is a Chrome extension that reads selected text or webpages aloud using a voice provider account that you own. It has no server of its own, no analytics, no tracking and no ads. The developer does not receive your text, your keys or your usage.

## 1. What Audibly handles, and why

| Data | When | Where it goes |
|---|---|---|
| **Webpage text**: the text you select, or the main text of the page when you choose "Read page" | Only when you choose to read it | Directly to the voice provider you chose, to be turned into speech. With "Auto-send" off, you see the text first and nothing is sent until you press play. Audibly does not save it. |
| **Provider keys**: Google Cloud API key, the key of your own server if it has one, AWS Access Key ID and Secret Access Key | When you save them | Stored encrypted on your computer. Your Google key and your own server's key are sent only to that provider or server with each request. For Amazon Polly, the Secret Access Key is never sent: it signs the request inside Chrome. |
| **Settings and monthly character counts**, and the provider's list of voices | While you use Audibly | Stored on your computer only |

Audibly does not collect browsing history, and it reads a page only when you ask it to.

## 2. Storage, security and deletion

Keys and settings are kept in Chrome's local extension storage (`chrome.storage.local`) on your computer. They are not synced, and scripts running in webpages cannot read them.

Provider keys are encrypted with AES-256-GCM before they are saved. The encryption key is created by Chrome's Web Crypto as non-exportable and kept in the extension's own storage in the same Chrome profile. This keeps your provider keys from being readable in Audibly's stored settings or in a copy of those settings alone. It does not protect against someone who can use your computer account, malware on your computer, or a copy of the whole Chrome profile, so use a restricted key. If the encryption key is ever lost, Audibly tells you, sends nothing, and asks you to paste your provider key again.

If you used a version before 1.1.1, your keys are converted automatically. Chrome may keep the old unencrypted copy in its database files for a while. To be sure, create a new provider key and delete the old one.

**Remove Key**, or **Remove Server & Key** for your own server, deletes a key. Uninstalling Audibly deletes everything it stored.

**Older versions and OpenAI:** up to version 1.1.1, Audibly could use OpenAI's own speech service. It no longer does. If you had saved an OpenAI key, it stays encrypted on your computer, is never sent anywhere, and is deleted when you press **Remove my saved OpenAI key** or **Remove Key** in Setup.

## 3. Connections Audibly makes

- **Google Cloud Text-to-Speech** (`texttospeech.googleapis.com`): speech, key checks and the voice list, if you use Google. [Google Privacy Policy](https://policies.google.com/privacy)
- **Your own server**, if you enter one: an address you type yourself, in the OpenAI-compatible format. Audibly sends it speech requests, and asks it for its lists of models and voices. Chrome asks you to allow that one address, and Audibly refuses to follow a redirect to another one. Addresses must use https, except a server on your own computer (`http://localhost`). What happens to the text there is up to the owner of that server.
- **Amazon Polly** (`polly.<region>.amazonaws.com`): speech, key checks and the voice list, if you use Amazon. [AWS Privacy Notice](https://aws.amazon.com/privacy/)
- **Free-tier limits file** (`raw.githubusercontent.com`): at most once a day, or when you press Sync, Audibly downloads a small public file of numbers. A failed download also counts as that day's attempt. Your text and keys are not part of this request. GitHub, like any website, sees your IP address. [GitHub Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-privacy-statement)

The setup guide contains links to Google Cloud Console and the AWS console. They open like any other link; Audibly does not click or fill in anything there. Versions up to 1.1.2 had an optional Assisted Setup that worked in Google Cloud Console with your permission. It was removed in 1.1.3, and updating gives back that permission if it was still there.

## 4. On-device AI

Auto Polish, "Revise and read" and Troubleshoot use Chrome's built-in AI on your computer when it is available, and simple built-in rules when it is not. Audibly does not send this work to an online AI service.

## 5. Limited use

Audibly uses this data only to read text aloud and to help you connect your own voice provider. It is not sold, not used for advertising or credit decisions, and not passed to anyone other than the provider you chose. The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## 6. Contact

Questions: https://github.com/travissavard/Audibly/issues
