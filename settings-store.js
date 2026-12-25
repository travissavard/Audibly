// Shared by background.js, popup.html and setup.html: encrypted provider keys, one voice per provider,
// and which voices accept speed and pitch.

// --- Provider keys: AES-256-GCM, stored in chrome.storage.local as enc_<name> ---
// The AES key is created by Web Crypto as non-extractable and kept in this extension's IndexedDB.

// oldOpenaiKey: kept only until the user removes it (see leaveOpenAI). Nothing ever sends it.
const SECRET_FIELDS = ["apiKey", "customApiKey", "awsAccessKeyId", "awsSecretAccessKey", "oldOpenaiKey"];
const PROVIDER_SECRETS = {
  google: ["apiKey"],
  "openai-compat": ["customApiKey"],
  amazon: ["awsAccessKeyId", "awsSecretAccessKey"]
};
const UNREADABLE_KEY_MESSAGE =
  "Your saved key cannot be decrypted on this computer. Nothing was sent. Restart Chrome; if this stays, paste the key again in Setup and save it.";
const encName = (field) => `enc_${field}`;

function idbResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function vaultKey(create = false) {
  const opening = indexedDB.open("audibly-vault", 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore("keys");
  const db = await idbResult(opening);
  try {
    const read = () => idbResult(db.transaction("keys").objectStore("keys").get("aes"));
    const existing = await read();
    if (existing || !create) return existing || null;
    const fresh = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const tx = db.transaction("keys", "readwrite");
    const committed = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
    tx.objectStore("keys").add(fresh, "aes");
    await committed;
    return await read();
  } finally {
    db.close();
  }
}

const bytesToB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const b64ToBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function encryptSecret(field, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = new TextEncoder().encode(field);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, await vaultKey(true), new TextEncoder().encode(value));
  return { v: 1, iv: bytesToB64(iv), data: bytesToB64(data) };
}

async function decryptSecret(field, record) {
  const key = await vaultKey();
  if (!key) throw new Error("Encryption key is missing.");
  // The old OpenAI key was moved without decrypting it, so it is still bound to its first name
  const boundTo = field === "oldOpenaiKey" && record.movedFrom ? record.movedFrom : field;
  const additionalData = new TextEncoder().encode(boundTo);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64ToBytes(record.iv), additionalData }, key, b64ToBytes(record.data));
  return new TextDecoder().decode(plain);
}

// Writes the encrypted copy, reads it back and compares. Only then is a plain copy removed.
async function writeSecret(field, value) {
  const name = encName(field);
  if (!value) {
    await chrome.storage.local.remove([field, name]);
    return;
  }
  const previous = (await chrome.storage.local.get(name))[name];
  try {
    await chrome.storage.local.set({ [name]: await encryptSecret(field, value) });
    const stored = (await chrome.storage.local.get(name))[name];
    if ((await decryptSecret(field, stored)) !== value) throw new Error("Read-back did not match.");
  } catch (err) {
    if (previous) await chrome.storage.local.set({ [name]: previous });
    else await chrome.storage.local.remove(name);
    throw new Error(`Could not store the key encrypted: ${err?.message || err}`);
  }
  await chrome.storage.local.remove(field);
}

// One writer at a time across the popup, Setup and the background worker
const withVaultLock = (task) => navigator.locks.request("audibly-vault", task);

// Versions before 1.1.1 stored keys as plain text. A key that cannot be converted stays as it is and keeps working.
async function migratePlainSecrets() {
  await withVaultLock(async () => {
    const plain = await chrome.storage.local.get(SECRET_FIELDS);
    for (const field of Object.keys(plain)) {
      try {
        await writeSecret(field, plain[field]);
      } catch (err) {
        console.warn(`Audibly: ${field} was not converted yet.`, err.message);
      }
    }
  });
}

// --- One voice per provider ---
// voiceName/languageCode belong to Google, awsVoiceName/awsLanguageCode to Amazon, customVoice to the user's own server.

const GOOGLE_VOICE = /^[a-z]{2,3}-[a-z0-9]{2,4}-(standard|wavenet|neural2|studio|polyglot|news|casual|journey|chirp)/i;
const isPollyVoice = (name) => String(name || "").startsWith("polly:");

function repairVoices(data) {
  const fixed = {};
  if (data.voiceName !== undefined) {
    if (!GOOGLE_VOICE.test(data.voiceName)) {
      fixed.voiceName = "en-US-Standard-C";
      fixed.languageCode = "en-US";
    } else {
      const language = data.voiceName.split("-").slice(0, 2).join("-");
      if (data.languageCode !== language) fixed.languageCode = language;
    }
  }
  if (data.awsVoiceName !== undefined && !isPollyVoice(data.awsVoiceName)) {
    fixed.awsVoiceName = "polly:neural:Joanna";
    fixed.awsLanguageCode = "en-US";
  }
  if (data.customVoice !== undefined && (isPollyVoice(data.customVoice) || GOOGLE_VOICE.test(data.customVoice))) {
    fixed.customVoice = ""; // the user picks one in Setup
  }
  return fixed;
}

