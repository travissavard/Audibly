importScripts("settings-store.js", "aws-polly.js");

// API keys live in storage.local: keep it readable by Audibly's own pages only, never by scripts running in webpages.
chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
// Settings are read only after this has finished (see getSettings)
const settingsUpgraded = leaveOpenAI()
  .then(migratePlainSecrets)
  .then(repairStoredVoices)
  .catch((err) => console.warn("Audibly: updating the settings will be tried again.", err?.message));

const DEFAULT_SETTINGS = {
  apiKey: "",
  ttsProvider: "google", // "google" | "amazon" | "openai-compat" (the user's own server)
  customApiBaseUrl: "", // the user's own server: no default address, model or voice
  customApiKey: "",
  customModel: "",
  customVoice: "",
  serverMonthlyLimit: 0, // characters, 0 = no limit
  awsAccessKeyId: "",
  awsSecretAccessKey: "",
  awsRegion: "us-east-1",
  awsVoiceName: "polly:neural:Joanna",
  awsLanguageCode: "en-US",
  voiceName: "en-US-Standard-C",
  languageCode: "en-US",
  speakingRate: 1.0,
  pitch: 0.0,
  freeTierGuard: true,
  autoSendContextMenu: true,
  autoPolishBeforeRead: false,
  showOverlay: true,
  dimOverlayOnBrowse: true,
  theme: "light" // light | dark
};

// Remote adaptive free-tier limits config (checked at most once per 24h; safe built-in defaults if offline)
const FREE_TIER_LIMITS_URL = "https://raw.githubusercontent.com/travissavard/Audibly/main/free-tier-limits.json";
const SYNC_TTL_MS = 24 * 60 * 60 * 1000;

const DEFAULT_FREE_TIER_CONFIG = {
  standardLimit: 4_000_000,
  neuralLimit: 1_000_000,
  safeCapRatio: 0.95,
  standardRatePerMillion: 4.0,
  neuralRatePerMillion: 16.0,
  updated: "2026-12-06"
};

async function getEffectiveFreeTierConfig() {
  const { freeTierLimits } = await chrome.storage.local.get("freeTierLimits");
  if (freeTierLimits && Number(freeTierLimits.standardLimit) > 0 && Number(freeTierLimits.neuralLimit) > 0) {
    return {
      standardLimit: Number(freeTierLimits.standardLimit),
      neuralLimit: Number(freeTierLimits.neuralLimit),
      safeCapRatio: Number(freeTierLimits.safeCapRatio) || 0.95,
      standardRatePerMillion: Number(freeTierLimits.standardRatePerMillion) || 4.0,
      neuralRatePerMillion: Number(freeTierLimits.neuralRatePerMillion) || 16.0,
      updated: freeTierLimits.updated || DEFAULT_FREE_TIER_CONFIG.updated
    };
  }
  return DEFAULT_FREE_TIER_CONFIG;
}

async function syncFreeTierLimits(force = false) {
  try {
    // Every attempt counts, so a failed download is not repeated before the next day
    const { freeTierLimitsTriedAt } = await chrome.storage.local.get("freeTierLimitsTriedAt");
    if (!force && freeTierLimitsTriedAt && (Date.now() - freeTierLimitsTriedAt) < SYNC_TTL_MS) {
      return await getEffectiveFreeTierConfig();
    }
    await chrome.storage.local.set({ freeTierLimitsTriedAt: Date.now() });
    const res = await fetch(FREE_TIER_LIMITS_URL, { cache: "no-store" });
    if (!res.ok) return await getEffectiveFreeTierConfig();
    const json = await res.json();
    const g = json?.google;
    if (g && Number(g.standardLimit) > 0 && Number(g.neuralLimit) > 0) {
      const normalized = {
        standardLimit: Number(g.standardLimit),
        neuralLimit: Number(g.neuralLimit),
        safeCapRatio: Math.min(0.99, Math.max(0.5, Number(g.safeCapRatio) || 0.95)),
        standardRatePerMillion: Number(g.standardRatePerMillion) || 4.0,
        neuralRatePerMillion: Number(g.neuralRatePerMillion) || 16.0,
        updated: json.updated || DEFAULT_FREE_TIER_CONFIG.updated
      };
      await chrome.storage.local.set({ freeTierLimits: normalized });
      return normalized;
    }
  } catch {
    // Offline or blocked: fall back silently to built-in defaults
  }
  return await getEffectiveFreeTierConfig();
}

function formatShortCap(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(num % 1_000_000 === 0 ? 0 : 1)}M`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K`;
  return String(num);
}

async function computeSelectionCost(charCount, settings) {
  const provider = settings.ttsProvider || "google";
  if (provider === "openai-compat") {
    // Audibly does not know what an own server costs, so it shows the size only
    return {
      tierLabel: "Own server",
      chars: charCount,
      tokens: Math.max(1, Math.round(charCount / 4)),
      pctOfMonthly: 0,
      remainingBefore: 0,
      remainingAfter: 0,
      limit: 0,
      used: 0,
      estimatedUsd: 0
    };
  }

  if (provider === "amazon") {
    const month = getCurrentMonthKey();
    const { awsUsage } = await chrome.storage.local.get("awsUsage");
    const current = awsUsage && awsUsage.month === month
      ? awsUsage
      : { month, standardChars: 0, neuralChars: 0, generativeChars: 0 };
    const { engine } = parsePollyVoiceSpec(settings.voiceName);
    const limit = engine === "standard" ? 5_000_000 : (engine === "generative" ? 100_000 : 1_000_000);
    const rate = engine === "standard" ? 4.0 : (engine === "generative" ? 30.0 : 16.0);
    const used = engine === "standard"
      ? (current.standardChars || 0)
      : (engine === "generative" ? (current.generativeChars || 0) : (current.neuralChars || 0));
    const overageChars = Math.max(0, (used + charCount) - limit);
    return {
      tierLabel: `Amazon Polly ${engine.charAt(0).toUpperCase() + engine.slice(1)} (${formatShortCap(limit)}/mo)`,
      chars: charCount,
      tokens: Math.max(1, Math.round(charCount / 4)),
      pctOfMonthly: (charCount / limit) * 100,
      remainingBefore: Math.max(0, limit - used),
      remainingAfter: Math.max(0, limit - (used + charCount)),
      limit,
      used,
      estimatedUsd: overageChars > 0 ? (overageChars / 1_000_000) * rate : 0
    };
  }

  const cfg = await getEffectiveFreeTierConfig();
  const month = getCurrentMonthKey();
  const { usage } = await chrome.storage.local.get("usage");
  const current = usage && usage.month === month
    ? usage
    : { month, standardChars: 0, neuralChars: 0 };

  const tier = getVoiceTier(settings.voiceName);
  const limit = tier === "standard" ? cfg.standardLimit : cfg.neuralLimit;
  // Published Google rates: Standard and WaveNet $4, Neural2 $16, Chirp 3: HD $30 per 1M characters
  const rate = tier === "standard" || /wavenet/i.test(settings.voiceName)
    ? cfg.standardRatePerMillion
    : (/chirp/i.test(settings.voiceName) ? 30.0 : cfg.neuralRatePerMillion);
  const used = tier === "standard" ? current.standardChars : current.neuralChars;
  const remainingBefore = Math.max(0, limit - used);
  const remainingAfter = Math.max(0, limit - (used + charCount));
  const pctOfMonthly = (charCount / limit) * 100;
  const overageChars = Math.max(0, (used + charCount) - limit);
  const estimatedUsd = overageChars > 0
    ? (overageChars / 1_000_000) * rate
    : 0;

  return {
    tierLabel: tier === "standard"
      ? `Standard (${formatShortCap(cfg.standardLimit)}/mo)`
      : `Neural2/WaveNet/Chirp3 (${formatShortCap(cfg.neuralLimit)}/mo)`,
    chars: charCount,
    tokens: Math.max(1, Math.round(charCount / 4)),
    pctOfMonthly,
    remainingBefore,
    remainingAfter,
    limit,
    used,
    estimatedUsd
  };
}

