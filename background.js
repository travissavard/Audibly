importScripts("assisted-setup.js");

const DEFAULT_SETTINGS = {
  apiKey: "",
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

// Free monthly limits & post-free-tier pay-as-you-go rates (as of Dec 2026)
const FREE_TIER_LIMITS = {
  standard: 4_000_000,
  neural: 1_000_000
};
const OVERAGE_RATE_PER_MILLION = {
  standard: 4.0,
  neural: 16.0
};

// Stop at 95% of Google Cloud TTS's free monthly limits when Free-Tier Guard is enabled
const FREE_TIER_SAFE_CAPS = {
  standard: 3_800_000, // 95% of 4,000,000 free Standard chars/month
  neural: 950_000      // 95% of 1,000,000 free Neural2/WaveNet chars/month
};

async function computeSelectionCost(charCount, settings) {
  const month = getCurrentMonthKey();
  const { usage } = await chrome.storage.local.get("usage");
  const current = usage && usage.month === month
    ? usage
    : { month, standardChars: 0, neuralChars: 0 };

  const tier = getVoiceTier(settings.voiceName);
  const limit = FREE_TIER_LIMITS[tier];
  const used = tier === "standard" ? current.standardChars : current.neuralChars;
  const remainingBefore = Math.max(0, limit - used);
  const remainingAfter = Math.max(0, limit - (used + charCount));
  const pctOfMonthly = (charCount / limit) * 100;
  const overageChars = Math.max(0, (used + charCount) - limit);
  const estimatedUsd = overageChars > 0
    ? (overageChars / 1_000_000) * OVERAGE_RATE_PER_MILLION[tier]
    : 0;

  return {
    tierLabel: tier === "standard" ? "Standard (4M/mo)" : "Neural2/WaveNet (1M/mo)",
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
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
});

// --- Storage & Usage Tracking ---

async function getSettings() {
  const data = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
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
    justification: "Play synthesized Google Cloud Text-to-Speech audio."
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
  if (!tabId) return;
  try {
    const settings = await getSettings();
    if (settings.showOverlay === false && state.status !== "staged") return;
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
  } catch {
    // Ignore protected pages (chrome://, Chrome Web Store, or closed tabs)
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
  if (!settings.freeTierGuard) return;
  const month = getCurrentMonthKey();
  const { usage } = await chrome.storage.local.get("usage");
  const current = usage && usage.month === month
    ? usage
    : { month, standardChars: 0, neuralChars: 0 };

  const tier = getVoiceTier(settings.voiceName);
  const used = tier === "standard" ? current.standardChars : current.neuralChars;
  const cap = FREE_TIER_SAFE_CAPS[tier];

  if (used + charCount > cap) {
    const tierLabel = tier === "standard" ? "Standard (4M/mo)" : "Neural2/WaveNet (1M/mo)";
    throw new Error(
      `Free-Tier Guard stopped this request to prevent paid charges: you are near the monthly free limit for ${tierLabel} voices. Switch voice tier or wait until next month.`
    );
  }
}

async function synthesizeChunk(text, settings) {
  await checkFreeTierGuard(text.length, settings);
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
        pitch: Number(settings.pitch) || 0.0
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

async function validateApiKey(apiKey) {
  const trimmed = (apiKey || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Please enter an API key." };
  }
  try {
    const url = `${TTS_BASE_URL}/voices?key=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url);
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
    if (!settings.apiKey.trim()) {
      throw new Error("No API key configured.");
    }

    const effectiveSettings = playback.voiceOverride
      ? { ...settings, ...playback.voiceOverride }
      : settings;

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

async function startReading(text, voiceOverride = null, tabId = null, skipAutoPolish = false, isSample = false) {
  const settings = await getSettings();
  if (!settings.apiKey.trim()) {
    chrome.tabs.create({ url: chrome.runtime.getURL("setup.html?notice=missing_key") });
    return { ok: false, error: "API key not set. Opening setup guide." };
  }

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
  playback.costEstimate = await computeSelectionCost(totalChars, settings);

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

async function stageTextInOverlay(text, tabId) {
  const cleaned = (text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) {
    playback.status = "error";
    playback.error = "No readable text found.";
    updateUIState();
    return;
  }
  const settings = await getSettings();
  if (!settings.apiKey.trim()) {
    chrome.tabs.create({ url: chrome.runtime.getURL("setup.html?notice=missing_key") });
    return;
  }
  if (!tabId) {
    await startReading(cleaned, null, null);
    return;
  }
  playback.activeTabId = tabId;
  const cost = await computeSelectionCost(cleaned.length, settings);
  await syncPlayerOverlay({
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
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "audibly-stop") {
    await stopPlayback();
    return;
  }

  const settings = await getSettings();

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
    if (settings.autoSendContextMenu === false && tab?.id) {
      await stageTextInOverlay(polished.text, tab.id);
    } else {
      await startReading(polished.text, null, tab?.id || null, true);
    }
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
    if (settings.autoSendContextMenu === false && tab?.id) {
      await stageTextInOverlay(text, tab.id);
    } else {
      await startReading(text, null, tab?.id || null);
    }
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
      if (settings.autoSendContextMenu === false) {
        await stageTextInOverlay(polished.text, tab.id);
      } else {
        await startReading(polished.text, null, tab.id, true);
      }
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
      if (settings.autoSendContextMenu === false) {
        await stageTextInOverlay(text, tab.id);
      } else {
        await startReading(text, null, tab.id);
      }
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
    startReading(msg.text, msg.voiceOverride || null, targetTabId, false, Boolean(msg.isSample)).then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "POLISH_TEXT_FOR_SPEECH") {
    polishTextForSpeech(msg.text).then(async (res) => {
      if (!res.ok) {
        sendResponse(res);
        return;
      }
      const settings = await getSettings();
      const cost = await computeSelectionCost(res.text.length, settings);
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
        const res = await startReading(polished.text, null, tab.id, true);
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
        const res = await startReading(text, null, tab.id);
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

  if (msg?.type === "TROUBLESHOOT_CONNECTION") {
    (async () => {
      const settings = await getSettings();
      const key = (settings.apiKey || "").trim();
      let connected = false;
      let detail = "";
      let voiceCount = 0;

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

      const lastErr = playback.error || "";
      let deterministic = connected
        ? `Everything looks healthy! Google Cloud TTS is connected (${voiceCount} voices ready)${lastErr ? `, though the last request reported: ${lastErr}` : ""}.`
        : !key
          ? "You're disconnected because no API key is saved yet. Open Setup to connect your Google Cloud Text-to-Speech key."
          : /not enabled|disabled|403|permission/i.test(detail)
            ? `Disconnected: ${detail} Open Setup and verify the Cloud Text-to-Speech API is enabled and your key's API restriction allows it.`
            : /invalid|400|key/i.test(detail)
              ? `Disconnected: ${detail} Double-check that you pasted the full API key in Setup without extra spaces.`
              : `Disconnected: ${detail}`;

      let feedback = deterministic;
      let engine = "rules";

      try {
        if (typeof LanguageModel !== "undefined" && typeof LanguageModel.create === "function") {
          const avail = typeof LanguageModel.availability === "function" ? await LanguageModel.availability() : "available";
          if (avail === "available" || avail === "readily") {
            const session = await Promise.race([
              LanguageModel.create({
                systemPrompt: "You are Audibly's built-in Chrome extension troubleshooter. Given a Google Cloud Text-to-Speech diagnostic report, reply in 1 to 2 short, friendly, actionable sentences telling the user what is working or the exact next step to fix it. No markdown."
              }),
              new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3500))
            ]);
            try {
              const prompt = `Connected: ${connected}\nFree-tier guard: ${settings.freeTierGuard !== false ? "On" : "Off"}\nDiagnostic: ${detail}\nLast playback error: ${lastErr || "none"}`;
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

  if (msg?.type === "CHECK_BUILTIN_AI") {
    checkBuiltInAiStatus().then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "ASSISTED_SETUP_START") {
    startAssistedSetup({
      closeTabWhenDone: msg.closeTabWhenDone !== false,
      setupTabId: _sender?.tab?.id || null,
      startStep: Number(msg.startStep) || 1,
      mode: msg.mode === "single" ? "single" : "from_here"
    }).then((res) => sendResponse(res));
    return true;
  }

  if (msg?.type === "ASSISTED_SETUP_STOP") {
    stopAssistedSetup().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg?.type === "ASSISTED_SETUP_GET_STATE") {
    sendResponse({ state: { ...assistedState } });
    return false;
  }
});