async function repairStoredVoices() {
  const fixed = repairVoices(await chrome.storage.local.get(["voiceName", "languageCode", "awsVoiceName", "customVoice"]));
  if (Object.keys(fixed).length > 0) await chrome.storage.local.set(fixed);
}

// Returns the settings with ttsProvider, voiceName and languageCode set for the provider that will speak.
function withProviderVoice(settings, override = null) {
  const provider = override?.provider || settings.ttsProvider || "google";
  const own = provider === "amazon"
    ? { voiceName: settings.awsVoiceName, languageCode: settings.awsLanguageCode }
    : provider === "openai-compat"
      ? { voiceName: settings.customVoice, languageCode: "en-US" }
      : { voiceName: settings.voiceName, languageCode: settings.languageCode };
  const wanted = override?.voiceName;
  const fits = wanted && (provider === "amazon"
    ? isPollyVoice(wanted)
    : provider === "google" ? GOOGLE_VOICE.test(wanted) : !isPollyVoice(wanted));
  return {
    ...settings,
    ttsProvider: provider,
    ...own,
    ...(fits ? { voiceName: wanted, languageCode: override.languageCode || own.languageCode } : {})
  };
}

// Pitch: Google voices except Chirp. Speed: every voice except Polly generative.
function voiceControls(provider, voiceName) {
  return {
    speed: !(provider === "amazon" && /^polly:generative:/.test(voiceName || "")),
    pitch: provider === "google" && !/chirp/i.test(voiceName || "")
  };
}

// --- Replacements for chrome.storage.local.get / set wherever keys or voices are involved ---

async function storeGet(keys) {
  const wanted = SECRET_FIELDS.filter((field) => keys.includes(field));
  const data = await chrome.storage.local.get([...keys, ...wanted.map(encName)]);
  data.secretErrors = [];
  for (const field of wanted) {
    const record = data[encName(field)];
    delete data[encName(field)];
    if (data[field]) continue;
    data[field] = "";
    if (!record) continue;
    try {
      data[field] = await decryptSecret(field, record);
    } catch {
      data.secretErrors.push(field);
    }
  }
  return Object.assign(data, repairVoices(data));
}

async function storeSet(values) {
  const rest = { ...values };
  await withVaultLock(async () => {
    for (const field of SECRET_FIELDS) {
      if (!(field in rest)) continue;
      await writeSecret(field, rest[field]);
      delete rest[field];
    }
  });
  if (Object.keys(rest).length > 0) await chrome.storage.local.set(rest);
  if (values.ttsProvider) await chrome.storage.local.remove("moveNotice"); // the user has chosen a provider
}

// --- The user's own server (OpenAI-compatible address format) ---

const cleanHost = (host) => String(host || "").toLowerCase().replace(/\.+$/, ""); // a name with dots at the end is the same server
const isOpenAIHost = (host) => /(^|\.)openai\.com$/.test(cleanHost(host));
const isValidHost = (host) => /^\[[0-9a-f:.]+\]$/.test(host)
  || (host.length <= 253 && host.split(".").every((label) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label)));

// Returns { base, origin } for an address Audibly may use, otherwise { error }.
function serverAddress(text) {
  const address = String(text || "").trim();
  if (!address) return { error: "Enter the address of your own server first, for example https://voice.example.com/v1." };
  let url;
  try {
    url = new URL(address);
  } catch {
    return { error: "This is not a complete address. Example: https://voice.example.com/v1" };
  }
  const host = cleanHost(url.hostname);
  if (isOpenAIHost(host)) return { error: "Audibly no longer uses OpenAI's own service. Enter the address of another server." };
  if (url.protocol !== "https:" && !(url.protocol === "http:" && host === "localhost")) {
    return { error: "Use an https address, or http://localhost for a server on this computer." };
  }
  if (!isValidHost(host)) return { error: "This server name is not valid. Example: https://voice.example.com/v1" };
  if (url.username || url.password || url.search || url.hash) {
    return { error: "Enter only the address, without a user name, ? or #. Example: https://voice.example.com/v1" };
  }
  const origin = `${url.protocol}//${host}${url.port ? `:${url.port}` : ""}`;
  const path = url.pathname.replace(/\/+$/, "").replace(/\/audio\/speech$/i, "");
  return { base: origin + path, origin: `${origin}/*` };
}