const TTS_BASE_URL = "https://texttospeech.googleapis.com/v1";

let playback = {
  sessionId: 0,
  status: "idle", // idle | loading | playing | paused | error
  chunks: [],
  chunkIndex: 0,
  preview: "",
  error: "",
  voiceOverride: null,
  activeTabId: null,
  progress: 0,
  totalTokens: 0
};

// --- Context Menus & Lifecycle ---

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "audibly-revise-read-selection",
      title: "Revise and read selection",
      contexts: ["selection"]
    });
    chrome.contextMenus.create({
      id: "audibly-read-selection",
      title: "Read selection",
      contexts: ["selection"]
    });
    chrome.contextMenus.create({
      id: "audibly-revise-read-page",
      title: "Revise and read page",
      contexts: ["page"]
    });
    chrome.contextMenus.create({
      id: "audibly-read-page",
      title: "Read page",
      contexts: ["page"]
    });
    chrome.contextMenus.create({
      id: "audibly-stop",
      title: "Stop reading (Audibly)",
      contexts: ["all"],
      visible: false
    });
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  setupContextMenus();
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") });
  }
  if (details.reason === "update") {
    // Versions up to 1.1.2 could be allowed to use Google Cloud Console. Chrome does not take that back by itself.
    chrome.permissions.remove({ origins: ["https://console.cloud.google.com/*"] }).catch(() => {});
  }
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
});

// --- Storage & Usage Tracking ---

async function getSettings() {
  await settingsUpgraded;
  const data = await storeGet(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...data };
}

function getCurrentMonthKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function getVoiceTier(voiceName) {
  if (!voiceName) return "standard";
  const lower = voiceName.toLowerCase();
  if (lower.includes("standard")) return "standard";
  return "neural";
}

async function recordUsage(charCount, voiceName) {
  const month = getCurrentMonthKey();
  const { usage } = await chrome.storage.local.get("usage");
  const current = usage && usage.month === month
    ? usage
    : { month, standardChars: 0, neuralChars: 0 };

  if (getVoiceTier(voiceName) === "standard") {
    current.standardChars += charCount;
  } else {
    current.neuralChars += charCount;
  }
  await chrome.storage.local.set({ usage: current });
}

// --- Text Chunking (Google TTS 5,000-byte limit per request) ---

function splitIntoChunks(rawText, maxBytes = 4200) {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const encoder = new TextEncoder();
  const byteLen = (s) => encoder.encode(s).length;

  // Split into sentence-like segments first
  const sentences = cleaned.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [cleaned];
  const chunks = [];
  let current = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (byteLen(trimmed) > maxBytes) {
      // Flush current buffer, then split long sentence by words
      if (current) {
        chunks.push(current.trim());
        current = "";
      }
      const words = trimmed.split(/\s+/);
      let wordBuf = "";
      for (const word of words) {
        const candidate = wordBuf ? `${wordBuf} ${word}` : word;
        if (byteLen(candidate) > maxBytes) {
          if (wordBuf) chunks.push(wordBuf);
          wordBuf = word;
        } else {
          wordBuf = candidate;
        }
      }
      if (wordBuf) current = wordBuf;
      continue;
    }

    const candidate = current ? `${current} ${trimmed}` : trimmed;
    if (byteLen(candidate) > maxBytes) {
      chunks.push(current.trim());
      current = trimmed;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

// --- Offscreen Document Management ---

let creatingOffscreen = null;

async function ensureOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL("offscreen.html");
  const existing = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [offscreenUrl]
  });
  if (existing.length > 0) return;

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["AUDIO_PLAYBACK"],
    justification: "Play the synthesized speech audio."
  });

  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}

async function sendOffscreen(payload) {
  await ensureOffscreenDocument();
  return chrome.runtime.sendMessage({ target: "offscreen", ...payload });
}

// --- Badge & State Broadcast ---

async function syncPlayerOverlay(state) {
  const tabId = playback.activeTabId;
  if (!tabId) return false;
  try {
    const settings = await getSettings();
    if (settings.showOverlay === false && state.status !== "staged") return false;
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["player-overlay.js"]
    });
    await chrome.tabs.sendMessage(tabId, {
      type: "AUDIBLY_PLAYER_UPDATE",
      state: {
        ...state,
        dimOverlayOnBrowse: settings.dimOverlayOnBrowse !== false,
        theme: settings.theme || "light"
      }
    });
    return true;
  } catch {
    // Ignore protected pages (chrome://, Chrome Web Store, or closed tabs)
    return false;
  }
}

function updateUIState() {
  const isActive = playback.status === "loading" || playback.status === "playing" || playback.status === "paused";
  chrome.contextMenus.update("audibly-stop", { visible: isActive }, () => {
    void chrome.runtime.lastError;
  });

  if (playback.status === "loading") {
    chrome.action.setBadgeText({ text: "..." });
    chrome.action.setBadgeBackgroundColor({ color: "#2563eb" });
  } else if (playback.status === "playing") {
    chrome.action.setBadgeText({ text: "▶" });
    chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
  } else if (playback.status === "paused") {
    chrome.action.setBadgeText({ text: "❚❚" });
    chrome.action.setBadgeBackgroundColor({ color: "#d97706" });
  } else if (playback.status === "error") {
    chrome.action.setBadgeText({ text: "!" });
    chrome.action.setBadgeBackgroundColor({ color: "#dc2626" });
  } else {
    chrome.action.setBadgeText({ text: "" });
  }

  const publicState = getPublicState();
  chrome.runtime.sendMessage({
    type: "PLAYBACK_STATE",
    state: publicState
  }).catch(() => {});

  syncPlayerOverlay(publicState);
}

function getPublicState() {
  return {
    status: playback.status,
    chunkIndex: playback.chunkIndex,
    totalChunks: playback.chunks.length,
    preview: playback.preview,
    error: playback.error,
    progress: playback.progress,
    isSample: Boolean(playback.isSample),
    totalTokens: playback.totalTokens,
    costEstimate: playback.costEstimate || null
  };
}

// --- Google Cloud TTS API ---

function formatGoogleApiError(status, body) {
  const msg = body?.error?.message || `HTTP ${status}`;
  if (status === 400 && msg.toLowerCase().includes("api key")) {
    return "Invalid API key. Double-check your key in Setup.";
  }
  if (status === 403) {
    if (msg.toLowerCase().includes("billing")) {
      return "Google Cloud requires a billing account linked to your project to use the free tier.";
    }
    if (msg.toLowerCase().includes("not been used") || msg.toLowerCase().includes("disabled")) {
      return "Cloud Text-to-Speech API is not enabled on this project yet. Enable it in Setup Step 2.";
    }
    return `Access denied (403): ${msg}`;
  }
  if (status === 429) {
    return "Rate limit or quota exceeded on your Google Cloud project.";
  }
  return msg;
}

async function checkFreeTierGuard(charCount, settings) {
  if (!settings.freeTierGuard || settings.ttsProvider === "openai-compat") return;
  const cfg = await getEffectiveFreeTierConfig();
  const month = getCurrentMonthKey();
  const { usage } = await chrome.storage.local.get("usage");
  const current = usage && usage.month === month
    ? usage
    : { month, standardChars: 0, neuralChars: 0 };

  const tier = getVoiceTier(settings.voiceName);
  const used = tier === "standard" ? current.standardChars : current.neuralChars;
  const limit = tier === "standard" ? cfg.standardLimit : cfg.neuralLimit;
  const cap = Math.floor(limit * cfg.safeCapRatio);

  if (used + charCount > cap) {
    const tierLabel = tier === "standard"
      ? `Standard (${formatShortCap(cfg.standardLimit)}/mo)`
      : `Neural2/WaveNet/Chirp3 (${formatShortCap(cfg.neuralLimit)}/mo)`;
    throw new Error(
      `Free-Tier Guard stopped this request to prevent paid charges: you are near the monthly free limit for ${tierLabel} voices. Switch voice tier or wait until next month.`
    );
  }
}

async function blobToBase64Audio(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || "");
      const idx = dataUrl.indexOf(",");
      if (idx === -1) {
        reject(new Error("Could not encode audio stream."));
        return;
      }
      resolve(dataUrl.slice(idx + 1));
    };
    reader.onerror = () => reject(new Error("Failed reading audio blob."));
    reader.readAsDataURL(blob);
  });
}

async function synthesizeServerChunk(text, settings) {
  const address = serverAddress(settings.customApiBaseUrl);
  if (address.error) throw new Error(address.error);
  const headers = { "Content-Type": "application/json" };
  const key = (settings.customApiKey || "").trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  const model = (settings.customModel || "").trim();

  const response = await fetch(`${address.base}/audio/speech`, {
    method: "POST",
    headers,
    redirect: "error", // only the server the user allowed may receive the text
    body: JSON.stringify({
      ...(model ? { model } : {}),
      input: text,
      voice: (settings.voiceName || "").trim(),
      response_format: "mp3",
      speed: Math.min(4.0, Math.max(0.25, Number(settings.speakingRate) || 1.0))
    })
  }).catch(() => {
    throw new Error("Your server could not be reached, or it tried to redirect to another address.");
  });

  if (!response.ok) {
    const answer = await response.text().catch(() => "");
    let detail = answer.slice(0, 160);
    try {
      const json = JSON.parse(answer);
      detail = json?.error?.message || json?.detail || detail;
    } catch {
      // Not JSON: use the text itself
    }
    throw new Error(`Your server answered with an error (HTTP ${response.status})${detail ? `: ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 160)}` : "."}`);
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error("Your server returned empty audio.");
  }
  return await blobToBase64Audio(blob);
}

async function recordAmazonUsage(charCount, voiceSpec) {
  const month = getCurrentMonthKey();
  const { awsUsage } = await chrome.storage.local.get("awsUsage");
  const current = awsUsage && awsUsage.month === month
    ? awsUsage
    : { month, standardChars: 0, neuralChars: 0, generativeChars: 0 };
  const { engine } = parsePollyVoiceSpec(voiceSpec);
  if (engine === "standard") current.standardChars += charCount;
  else if (engine === "generative") current.generativeChars += charCount;
  else current.neuralChars += charCount;
  await chrome.storage.local.set({ awsUsage: current });
}

async function getServerUsage() {
  const month = getCurrentMonthKey();
  const { serverUsage } = await chrome.storage.local.get("serverUsage");
  return serverUsage?.month === month ? serverUsage : { month, chars: 0 };
}

async function recordServerUsage(charCount) {
  const current = await getServerUsage();
  await chrome.storage.local.set({ serverUsage: { ...current, chars: current.chars + charCount } });
}

async function checkProviderGuard(charCount, settings) {
  if (!settings.freeTierGuard) return;
  const provider = settings.ttsProvider || "google";

  if (provider === "amazon") {
    const month = getCurrentMonthKey();
    const { awsUsage } = await chrome.storage.local.get("awsUsage");
    const current = awsUsage && awsUsage.month === month
      ? awsUsage
      : { month, standardChars: 0, neuralChars: 0, generativeChars: 0 };
    const { engine } = parsePollyVoiceSpec(settings.voiceName || settings.awsVoiceName);
    const limit = engine === "standard" ? 5_000_000 : (engine === "generative" ? 100_000 : 1_000_000);
    const used = engine === "standard"
      ? (current.standardChars || 0)
      : (engine === "generative" ? (current.generativeChars || 0) : (current.neuralChars || 0));
    if (used + charCount > Math.floor(limit * 0.95)) {
      throw new Error(
        `Free-Tier Guard stopped this request: you are near the monthly AWS Polly ${engine} free-tier allowance (${formatShortCap(limit)}/mo). Switch engine or disable Guard in Settings.`
      );
    }
    return;
  }

  if (provider === "openai-compat") {
    const limit = Number(settings.serverMonthlyLimit) || 0;
    if (limit > 0 && (await getServerUsage()).chars + charCount > limit) {
      throw new Error(`Usage guard stopped this request: it would pass your limit of ${limit.toLocaleString("en-US")} characters a month for your own server. You can change the limit in Setup.`);
    }
    return;
  }

  await checkFreeTierGuard(charCount, settings);
}