// Version 1.1.2 stopped using OpenAI's own service. Runs once, before anything is read or sent. Safe to repeat.
async function leaveOpenAI() {
  let left = false;
  await withVaultLock(async () => {
    const encKey = encName("customApiKey");
    const s = await chrome.storage.local.get([
      "ownServerReady", "ttsProvider", "customApiBaseUrl", "customApiKey", encKey, "customModel", "customVoice", "voiceName",
      "openaiUsage", "openaiSpendCapUsd", "serverMonthlyLimit"
    ]);
    const address = String(s.customApiBaseUrl || "").trim();
    let host = "";
    try { host = new URL(address).hostname; } catch { /* empty or incomplete */ }
    const chosen = s.ttsProvider === "openai-compat";
    const usedOpenAI = address ? isOpenAIHost(host) : !s.ownServerReady && (chosen || Boolean(s.customApiKey || s[encKey]));
    if (s.ownServerReady && !usedOpenAI) return;

    const updates = {};
    const remove = ["openaiUsage", "openaiSpendCapUsd"];
    left = usedOpenAI;
    // Before 1.1.2 a missing cap still meant $5, at $15 (or $30 for "hd" models) per million characters.
    // The same protection goes on as a character limit. Whether the guard is on or off (freeTierGuard) stays as it was.
    const usdPerChar = (/hd/i.test(s.customModel || "") ? 30 : 15) / 1_000_000;
    if ((usedOpenAI || address) && s.serverMonthlyLimit === undefined) {
      const cap = Number(s.openaiSpendCapUsd);
      updates.serverMonthlyLimit = Math.floor((cap > 0 ? cap : 5) / usdPerChar + 1e-6);
    }
    if (usedOpenAI) {
      // Move the key away unread, so it can never be sent to a server entered later
      if (s[encKey]) updates[encName("oldOpenaiKey")] = { ...s[encKey], movedFrom: "customApiKey" };
      if (s.customApiKey) updates.oldOpenaiKey = s.customApiKey;
      remove.push("customApiBaseUrl", "customApiKey", encKey, "customModel", "customVoice");
      if (chosen) {
        const keys = await storeGet([...PROVIDER_SECRETS.google, ...PROVIDER_SECRETS.amazon]);
        const to = keys.apiKey ? "google" : keys.awsAccessKeyId && keys.awsSecretAccessKey ? "amazon" : "setup";
        updates.ttsProvider = to === "amazon" ? "amazon" : "google";
        updates.moveNotice = { to };
      }
    } else if (address) {
      // An own server keeps everything, also what older versions used without storing it
      if (!s.customModel) updates.customModel = "tts-1";
      const isServerVoice = (name) => Boolean(name) && !isPollyVoice(name) && !GOOGLE_VOICE.test(name);
      // 1.0.1 (which had no usage counter) saved a voice picked in the popup as voiceName only, and sent that one
      const pickedIn101 = chosen && !s.openaiUsage && s.openaiSpendCapUsd === undefined && isServerVoice(s.voiceName);
      if (pickedIn101) updates.customVoice = s.voiceName;
      else if (!isServerVoice(s.customVoice)) updates.customVoice = "nova";
      if (s.openaiUsage) {
        // Count at least as many characters as the old guard had already charged against the cap
        const charged = Math.round((Number(s.openaiUsage.estimatedUsd) || 0) / usdPerChar);
        updates.serverUsage = { month: s.openaiUsage.month, chars: Math.max(Number(s.openaiUsage.chars) || 0, charged) };
      }
    }
    if (Object.keys(updates).length > 0) await chrome.storage.local.set(updates);
    await chrome.storage.local.remove(remove);
    await chrome.storage.local.set({ ownServerReady: true });
  });
  if (left) await chrome.permissions.remove({ origins: ["https://api.openai.com/*"] }).catch(() => {});
}

function moveMessage(to) {
  const why = "OpenAI's speech models shut down on January 6, 2027, so Audibly no longer uses OpenAI. ";
  if (to === "google") return `${why}Audibly will read with your Google Cloud key instead.`;
  if (to === "amazon") return `${why}Audibly will read with your Amazon Polly keys instead.`;
  return `${why}Connect another voice provider in Setup to go on reading.`;
}

// Fills the notice box on the popup and the Setup page, or hides it when there is nothing to say.
async function showMoveNotice(box, onKeyRemoved = () => {}) {
  const { moveNotice, ...keys } = await chrome.storage.local.get(["moveNotice", "oldOpenaiKey", encName("oldOpenaiKey")]);
  box.replaceChildren();
  box.classList.toggle("hidden", !moveNotice);
  if (!moveNotice) return;
  const button = (label, id, onClick) => {
    const el = document.createElement("button");
    el.type = "button";
    el.id = id;
    el.className = "btn small-btn soft-purple secondary";
    el.textContent = label;
    el.addEventListener("click", onClick);
    return el;
  };
  const text = document.createElement("p");
  text.textContent = moveMessage(moveNotice.to);
  const actions = document.createElement("div");
  actions.className = "actions";
  const accept = { google: "OK, use Google Cloud", amazon: "OK, use Amazon Polly" }[moveNotice.to] || "OK";
  actions.append(button(accept, "moveNoticeOk", async () => {
    await chrome.storage.local.remove("moveNotice");
    await showMoveNotice(box, onKeyRemoved);
  }));
  if (Object.keys(keys).length > 0) {
    actions.append(button("Remove my saved OpenAI key", "moveNoticeRemoveKey", async () => {
      await storeSet({ oldOpenaiKey: "" });
      await showMoveNotice(box, onKeyRemoved);
      onKeyRemoved();
    }));
  }
  box.append(text, actions);
}