async function synthesizeChunk(text, settings) {
  const provider = settings.ttsProvider || "google";
  await checkProviderGuard(text.length, settings);

  if (provider === "openai-compat") {
    const audio = await synthesizeServerChunk(text, settings);
    await recordServerUsage(text.length);
    return audio;
  }

  if (provider === "amazon") {
    const audio = await synthesizeAmazonPollyChunk(text, settings);
    await recordAmazonUsage(text.length, settings.voiceName || settings.awsVoiceName);
    return audio;
  }

  const url = `${TTS_BASE_URL}/text:synthesize?key=${encodeURIComponent(settings.apiKey.trim())}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode: settings.languageCode,
        name: settings.voiceName
      },
      audioConfig: {
        audioEncoding: "MP3",
        speakingRate: Number(settings.speakingRate) || 1.0,
        ...(voiceControls("google", settings.voiceName).pitch ? { pitch: Number(settings.pitch) || 0.0 } : {})
      }
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(formatGoogleApiError(response.status, data));
  }
  if (!data.audioContent) {
    throw new Error("Google TTS returned no audio content.");
  }

  await recordUsage(text.length, settings.voiceName);
  return data.audioContent;
}

function classifyLiveGoogleVoiceTier(voiceName) {
  const lower = (voiceName || "").toLowerCase();
  if (lower.includes("-standard-")) return "standard";
  if (lower.includes("-wavenet-") || lower.includes("-neural2-") || /-chirp\d*-hd-/.test(lower) || lower.includes("-chirp")) {
    return "neural";
  }
  return null;
}

async function syncLiveGoogleVoices(force = false) {
  const settings = await getSettings();
  const key = (settings.apiKey || "").trim();
  if (!key) return { ok: false, error: "No API key configured." };

  const { cachedFreeVoices, voicesSyncedAt } = await chrome.storage.local.get(["cachedFreeVoices", "voicesSyncedAt"]);
  if (!force && Array.isArray(cachedFreeVoices) && cachedFreeVoices.length > 0 && voicesSyncedAt && (Date.now() - voicesSyncedAt) < SYNC_TTL_MS) {
    return { ok: true, voices: cachedFreeVoices, fromCache: true };
  }

  const check = await validateApiKey(key);
  if (!check.ok || !Array.isArray(check.voices)) {
    return { ok: false, error: check.error || "Failed to fetch live voices." };
  }

  const liveMap = new Map();
  for (const v of check.voices) {
    const tier = classifyLiveGoogleVoiceTier(v.name);
    if (!tier) continue;
    const langs = Array.isArray(v.languageCodes) && v.languageCodes.length > 0
      ? v.languageCodes
      : [v.name.split("-").slice(0, 2).join("-")];
    const primaryLang = langs[0];
    if (!/^en-/i.test(primaryLang)) continue;
    const gender = v.ssmlGender
      ? v.ssmlGender.charAt(0).toUpperCase() + v.ssmlGender.slice(1).toLowerCase()
      : "";
    liveMap.set(v.name, {
      languageCode: primaryLang,
      name: v.name,
      gender,
      tier
    });
  }

  if (liveMap.size === 0) {
    return { ok: false, error: "No English free-tier voices returned by Google." };
  }

  const liveVoices = Array.from(liveMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  const updates = {
    cachedFreeVoices: liveVoices,
    voicesSyncedAt: Date.now()
  };

  // If the user's saved voice was retired/removed by Google, gracefully migrate to a valid live voice
  if (!liveMap.has(settings.voiceName)) {
    const replacement =
      liveVoices.find((v) => v.languageCode === settings.languageCode && v.tier === getVoiceTier(settings.voiceName)) ||
      liveVoices.find((v) => v.languageCode === settings.languageCode) ||
      liveVoices[0];
    if (replacement) {
      updates.languageCode = replacement.languageCode;
      updates.voiceName = replacement.name;
    }
  }

  await chrome.storage.local.set(updates);
  return { ok: true, voices: liveVoices, migratedTo: updates.voiceName || null };
}

async function validateApiKey(apiKey) {
  const trimmed = (apiKey || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Please enter an API key." };
  }
  try {
    const url = `${TTS_BASE_URL}/voices?key=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, { cache: "no-store" }); // the address contains the key: keep it out of the disk cache
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, error: formatGoogleApiError(response.status, data) };
    }
    const voices = Array.isArray(data.voices) ? data.voices : [];
    return { ok: true, voiceCount: voices.length, voices };
  } catch (err) {
    return { ok: false, error: `Network error: ${err.message}` };
  }
}

// --- Playback Orchestration ---

async function stopPlayback() {
  playback.sessionId += 1;
  playback.status = "idle";
  playback.chunks = [];
  playback.chunkIndex = 0;
  playback.preview = "";
  playback.error = "";
  playback.voiceOverride = null;
  try {
    await sendOffscreen({ action: "stop" });
  } catch {
    // Offscreen may not exist yet
  }
  updateUIState();
}

// Asks the user's server for its models and voices. Many servers offer only one of the two lists, or none.
async function checkServer(apiKey, addressText) {
  const address = serverAddress(addressText);
  if (address.error) return { ok: false, error: address.error };
  if (!(await chrome.permissions.contains({ origins: [address.origin] }))) return { ok: false, error: SERVER_ACCESS_MESSAGE };
  const key = (apiKey || "").trim();
  const get = (path) => fetch(`${address.base}${path}`, {
    headers: key ? { Authorization: `Bearer ${key}` } : {},
    redirect: "error",
    cache: "no-store"
  });
  const names = (list) => [...new Set((Array.isArray(list) ? list : [])
    .map((item) => (typeof item === "string" ? item : item?.id || item?.voice_id || item?.name))
    .filter((name) => typeof name === "string" && name && name.length <= 100))].slice(0, 500);
  try {
    const res = await get("/models");
    if (res.status === 401 || res.status === 403) return { ok: false, error: key ? "Your server refused this key." : "Your server asks for a key." };
    if (!res.ok && ![404, 405, 501].includes(res.status)) return { ok: false, error: `Your server answered with HTTP ${res.status}.` };
    const models = res.ok ? await res.json().catch(() => ({})) : {};
    const listed = await get("/audio/voices").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return { ok: true, models: names(models?.data || models?.models), voices: names(listed?.voices || listed?.data || listed) };
  } catch {
    return { ok: false, error: `${address.base} could not be reached, or it tried to redirect to another address.` };
  }
}

async function syncServerVoices() {
  const settings = await getSettings();
  const check = await checkServer(settings.customApiKey, settings.customApiBaseUrl);
  if (!check.ok) return check;
  await chrome.storage.local.set({ cachedServerVoices: check.voices, cachedServerModels: check.models });
  return { ok: true, voices: check.voices };
}

async function syncLiveAmazonVoices(force = false) {
  const settings = await getSettings();
  if (!(settings.awsAccessKeyId || "").trim() || !(settings.awsSecretAccessKey || "").trim()) {
    return { ok: false, error: "No AWS Polly credentials configured." };
  }
  const { cachedAmazonVoices, amazonVoicesSyncedAt } = await chrome.storage.local.get(["cachedAmazonVoices", "amazonVoicesSyncedAt"]);
  if (!force && Array.isArray(cachedAmazonVoices) && cachedAmazonVoices.length > 0 && amazonVoicesSyncedAt && (Date.now() - amazonVoicesSyncedAt) < SYNC_TTL_MS) {
    return { ok: true, voices: cachedAmazonVoices, fromCache: true };
  }
  const check = await validateAmazonPollyKeys(settings.awsAccessKeyId, settings.awsSecretAccessKey, settings.awsRegion);
  if (!check.ok || !Array.isArray(check.voices)) {
    return { ok: false, error: check.error || "Failed to fetch Amazon Polly voices." };
  }
  const results = [];
  for (const v of check.voices) {
    const lang = v.LanguageCode || "";
    if (!/^en-/i.test(lang)) continue;
    const engines = Array.isArray(v.SupportedEngines) ? v.SupportedEngines : ["standard"];
    for (const eng of ["generative", "neural", "standard"]) {
      if (!engines.includes(eng)) continue;
      results.push({
        languageCode: lang,
        name: `polly:${eng}:${v.Id}`,
        voiceId: v.Id,
        engine: eng,
        gender: v.Gender || "",
        tier: eng,
        provider: "amazon"
      });
    }
  }
  if (results.length === 0) return { ok: false, error: "No English Polly voices returned." };
  results.sort((a, b) => a.voiceId.localeCompare(b.voiceId) || a.engine.localeCompare(b.engine));
  await chrome.storage.local.set({ cachedAmazonVoices: results, amazonVoicesSyncedAt: Date.now() });
  return { ok: true, voices: results };
}

async function playCurrentChunk(sessionId) {
  if (sessionId !== playback.sessionId) return;

  if (playback.chunkIndex >= playback.chunks.length) {
    await stopPlayback();
    return;
  }

  const chunk = playback.chunks[playback.chunkIndex];
  playback.status = "loading";
  playback.preview = playback.isSample
    ? chunk
    : (chunk.slice(0, 110) + (chunk.length > 110 ? "…" : ""));
  playback.error = "";
  updateUIState();

  try {
    const settings = await getSettings();
    const activeProvider = playback.voiceOverride?.provider || settings.ttsProvider || "google";
    if (activeProvider === "google" && !settings.apiKey.trim()) {
      throw new Error("No Google Cloud API key configured.");
    }
    if (activeProvider === "amazon" && (!(settings.awsAccessKeyId || "").trim() || !(settings.awsSecretAccessKey || "").trim())) {
      throw new Error("No Amazon Polly AWS keys configured.");
    }

    const effectiveSettings = withProviderVoice(settings, playback.voiceOverride);

    const audioContent = await synthesizeChunk(chunk, effectiveSettings);
    if (sessionId !== playback.sessionId) return;

    const res = await sendOffscreen({
      action: "play",
      audioContent,
      sessionId
    });

    if (sessionId !== playback.sessionId) return;

    if (!res?.ok) {
      throw new Error(res?.error || "Failed to play audio.");
    }

    playback.status = "playing";
    updateUIState();
  } catch (err) {
    if (sessionId !== playback.sessionId) return;
    playback.status = "error";
    playback.error = err.message || "Unknown error occurred.";
    updateUIState();
  }
}

const SERVER_ACCESS_MESSAGE = "Chrome does not allow Audibly to use this server yet. Open Setup and press Connect & Save.";

// Opens Setup and returns an error object when text cannot be sent to the chosen provider yet; otherwise returns null.
// mayOpenSetup is false when nobody clicked (hovering over a voice): then it only returns the error.
async function requireReadyProvider(settings, provider, mayOpenSetup = true) {
  const openSetup = (query) => {
    if (mayOpenSetup) chrome.tabs.create({ url: chrome.runtime.getURL(`setup.html${query}`) });
  };
  const { apiTermsAcknowledged } = await chrome.storage.local.get("apiTermsAcknowledged");
  if (!apiTermsAcknowledged) {
    openSetup("");
    return { ok: false, error: "Please read and accept the data notice on the Setup page first." };
  }
  const setupTab = provider === "openai-compat" ? "server" : provider;
  const sendToSetup = (error) => {
    openSetup(`?provider=${setupTab}`);
    return { ok: false, error };
  };
  // After the move away from OpenAI, the user agrees once before text goes to another company
  const { moveNotice } = await chrome.storage.local.get("moveNotice");
  if (moveNotice?.to === provider) return sendToSetup(`${moveMessage(moveNotice.to)} Press OK in Setup first.`);
  if (settings.secretErrors?.some((field) => PROVIDER_SECRETS[provider]?.includes(field))) return sendToSetup(UNREADABLE_KEY_MESSAGE);
  if (provider === "google" && !settings.apiKey.trim()) {
    openSetup("?notice=missing_key");
    return { ok: false, error: "Google Cloud API key not set. Add it in Setup." };
  }
  if (provider === "openai-compat") {
    const address = serverAddress(settings.customApiBaseUrl);
    if (address.error) return sendToSetup(address.error);
    if (!settings.customVoice) return sendToSetup("Choose a voice for your own server in Setup first.");
    if (!(await chrome.permissions.contains({ origins: [address.origin] }))) return sendToSetup(SERVER_ACCESS_MESSAGE);
  }
  if (provider === "amazon" && (!(settings.awsAccessKeyId || "").trim() || !(settings.awsSecretAccessKey || "").trim())) {
    openSetup("?provider=amazon");
    return { ok: false, error: "Amazon Polly keys not set yet. Add them in Setup." };
  }
  return null;
}

async function startReading(text, voiceOverride = null, tabId = null, skipAutoPolish = false, isSample = false, mayOpenSetup = true) {
  const settings = await getSettings();
  const provider = voiceOverride?.provider || settings.ttsProvider || "google";
  const notReady = await requireReadyProvider(settings, provider, mayOpenSetup);
  if (notReady) return notReady;

  let effectiveText = text || "";
  if (settings.autoPolishBeforeRead && !skipAutoPolish && !voiceOverride && !isSample) {
    const polished = await polishTextForSpeech(effectiveText);
    if (polished?.ok && polished.text) {
      effectiveText = polished.text;
    }
  }

  const chunks = splitIntoChunks(effectiveText);
  if (chunks.length === 0) {
    playback.status = "error";
    playback.error = "No readable text found.";
    updateUIState();
    return { ok: false, error: playback.error };
  }

  await stopPlayback();
  const sessionId = ++playback.sessionId;
  playback.chunks = chunks;
  playback.chunkIndex = 0;
  playback.voiceOverride = voiceOverride || null;
  playback.activeTabId = tabId || null;
  playback.isSample = Boolean(isSample);
  const totalChars = chunks.reduce((sum, c) => sum + c.length, 0);
  playback.totalTokens = Math.max(1, Math.round(totalChars / 4));
  playback.costEstimate = await computeSelectionCost(totalChars, withProviderVoice(settings, voiceOverride));

  playCurrentChunk(sessionId);
  return { ok: true };
}

// --- Page Text Extraction ---

async function extractTextFromTab(tabId, selectionOnly) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: (onlySelection) => {
      const selected = window.getSelection ? window.getSelection().toString().trim() : "";
      if (onlySelection) return selected;
      if (selected) return selected;

      const mainEl = document.querySelector("article, main, [role='main']") || document.body;
      return (mainEl?.innerText || "").trim();
    },
    args: [selectionOnly]
  });
  return results?.[0]?.result || "";
}

// --- Speech-Friendly Text Polishing (Chrome Built-in AI / Gemini Nano + Rule Fallback) ---

function basicSpeechNormalize(rawText) {
  let s = (rawText || "").replace(/\s+/g, " ").trim();
  const replacements = [
    [/\bDr\./g, "Doctor"],
    [/\bMr\./g, "Mister"],
    [/\bMrs\./g, "Missus"],
    [/\bMs\./g, "Miz"],
    [/\bProf\./g, "Professor"],
    [/\bSt\./g, "Saint"],
    [/\bvs\./gi, "versus"],
    [/\bapprox\./gi, "approximately"],
    [/\be\.g\.,?/gi, "for example,"],
    [/\bi\.e\.,?/gi, "that is,"],
    [/\betc\./gi, "and so on"],
    [/\bw\/o\b/gi, "without"],
    [/\bw\//gi, "with "],
    [/\b(\d+(?:\.\d+)?)%/g, "$1 percent"],
    [/\$(\d[\d,]*(?:\.\d+)?)\b/g, "$1 dollars"],
    [/\s&\s/g, " and "],
    [/\b(\d+)\s*km\/h\b/gi, "$1 kilometers per hour"],
    [/\b(\d+)\s*mph\b/gi, "$1 miles per hour"],
    [/\b(\d+)\s*hrs?\b/gi, "$1 hours"],
    [/\b(\d+)\s*mins?\b/gi, "$1 minutes"],
    [/\b(\d+)\s*secs?\b/gi, "$1 seconds"]
  ];
  for (const [pattern, rep] of replacements) {
    s = s.replace(pattern, rep);
  }
  return s.replace(/\s+/g, " ").trim();
}

async function polishTextForSpeech(rawText) {
  const cleaned = (rawText || "").replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return { ok: false, error: "No text to polish." };
  }

  // Try Chrome Built-in AI (Gemini Nano) first for natural tone & full numerical/abbreviation expansion
  try {
    if (typeof LanguageModel !== "undefined") {
      const avail = await LanguageModel.availability({
        expectedInputs: [{ type: "text", languages: ["en"] }],
        expectedOutputs: [{ type: "text", languages: ["en"] }]
      });
      if (avail === "available" || avail === "readily") {
        const session = await LanguageModel.create({
          initialPrompts: [
            {
              role: "system",
              content:
                "You prepare text to be read aloud by a Text-to-Speech narrator. " +
                "Rewrite the input with natural spoken tone and punctuation while preserving the exact meaning. " +
                "Write out all abbreviations, symbols, dates, currencies, units, and numbers in natural spoken words " +
                "(for example: '$1,450' -> 'one thousand four hundred fifty dollars', '12/5/26' -> 'December fifth, twenty twenty-six', " +
                "'Dr.' -> 'Doctor', 'approx.' -> 'approximately', '14.8%' -> 'fourteen point eight percent', 'vs.' -> 'versus'). " +
                "Remove raw URLs or markdown formatting artifacts cleanly. " +
                "Return ONLY the rewritten spoken text with no commentary or quotes."
            }
          ]
        });
        try {
          // Process in safe ~2,500-char chunks so Gemini Nano stays fast and accurate
          const parts = splitIntoChunks(cleaned, 2500);
          const polishedParts = [];
          for (const part of parts) {
            const out = await session.prompt(part);
            polishedParts.push((out || part).trim());
          }
          const resultText = polishedParts.join(" ").replace(/\s+/g, " ").trim();
          if (resultText) {
            return { ok: true, text: resultText, engine: "gemini" };
          }
        } finally {
          if (typeof session.destroy === "function") session.destroy();
        }
      }
    }
  } catch {
    // Fall back cleanly to deterministic speech normalization
  }

  return {
    ok: true,
    text: basicSpeechNormalize(cleaned),
    engine: "rules"
  };
}

// --- Event Listeners ---

// Reads at once, or shows the text on the page first when "Auto-send" is off.
async function readOrReview(text, tabId, alreadyPolished = false) {
  const settings = await getSettings();
  return settings.autoSendContextMenu === false
    ? stageTextInOverlay(text, tabId, alreadyPolished)
    : startReading(text, null, tabId, alreadyPolished);
}

function reviewFailed(message) {
  playback.status = "error";
  playback.error = message;
  updateUIState();
  return { ok: false, error: message };
}

// Shows the exact text that will be sent, with its size and, for Google and Amazon, the estimated cost. Nothing is sent until ▶ is pressed.
async function stageTextInOverlay(text, tabId, alreadyPolished = false) {
  let cleaned = (text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return reviewFailed("No readable text found.");
  const settings = await getSettings();
  const notReady = await requireReadyProvider(settings, settings.ttsProvider || "google");
  if (notReady) return reviewFailed(notReady.error);

  if (settings.autoPolishBeforeRead && !alreadyPolished) {
    const polished = await polishTextForSpeech(cleaned);
    if (polished?.ok && polished.text) cleaned = polished.text;
  }

  // Stop anything still playing, so its progress messages cannot replace the text under review
  if (playback.activeTabId === tabId) playback.activeTabId = null;
  await stopPlayback();
  playback.activeTabId = tabId || null;
  const cost = await computeSelectionCost(cleaned.length, withProviderVoice(settings));
  const shown = await syncPlayerOverlay({
    status: "staged",
    stagedText: cleaned,
    preview: cleaned.slice(0, 110) + (cleaned.length > 110 ? "…" : ""),
    charCount: cleaned.length,
    totalTokens: cost.tokens,
    costEstimate: cost,
    chunkIndex: 0,
    totalChunks: 1,
    progress: 0,
    error: ""
  });
  return shown ? { ok: true, staged: true } : reviewFailed("The review player cannot open on this page, so nothing was sent.");
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "audibly-stop") {
    await stopPlayback();
    return;
  }

  if (info.menuItemId === "audibly-revise-read-selection") {
    let text = (info.selectionText || "").trim();
    if (!text && tab?.id) {
      try {
        text = await extractTextFromTab(tab.id, true);
      } catch {
        // Ignore pages where scripting is disallowed (e.g. chrome://)
      }
    }
    if (!text) return;
    playback.status = "loading";
    playback.preview = "Revising selection with Gemini…";
    playback.error = "";
    playback.activeTabId = tab?.id || null;
    updateUIState();
    const polished = await polishTextForSpeech(text);
    if (!polished.ok) {
      playback.status = "error";
      playback.error = polished.error || "Could not revise selected text.";
      updateUIState();
      return;
    }
    await readOrReview(polished.text, tab?.id || null, true);
    return;
  }

  if (info.menuItemId === "audibly-read-selection") {
    let text = (info.selectionText || "").trim();
    if (!text && tab?.id) {
      try {
        text = await extractTextFromTab(tab.id, true);
      } catch {
        // Ignore pages where scripting is disallowed (e.g. chrome://)
      }
    }
    await readOrReview(text, tab?.id || null);
    return;
  }

  if (info.menuItemId === "audibly-revise-read-page") {
    if (!tab?.id) return;
    try {
      const text = await extractTextFromTab(tab.id, false);
      if (!text) return;
      playback.status = "loading";
      playback.preview = "Revising page with Gemini…";
      playback.error = "";
      playback.activeTabId = tab.id;
      updateUIState();
      const polished = await polishTextForSpeech(text);
      if (!polished.ok) {
        playback.status = "error";
        playback.error = polished.error || "Could not revise page text.";
        updateUIState();
        return;
      }
      await readOrReview(polished.text, tab.id, true);
    } catch {
      playback.status = "error";
      playback.error = "Cannot read text from this protected browser page.";
      updateUIState();
    }
    return;
  }

  if (info.menuItemId === "audibly-read-page") {
    if (!tab?.id) return;
    try {
      const text = await extractTextFromTab(tab.id, false);
      await readOrReview(text, tab.id);
    } catch {
      playback.status = "error";
      playback.error = "Cannot read text from this protected browser page.";
      updateUIState();
    }
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target === "offscreen") return;

  if (msg?.type === "OFFSCREEN_PROGRESS") {
    if (msg.sessionId === playback.sessionId && playback.status === "playing") {
      playback.progress = Math.max(0, Math.min(1, msg.currentTime / msg.duration));
      const publicState = getPublicState();
      chrome.runtime.sendMessage({ type: "PLAYBACK_STATE", state: publicState }).catch(() => {});
      if (playback.activeTabId) {
        chrome.tabs.sendMessage(playback.activeTabId, { type: "AUDIBLY_PLAYER_UPDATE", state: publicState }).catch(() => {});
      }
    }
    return false;
  }

  if (msg?.type === "OFFSCREEN_ENDED") {
    if (msg.sessionId === playback.sessionId) {
      playback.chunkIndex += 1;
      playCurrentChunk(playback.sessionId);
    }
    return false;
  }

  if (msg?.type === "OFFSCREEN_ERROR") {
    if (msg.sessionId === playback.sessionId) {
      playback.status = "error";
      playback.error = msg.error || "Audio playback failed.";
      updateUIState();
    }
    return false;
  }

  if (msg?.type === "GET_STATE") {
    sendResponse({ state: getPublicState() });
    return false;
  }

  if (msg?.type === "PAUSE") {
    if (playback.status === "playing") {
      sendOffscreen({ action: "pause" }).then(() => {
        playback.status = "paused";
        updateUIState();
        sendResponse({ ok: true });
      });
      return true;
    }
    sendResponse({ ok: false });
    return false;
  }

  if (msg?.type === "RESUME") {
    if (playback.status === "paused") {
      sendOffscreen({ action: "resume" }).then((res) => {
        if (res?.ok) {
          playback.status = "playing";
          updateUIState();
        }
        sendResponse(res || { ok: false });
      });
      return true;
    }
    sendResponse({ ok: false });
    return false;
  }

  if (msg?.type === "STOP") {
    stopPlayback().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg?.type === "SPEAK_TEXT") {
    const targetTabId = msg.fromOverlay ? (_sender?.tab?.id || playback.activeTabId) : null;
    // Text from the page player was already polished and approved there: send it unchanged
    startReading(msg.text, msg.voiceOverride || null, targetTabId, Boolean(msg.fromOverlay), Boolean(msg.isSample), !msg.fromHover).then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "POLISH_TEXT_FOR_SPEECH") {
    polishTextForSpeech(msg.text).then(async (res) => {
      if (!res.ok) {
        sendResponse(res);
        return;
      }
      const settings = await getSettings();
      const cost = await computeSelectionCost(res.text.length, withProviderVoice(settings));
      sendResponse({
        ok: true,
        text: res.text,
        engine: res.engine,
        preview: res.text.slice(0, 110) + (res.text.length > 110 ? "…" : ""),
        costEstimate: cost
      });
    });
    return true;
  }

  if (msg?.type === "POLISH_AND_READ_TAB") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
      const tab = tabs[0];
      if (!tab?.id) {
        sendResponse({ ok: false, error: "No active tab found." });
        return;
      }
      try {
        const raw = await extractTextFromTab(tab.id, true);
        if (!raw) {
          sendResponse({ ok: false, error: "Highlight some text on the page first." });
          return;
        }
        const polished = await polishTextForSpeech(raw);
        if (!polished.ok) {
          sendResponse(polished);
          return;
        }
        const res = await readOrReview(polished.text, tab.id, true);
        sendResponse({ ...res, engine: polished.engine });
      } catch {
        sendResponse({ ok: false, error: "Cannot access text on this page (e.g. chrome:// page)." });
      }
    });
    return true;
  }

  if (msg?.type === "READ_ACTIVE_TAB") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(async (tabs) => {
      const tab = tabs[0];
      if (!tab?.id) {
        sendResponse({ ok: false, error: "No active tab found." });
        return;
      }
      try {
        const text = await extractTextFromTab(tab.id, Boolean(msg.selectionOnly));
        const res = await readOrReview(text, tab.id);
        sendResponse(res);
      } catch {
        sendResponse({ ok: false, error: "Cannot access text on this page (e.g. chrome:// page)." });
      }
    });
    return true;
  }

  if (msg?.type === "VALIDATE_KEY") {
    validateApiKey(msg.apiKey).then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "CHECK_SERVER") {
    checkServer(msg.apiKey, msg.address).then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "VALIDATE_AWS_KEYS") {
    validateAmazonPollyKeys(msg.accessKeyId, msg.secretAccessKey, msg.region).then(async (res) => {
      if (res.ok && Array.isArray(res.voices)) {
        const results = [];
        for (const v of res.voices) {
          if (!/^en-/i.test(v.LanguageCode || "")) continue;
          const engines = Array.isArray(v.SupportedEngines) ? v.SupportedEngines : ["standard"];
          for (const eng of ["generative", "neural", "standard"]) {
            if (!engines.includes(eng)) continue;
            results.push({
              languageCode: v.LanguageCode,
              name: `polly:${eng}:${v.Id}`,
              voiceId: v.Id,
              engine: eng,
              gender: v.Gender || "",
              tier: eng,
              provider: "amazon"
            });
          }
        }
        if (results.length > 0) {
          results.sort((a, b) => a.voiceId.localeCompare(b.voiceId) || a.engine.localeCompare(b.engine));
          await chrome.storage.local.set({ cachedAmazonVoices: results, amazonVoicesSyncedAt: Date.now() });
        }
      }
      sendResponse(res);
    });
    return true;
  }

  if (msg?.type === "SYNC_VOICES") {
    const provider = msg.provider || "google";
    const fn = { amazon: syncLiveAmazonVoices, "openai-compat": syncServerVoices }[provider] || syncLiveGoogleVoices;
    fn(Boolean(msg.force)).then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "SYNC_FREE_TIER_LIMITS") {
    syncFreeTierLimits(Boolean(msg.force)).then((limits) => sendResponse({ ok: true, limits }));
    return true;
  }

  if (msg?.type === "TROUBLESHOOT_CONNECTION") {
    (async () => {
      const settings = await getSettings();
      const provider = settings.ttsProvider || "google";
      let connected = false;
      let detail = "";
      let voiceCount = 0;

      if (provider === "openai-compat") {
        const check = await checkServer(settings.customApiKey, settings.customApiBaseUrl);
        connected = Boolean(check?.ok);
        detail = check?.ok
          ? `Connected to your own server (${settings.customApiBaseUrl}).`
          : (check?.error || "Your own server could not be reached.");
      } else if (provider === "amazon") {
        const check = await validateAmazonPollyKeys(settings.awsAccessKeyId, settings.awsSecretAccessKey, settings.awsRegion);
        connected = Boolean(check?.ok);
        voiceCount = check?.voiceCount || 0;
        detail = check?.ok
          ? `Connected to Amazon Polly in ${settings.awsRegion || "us-east-1"} (${voiceCount} voices available).`
          : (check?.error || "Amazon Polly rejected your AWS keys.");
      } else {
        const key = (settings.apiKey || "").trim();
        if (!key) {
          detail = "No Google Cloud Text-to-Speech API key is saved yet.";
        } else {
          try {
            const check = await validateApiKey(key);
            connected = Boolean(check?.ok);
            voiceCount = check?.voiceCount || 0;
            detail = check?.ok
              ? `Connected to Google Cloud Text-to-Speech (${voiceCount} voices available).`
              : (check?.error || "Google Cloud Text-to-Speech rejected the API key.");
          } catch (err) {
            detail = `Network error reaching Google Cloud TTS: ${err?.message || "offline"}`;
          }
        }
      }

      const lastErr = playback.error || "";
      let deterministic = connected
        ? `Everything looks healthy! ${detail}${lastErr ? ` (Note: last playback reported: ${lastErr})` : ""}`
        : `Disconnected: ${detail} Open Setup to double-check your ${provider === "amazon" ? "Amazon Polly" : provider === "openai-compat" ? "own server" : "Google Cloud"} settings.`;

      let feedback = deterministic;
      let engine = "rules";

      try {
        if (typeof LanguageModel !== "undefined" && typeof LanguageModel.create === "function") {
          const avail = typeof LanguageModel.availability === "function" ? await LanguageModel.availability() : "available";
          if (avail === "available" || avail === "readily") {
            const session = await Promise.race([
              LanguageModel.create({
                systemPrompt: "You are Audibly's built-in Chrome extension troubleshooter. Given a TTS provider diagnostic report, reply in 1 to 2 short, friendly, grandparent-clear sentences telling the user what is working or the exact next step to fix it. No markdown."
              }),
              new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3500))
            ]);
            try {
              const prompt = `Provider: ${provider}\nConnected: ${connected}\nGuard: ${settings.freeTierGuard !== false ? "On" : "Off"}\nDiagnostic: ${detail}\nLast playback error: ${lastErr || "none"}`;
              const aiReply = await Promise.race([
                session.prompt(prompt),
                new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))
              ]);
              if (aiReply && aiReply.trim()) {
                feedback = aiReply.trim();
                engine = "gemini-nano";
              }
            } finally {
              session.destroy?.();
            }
          }
        }
      } catch {
        // Keep deterministic fallback
      }

      sendResponse({ ok: true, connected, engine, feedback, detail });
    })();
    return true;
  }
});
