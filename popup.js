const unconfiguredView = document.getElementById("unconfiguredView");
const configuredView = document.getElementById("configuredView");
const openSetupLink = document.getElementById("openSetupLink");
const openSettingsBtn = document.getElementById("openSettingsBtn");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const startSetupBtn = document.getElementById("startSetupBtn");

const darkThemeToggle = document.getElementById("darkThemeToggle");
const pitchSlider = document.getElementById("pitchSlider");
const pitchValue = document.getElementById("pitchValue");
const autoPolishToggle = document.getElementById("autoPolishToggle");
const showOverlayToggle = document.getElementById("showOverlayToggle");
const dimOverlayToggle = document.getElementById("dimOverlayToggle");
const resetUsageBtn = document.getElementById("resetUsageBtn");
const syncCatalogBtn = document.getElementById("syncCatalogBtn");
const providerSelect = document.getElementById("providerSelect");
const customProviderFields = document.getElementById("customProviderFields");
const customBaseUrlInput = document.getElementById("customBaseUrlInput");
const customApiKeyInput = document.getElementById("customApiKeyInput");
const customModelInput = document.getElementById("customModelInput");
const customVoiceInput = document.getElementById("customVoiceInput");
const saveProviderBtn = document.getElementById("saveProviderBtn");
const providerStatusMsg = document.getElementById("providerStatusMsg");
const stdLimitLabel = document.getElementById("stdLimitLabel");
const neuralLimitLabel = document.getElementById("neuralLimitLabel");

const statusBadge = document.getElementById("statusBadge");
const statusBadgeFill = document.getElementById("statusBadgeFill");
const statusBadgeLabel = document.getElementById("statusBadgeLabel");
const popupProviderSwitch = document.getElementById("popupProviderSwitch");
const chunkInfo = document.getElementById("chunkInfo");
const previewText = document.getElementById("previewText");
const errorText = document.getElementById("errorText");
const pauseResumeBtn = document.getElementById("pauseResumeBtn");
const stopBtn = document.getElementById("stopBtn");
const readSelectionBtn = document.getElementById("readSelectionBtn");
const readPageBtn = document.getElementById("readPageBtn");
const polishReadBtn = document.getElementById("polishReadBtn");

const voicePickerTrigger = document.getElementById("voicePickerTrigger");
const selectedVoiceLabel = document.getElementById("selectedVoiceLabel");
const voicePickerPanel = document.getElementById("voicePickerPanel");
const closeVoicePickerBtn = document.getElementById("closeVoicePickerBtn");
const voiceSearchInput = document.getElementById("voiceSearchInput");
const voiceFilterPills = document.getElementById("voiceFilterPills");
const voiceGenderPills = document.getElementById("voiceGenderPills");
const voicePickerList = document.getElementById("voicePickerList");
const popupVoiceOrb = document.getElementById("popupVoiceOrb");
const voiceOrbPlayBtn = document.getElementById("voiceOrbPlayBtn");
const voiceOrbCanvas = document.getElementById("voiceOrbCanvas");
const voiceOrbBadge = document.getElementById("voiceOrbBadge");
const speedSlider = document.getElementById("speedSlider");
const speedValue = document.getElementById("speedValue");

const usageMonth = document.getElementById("usageMonth");
const stdUsageText = document.getElementById("stdUsageText");
const stdUsageBar = document.getElementById("stdUsageBar");
const neuralUsageText = document.getElementById("neuralUsageText");
const neuralUsageBar = document.getElementById("neuralUsageBar");
const freeTierGuardToggle = document.getElementById("freeTierGuardToggle");
const guardStateText = document.getElementById("guardStateText");
const usageToggleBtn = document.getElementById("usageToggleBtn");
const usageDetails = document.getElementById("usageDetails");
const connectionStatusPill = document.getElementById("connectionStatusPill");
const connectionStatusText = document.getElementById("connectionStatusText");
const troubleshootBtn = document.getElementById("troubleshootBtn");
const troubleshootBox = document.getElementById("troubleshootBox");
const troubleshootEngine = document.getElementById("troubleshootEngine");
const troubleshootMessage = document.getElementById("troubleshootMessage");
const closeTroubleshootBtn = document.getElementById("closeTroubleshootBtn");
const troubleshootConfirmModal = document.getElementById("troubleshootConfirmModal");
const cancelTroubleshootConfirmBtn = document.getElementById("cancelTroubleshootConfirmBtn");
const runTroubleshootConfirmBtn = document.getElementById("runTroubleshootConfirmBtn");
const autoSendToggle = document.getElementById("autoSendToggle");
const mainAutoPolishToggle = document.getElementById("mainAutoPolishToggle");
const autoPolishInfoBtn = document.getElementById("autoPolishInfoBtn");
const autoPolishInfoModal = document.getElementById("autoPolishInfoModal");
const cancelAutoPolishModalBtn = document.getElementById("cancelAutoPolishModalBtn");
const confirmAutoPolishModalBtn = document.getElementById("confirmAutoPolishModalBtn");

let currentStatus = "idle";
let currentIsSample = false;
let currentIsHoverAutoplay = false;
let activeHoverVoiceKey = null;
let allPopupVoices = [];
let selectedVoiceVal = "en-US|en-US-Standard-C";
let selectedVoiceGender = "FEMALE";
let activePickerFilter = "all";
let activeGenderFilter = "all";
let activeProvider = "google";
let effectiveLimits = { standardLimit: 4_000_000, neuralLimit: 1_000_000 };
let hasConfiguredKey = false;
let badgeProgressValue = 0;
let badgeProgressHasRealData = false;
let badgeProgressRafId = null;
let badgeProgressLastTs = 0;

function applyTheme(theme) {
  document.body.classList.toggle("theme-dark", theme === "dark");
}

function openSetupPage() {
  chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") });
}

openSetupLink.addEventListener("click", openSetupPage);
startSetupBtn.addEventListener("click", openSetupPage);

openSettingsBtn.addEventListener("click", () => {
  nudgeHeroOrb(0.55);
  if (voicePickerPanel) voicePickerPanel.classList.add("hidden");
  if (voicePickerTrigger) voicePickerTrigger.setAttribute("aria-expanded", "false");
  const isOpen = !settingsPanel.classList.contains("hidden");
  if (isOpen) {
    settingsPanel.classList.add("hidden");
    (hasConfiguredKey ? configuredView : unconfiguredView).classList.remove("hidden");
  } else {
    unconfiguredView.classList.add("hidden");
    configuredView.classList.add("hidden");
    settingsPanel.classList.remove("hidden");
  }
});

closeSettingsBtn.addEventListener("click", () => {
  settingsPanel.classList.add("hidden");
  (hasConfiguredKey ? configuredView : unconfiguredView).classList.remove("hidden");
});

darkThemeToggle.addEventListener("change", async () => {
  const theme = darkThemeToggle.checked ? "dark" : "light";
  applyTheme(theme);
  await chrome.storage.local.set({ theme });
});

pitchSlider.addEventListener("input", () => {
  const v = Number(pitchSlider.value);
  pitchValue.textContent = `${v > 0 ? "+" : ""}${v.toFixed(1)} st`;
});

pitchSlider.addEventListener("change", async () => {
  await chrome.storage.local.set({ pitch: Number(pitchSlider.value) });
});

autoPolishToggle.addEventListener("change", async () => {
  if (mainAutoPolishToggle) mainAutoPolishToggle.checked = autoPolishToggle.checked;
  nudgeHeroOrb(0.5);
  await chrome.storage.local.set({ autoPolishBeforeRead: autoPolishToggle.checked });
});

function openAutoPolishModal(forEnabling = false) {
  if (!autoPolishInfoModal) return;
  if (cancelAutoPolishModalBtn) {
    cancelAutoPolishModalBtn.textContent = forEnabling ? "Keep Off" : "Close";
  }
  if (confirmAutoPolishModalBtn) {
    confirmAutoPolishModalBtn.textContent = forEnabling
      ? "Enable Auto Polish"
      : (mainAutoPolishToggle?.checked ? "Got it" : "Enable Auto Polish");
  }
  autoPolishInfoModal.dataset.mode = forEnabling ? "enable" : "info";
  autoPolishInfoModal.classList.remove("hidden");
}

if (mainAutoPolishToggle) {
  mainAutoPolishToggle.addEventListener("change", async () => {
    nudgeHeroOrb(0.55);
    if (mainAutoPolishToggle.checked) {
      // Revert until user confirms in the explanation popup
      mainAutoPolishToggle.checked = false;
      openAutoPolishModal(true);
    } else {
      autoPolishToggle.checked = false;
      await chrome.storage.local.set({ autoPolishBeforeRead: false });
    }
  });
}

if (autoPolishInfoBtn) {
  autoPolishInfoBtn.addEventListener("click", () => {
    nudgeHeroOrb(0.45);
    openAutoPolishModal(false);
  });
}

if (cancelAutoPolishModalBtn && autoPolishInfoModal) {
  cancelAutoPolishModalBtn.addEventListener("click", () => {
    autoPolishInfoModal.classList.add("hidden");
  });
}

if (autoPolishInfoModal) {
  autoPolishInfoModal.addEventListener("click", (e) => {
    if (e.target === autoPolishInfoModal) {
      autoPolishInfoModal.classList.add("hidden");
    }
  });
}

if (confirmAutoPolishModalBtn && autoPolishInfoModal) {
  confirmAutoPolishModalBtn.addEventListener("click", async () => {
    autoPolishInfoModal.classList.add("hidden");
    const shouldEnable = autoPolishInfoModal.dataset.mode === "enable" || !mainAutoPolishToggle?.checked;
    if (shouldEnable) {
      if (mainAutoPolishToggle) mainAutoPolishToggle.checked = true;
      autoPolishToggle.checked = true;
      nudgeHeroOrb(0.65);
      await chrome.storage.local.set({ autoPolishBeforeRead: true });
    }
  });
}

showOverlayToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ showOverlay: showOverlayToggle.checked });
});

dimOverlayToggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ dimOverlayOnBrowse: dimOverlayToggle.checked });
});

resetUsageBtn.addEventListener("click", async () => {
  const fresh = { month: getCurrentMonthKey(), standardChars: 0, neuralChars: 0 };
  await chrome.storage.local.set({ usage: fresh });
  renderUsage(fresh);
  resetUsageBtn.textContent = "Cleared!";
  setTimeout(() => { resetUsageBtn.textContent = "Reset"; }, 1200);
});

if (syncCatalogBtn) {
  syncCatalogBtn.addEventListener("click", async () => {
    syncCatalogBtn.disabled = true;
    syncCatalogBtn.textContent = "Syncing…";
    try {
      const [limitsRes, voicesRes] = await Promise.all([
        chrome.runtime.sendMessage({ type: "SYNC_FREE_TIER_LIMITS", force: true }).catch(() => null),
        chrome.runtime.sendMessage({ type: "SYNC_VOICES", force: true }).catch(() => null)
      ]);
      if (limitsRes?.limits) {
        effectiveLimits = limitsRes.limits;
        const { usage } = await chrome.storage.local.get("usage");
        renderUsage(usage);
      }
      if (voicesRes?.ok && Array.isArray(voicesRes.voices) && activeProvider !== "openai-compat") {
        const stored = await chrome.storage.local.get(["languageCode", "voiceName"]);
        const val = `${stored.languageCode || "en-US"}|${stored.voiceName || "en-US-Standard-C"}`;
        populatePopupVoices(voicesRes.voices, val);
        syncPopupVoiceOrb();
      }
      syncCatalogBtn.textContent = "Synced!";
      setTimeout(() => { syncCatalogBtn.textContent = "Sync"; }, 1400);
    } finally {
      syncCatalogBtn.disabled = false;
    }
  });
}

async function switchPopupProvider(provider, persist = true) {
  const next = provider === "openai-compat" || provider === "openai"
    ? "openai-compat"
    : (provider === "amazon" ? "amazon" : "google");
  activeProvider = next;
  activePickerFilter = "all";
  if (voiceFilterPills) {
    voiceFilterPills.querySelectorAll(".picker-pill").forEach((p) => p.classList.toggle("active", p.dataset.filter === "all"));
  }
  if (providerSelect) providerSelect.value = next;
  if (customProviderFields) customProviderFields.classList.toggle("hidden", next !== "openai-compat");
  if (popupProviderSwitch) {
    for (const chip of popupProviderSwitch.querySelectorAll(".provider-chip")) {
      const active = chip.dataset.provider === next;
      chip.classList.toggle("active", active);
      chip.setAttribute("aria-selected", String(active));
    }
  }
  if (persist) {
    await chrome.storage.local.set({ ttsProvider: next });
  }

  const data = await chrome.storage.local.get([
    "apiKey",
    "customApiKey",
    "customApiBaseUrl",
    "customVoice",
    "awsAccessKeyId",
    "awsSecretAccessKey",
    "awsVoiceName",
    "awsLanguageCode",
    "languageCode",
    "voiceName",
    "cachedFreeVoices",
    "cachedAmazonVoices",
    "usage",
    "awsUsage",
    "openaiUsage"
  ]);

  // Update green connected dots on all 3 provider chips
  if (popupProviderSwitch) {
    const hasG = Boolean((data.apiKey || "").trim());
    const hasO = Boolean((data.customApiKey || "").trim()) || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(data.customApiBaseUrl || "");
    const hasA = Boolean((data.awsAccessKeyId || "").trim() && (data.awsSecretAccessKey || "").trim());
    popupProviderSwitch.querySelector('[data-provider="google"]')?.classList.toggle("has-key", hasG);
    popupProviderSwitch.querySelector('[data-provider="openai-compat"]')?.classList.toggle("has-key", hasO);
    popupProviderSwitch.querySelector('[data-provider="amazon"]')?.classList.toggle("has-key", hasA);

    const activeConnected = next === "google" ? hasG : (next === "amazon" ? hasA : hasO);
    setConnectionState(activeConnected ? "connected" : "disconnected");
  }

  let list = [];
  let val = "";
  if (next === "openai-compat") {
    const vName = data.customVoice || "nova";
    const presets = window.AudiblyVoices?.OPENAI_PRESET_VOICES || [];
    list = presets.some((v) => v.name === vName)
      ? presets
      : [{ languageCode: "en-US", name: vName, gender: "", tier: "openai", provider: "openai-compat" }, ...presets];
    val = `en-US|${vName}`;
  } else if (next === "amazon") {
    list = Array.isArray(data.cachedAmazonVoices) && data.cachedAmazonVoices.length > 0
      ? data.cachedAmazonVoices
      : (window.AudiblyVoices?.AMAZON_POLLY_VOICES || []);
    const aVoice = data.awsVoiceName || "polly:neural:Joanna";
    const aLang = data.awsLanguageCode || "en-US";
    val = `${aLang}|${aVoice}`;
  } else {
    list = Array.isArray(data.cachedFreeVoices) && data.cachedFreeVoices.length > 0
      ? data.cachedFreeVoices
      : (window.AudiblyVoices?.BUILTIN_FREE_VOICES || []);
    val = `${data.languageCode || "en-US"}|${data.voiceName || "en-US-Standard-C"}`;
  }

  populatePopupVoices(list, val);
  syncPopupVoiceOrb();
  renderUsage(data.usage, data.awsUsage, data.openaiUsage);
  nudgeHeroOrb(0.65);
}

if (popupProviderSwitch) {
  popupProviderSwitch.addEventListener("click", (e) => {
    const chip = e.target.closest(".provider-chip");
    if (!chip) return;
    switchPopupProvider(chip.dataset.provider, true);
  });
}

if (providerSelect && customProviderFields) {
  providerSelect.addEventListener("change", async () => {
    await switchPopupProvider(providerSelect.value, true);
  });
}

if (saveProviderBtn) {
  saveProviderBtn.addEventListener("click", async () => {
    const baseUrl = (customBaseUrlInput?.value || "https://api.openai.com/v1").trim().replace(/\/+$/, "");
    const apiKey = (customApiKeyInput?.value || "").trim();
    const model = (customModelInput?.value || "tts-1").trim();
    const voice = (customVoiceInput?.value || "nova").trim();

    let originPattern = null;
    try {
      const parsed = new URL(baseUrl);
      originPattern = `${parsed.origin}/*`;
    } catch {
      if (providerStatusMsg) providerStatusMsg.textContent = "Enter a valid http(s) Base URL.";
      return;
    }

    // Request optional host permission ONLY for this specific custom endpoint origin
    if (chrome.permissions?.request && originPattern) {
      try {
        const granted = await chrome.permissions.request({ origins: [originPattern] });
        if (!granted) {
          if (providerStatusMsg) providerStatusMsg.textContent = "Host permission declined.";
          return;
        }
      } catch {
        // Ignore in local preview mode
      }
    }

    activeProvider = "openai-compat";
    hasConfiguredKey = true;
    await chrome.storage.local.set({
      ttsProvider: "openai-compat",
      customApiBaseUrl: baseUrl,
      customApiKey: apiKey,
      customModel: model,
      customVoice: voice,
      languageCode: "en-US",
      voiceName: voice
    });

    const presetList = window.AudiblyVoices?.OPENAI_PRESET_VOICES || [];
    const customList = presetList.some((v) => v.name === voice)
      ? presetList
      : [{ languageCode: "en-US", name: voice, gender: "", tier: "custom", provider: "openai-compat" }, ...presetList];
    populatePopupVoices(customList, `en-US|${voice}`);
    syncPopupVoiceOrb();
    setConnectionState("connected");

    if (providerStatusMsg) providerStatusMsg.textContent = "Saved!";
    setTimeout(() => { if (providerStatusMsg) providerStatusMsg.textContent = ""; }, 1800);
  });
}

function formatChars(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function renderUsage(usage, awsUsage = null, openaiUsage = null) {
  const month = getCurrentMonthKey();
  usageMonth.textContent = month;

  if (activeProvider === "amazon") {
    const cur = awsUsage && awsUsage.month === month ? awsUsage : { standardChars: 0, neuralChars: 0, generativeChars: 0 };
    if (stdLimitLabel) stdLimitLabel.textContent = "Polly Standard (5M/mo · 12m)";
    if (neuralLimitLabel) neuralLimitLabel.textContent = "Polly Neural (1M/mo · 12m)";
    stdUsageText.textContent = `${formatChars(cur.standardChars || 0)} / 5.0M`;
    stdUsageBar.style.width = `${Math.min(100, ((cur.standardChars || 0) / 5_000_000) * 100)}%`;
    neuralUsageText.textContent = `${formatChars(cur.neuralChars || 0)} / 1.0M`;
    neuralUsageBar.style.width = `${Math.min(100, ((cur.neuralChars || 0) / 1_000_000) * 100)}%`;
    return;
  }

  if (activeProvider === "openai-compat") {
    const cur = openaiUsage && openaiUsage.month === month ? openaiUsage : { chars: 0, estimatedUsd: 0 };
    if (stdLimitLabel) stdLimitLabel.textContent = "OpenAI Est. Spend ($5 cap)";
    if (neuralLimitLabel) neuralLimitLabel.textContent = "OpenAI Characters This Month";
    stdUsageText.textContent = `$${(cur.estimatedUsd || 0).toFixed(2)} / $5.00`;
    stdUsageBar.style.width = `${Math.min(100, ((cur.estimatedUsd || 0) / 5.0) * 100)}%`;
    neuralUsageText.textContent = `${formatChars(cur.chars || 0)} chars`;
    neuralUsageBar.style.width = `${Math.min(100, ((cur.chars || 0) / 333_000) * 100)}%`;
    return;
  }

  const stdCap = effectiveLimits?.standardLimit || 4_000_000;
  const neuralCap = effectiveLimits?.neuralLimit || 1_000_000;

  if (stdLimitLabel) stdLimitLabel.textContent = `Standard (${formatChars(stdCap)}/mo)`;
  if (neuralLimitLabel) neuralLimitLabel.textContent = `Neural2 / WaveNet / Chirp3 (${formatChars(neuralCap)}/mo)`;

  const std = usage && usage.month === month ? usage.standardChars : 0;
  const neural = usage && usage.month === month ? usage.neuralChars : 0;

  stdUsageText.textContent = `${formatChars(std)} / ${formatChars(stdCap)}`;
  stdUsageBar.style.width = `${Math.min(100, (std / stdCap) * 100)}%`;

  neuralUsageText.textContent = `${formatChars(neural)} / ${formatChars(neuralCap)}`;
  neuralUsageBar.style.width = `${Math.min(100, (neural / neuralCap) * 100)}%`;
}

function applyVoiceAccentColors() {
  if (!statusBadge) return;
  let accentA = "#8b66e8";
  let accentB = "#c084fc";
  let accentBg = "rgba(139, 102, 232, 0.22)";

  try {
    if (popupVoiceOrb && popupVoiceOrb.complete && popupVoiceOrb.naturalWidth > 0) {
      const probe = document.createElement("canvas");
      probe.width = 16;
      probe.height = 16;
      const pctx = probe.getContext("2d");
      if (pctx) {
        pctx.drawImage(popupVoiceOrb, 0, 0, 16, 16);
        const pixels = pctx.getImageData(0, 0, 16, 16).data;
        const samples = [];
        for (let i = 0; i < pixels.length; i += 4) {
          const a = pixels[i + 3];
          if (a < 180) continue;
          const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          if (sat > 0.18 && max > 55) {
            samples.push({ r, g, b, lum: 0.299 * r + 0.587 * g + 0.114 * b, sat });
          }
        }
        if (samples.length >= 2) {
          samples.sort((x, y) => x.lum - y.lum);
          const deep = samples[Math.floor(samples.length * 0.22)];
          const bright = samples[Math.floor(samples.length * 0.78)];
          accentA = `rgb(${deep.r}, ${deep.g}, ${deep.b})`;
          accentB = `rgb(${bright.r}, ${bright.g}, ${bright.b})`;
          accentBg = `rgba(${deep.r}, ${deep.g}, ${deep.b}, 0.28)`;
        }
      }
    }
  } catch {
    // Fallback to default violet accent
  }

  statusBadge.style.setProperty("--voice-accent-a", accentA);
  statusBadge.style.setProperty("--voice-accent-b", accentB);
  statusBadge.style.setProperty("--voice-accent-bg", accentBg);
}

function setBadgeFillPercent(pct) {
  if (!statusBadgeFill) return;
  const clamped = Math.max(0, Math.min(100, pct));
  statusBadgeFill.style.width = `${clamped.toFixed(1)}%`;
}

function tickBadgeProgress(ts) {
  if (currentStatus !== "playing" && currentStatus !== "loading") {
    badgeProgressRafId = null;
    badgeProgressLastTs = 0;
    return;
  }
  const dt = badgeProgressLastTs ? Math.min(0.05, (ts - badgeProgressLastTs) / 1000) : 0.016;
  badgeProgressLastTs = ts;

  if (!badgeProgressHasRealData) {
    // Smooth slow sweep across the fixed-size bar while playing/loading
    const rate = currentStatus === "loading" ? 0.18 : 0.135;
    badgeProgressValue += dt * rate;
    if (badgeProgressValue >= 1) {
      badgeProgressValue = currentStatus === "playing" && !chrome.runtime.id ? 0 : 0.96;
    }
    setBadgeFillPercent(badgeProgressValue * 100);
  }
  if (statusBadgeFill) {
    const hueShift = Math.sin(ts * 0.0018) * 14;
    const satBoost = 1 + Math.sin(ts * 0.0027 + 1.2) * 0.1;
    statusBadgeFill.style.filter = `hue-rotate(${hueShift.toFixed(1)}deg) saturate(${satBoost.toFixed(2)})`;
  }
  badgeProgressRafId = window.requestAnimationFrame(tickBadgeProgress);
}

function syncBadgeProgressAnimation() {
  if (currentStatus === "playing" || currentStatus === "loading") {
    if (!badgeProgressRafId) {
      badgeProgressLastTs = 0;
      badgeProgressRafId = window.requestAnimationFrame(tickBadgeProgress);
    }
  } else {
    if (badgeProgressRafId) {
      window.cancelAnimationFrame(badgeProgressRafId);
      badgeProgressRafId = null;
    }
    if (statusBadgeFill && (currentStatus === "idle" || currentStatus === "error")) {
      statusBadgeFill.style.filter = "";
    }
    if (currentStatus === "idle" || currentStatus === "error") {
      badgeProgressValue = 0;
      badgeProgressHasRealData = false;
      setBadgeFillPercent(0);
    }
  }
}

function renderPlaybackState(state) {
  const prevStatus = currentStatus;
  currentStatus = state.status || "idle";
  if (typeof state.isSample === "boolean") {
    currentIsSample = state.isSample;
  } else if (currentStatus === "idle" || currentStatus === "error") {
    currentIsSample = false;
  }

  const isSampleActive = currentIsSample && (currentStatus === "playing" || currentStatus === "paused" || currentStatus === "loading");
  const isAccentBarActive = currentStatus === "playing" || currentStatus === "paused" || currentStatus === "loading";

  const labels = {
    idle: "Ready",
    loading: "Loading…",
    playing: "Playing",
    paused: "Paused",
    error: "Error"
  };

  const labelText = isSampleActive ? "SAMPLE" : (labels[currentStatus] || "Ready");
  if (statusBadgeLabel) statusBadgeLabel.textContent = labelText;
  else statusBadge.textContent = labelText;

  statusBadge.className = `badge ${currentStatus}${isAccentBarActive ? " has-accent-bar" : ""}${isSampleActive ? " is-sample" : ""}`;

  if (currentStatus === "playing" && prevStatus !== "playing" && prevStatus !== "paused") {
    badgeProgressValue = 0.04;
    badgeProgressHasRealData = false;
    setBadgeFillPercent(4);
  }
  if (typeof state.progress === "number" && state.progress > 0 && currentStatus === "playing") {
    badgeProgressHasRealData = true;
    badgeProgressValue = state.progress;
    setBadgeFillPercent(state.progress * 100);
  }
  syncBadgeProgressAnimation();

  if (state.totalChunks > 1 && (currentStatus === "playing" || currentStatus === "paused" || currentStatus === "loading")) {
    chunkInfo.textContent = `Part ${state.chunkIndex + 1} of ${state.totalChunks}`;
  } else {
    chunkInfo.textContent = "";
  }

  if (state.preview && currentStatus !== "idle") {
    previewText.textContent = `“${state.preview}”`;
  } else {
    previewText.innerHTML = "Highlight text on any page, right-click, and choose <strong>Read selection</strong> or <strong>Revise and read selection</strong>.";
  }

  if (state.error && currentStatus === "error") {
    errorText.textContent = state.error;
    errorText.classList.remove("hidden");
    setConnectionState(hasConfiguredKey ? "troubleshoot" : "disconnected");
  } else {
    errorText.classList.add("hidden");
    if (currentStatus === "playing" || currentStatus === "paused") {
      setConnectionState("connected");
    }
  }

  const isPlayingOrPaused = currentStatus === "playing" || currentStatus === "paused";
  const isActive = isPlayingOrPaused || currentStatus === "loading";

  pauseResumeBtn.disabled = !isPlayingOrPaused;
  const pauseLabel = pauseResumeBtn.querySelector("span");
  if (pauseLabel) pauseLabel.textContent = currentStatus === "paused" ? "Resume" : "Pause";
  else pauseResumeBtn.textContent = currentStatus === "paused" ? "Resume" : "Pause";
  stopBtn.disabled = !isActive;

  if (voiceOrbPlayBtn && voiceOrbBadge) {
    voiceOrbPlayBtn.classList.toggle("is-playing", currentStatus === "playing");
    voiceOrbPlayBtn.classList.toggle("is-paused", currentStatus === "paused");
    voiceOrbPlayBtn.classList.toggle("is-loading", currentStatus === "loading");
    if (currentStatus === "playing") {
      voiceOrbPlayBtn.title = "Pause playback";
      voiceOrbPlayBtn.setAttribute("aria-label", "Pause playback");
    } else if (currentStatus === "paused") {
      voiceOrbPlayBtn.title = "Resume playback";
      voiceOrbPlayBtn.setAttribute("aria-label", "Resume playback");
    } else if (currentStatus === "loading") {
      voiceOrbPlayBtn.title = "Stop synthesizing";
      voiceOrbPlayBtn.setAttribute("aria-label", "Stop synthesizing");
    } else {
      voiceOrbPlayBtn.title = "Tap to play voice preview";
      voiceOrbPlayBtn.setAttribute("aria-label", "Play voice preview");
    }
    syncOrbProceduralMotion();
  }
}

// --- Procedural 2D Orthographic Projection of a 3D Lobed Rotating Sphere ---
// Each voice gets its own deterministic 3D lobe geometry (4–9 lobes, unique directions,
// amplitudes, and softness) so every voice has a distinct organic silhouette.
function hashVoiceSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeSeededRand(seed) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildVoiceLobes(voiceName) {
  const rand = makeSeededRand(hashVoiceSeed(voiceName || "en-US-Standard-C"));
  const count = 4 + Math.floor(rand() * 6); // 4 to 9 lobes per voice
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const sharpness = 1.7 + rand() * 1.4; // soft wide pillows to livelier blooms
  const lobes = [];
  for (let i = 0; i < count; i++) {
    // Fibonacci sphere distribution + seeded organic jitter
    const yBase = 1 - ((i + 0.5) / count) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - yBase * yBase));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.9;
    const x = Math.cos(theta) * radiusAtY + (rand() - 0.5) * 0.28;
    const y = yBase + (rand() - 0.5) * 0.28;
    const z = Math.sin(theta) * radiusAtY + (rand() - 0.5) * 0.28;
    const len = Math.hypot(x, y, z) || 1;
    lobes.push({
      x: x / len,
      y: y / len,
      z: z / len,
      amp: 0.26 + rand() * 0.24
    });
  }
  return {
    lobes,
    sharpness,
    initRotY: rand() * Math.PI * 2,
    initRotX: rand() * Math.PI * 2,
    initRotZ: rand() * Math.PI * 2
  };
}

let activeOrbShape = buildVoiceLobes("en-US-Standard-C");

function createOrbAnimState(shape) {
  return {
    rotY: shape.initRotY || 0.45,
    rotX: shape.initRotX || 0.35,
    rotZ: shape.initRotZ || 0.1,
    phase: Math.random() * Math.PI * 2,
    energy: 0.24,
    speed: 0.24,
    hovered: false,
    burstUntil: 0,
    dipUntil: 0,
    tapImpulse: 0,
    tapHoldUntil: 0
  };
}

const orbMotion = createOrbAnimState(activeOrbShape);
const orbImageCache = new Map();
const activePickerOrbs = new Map(); // element -> { canvas, shape, state, img, voice, visible, hoverTimer }
let sharedOrbRafId = null;
let sharedOrbLastTs = 0;

function getCachedOrbImage(voiceName, gender = "") {
  const key = `${voiceName}|${gender}`;
  if (orbImageCache.has(key)) return orbImageCache.get(key);
  const img = new Image();
  img.src = window.AudiblyVoices
    ? window.AudiblyVoices.getVoiceOrbDataUrl(voiceName, gender)
    : `icons/voices/${voiceName}.svg`;
  orbImageCache.set(key, img);
  return img;
}

function nudgeHeroOrb(strength = 0.6) {
  orbMotion.tapImpulse = Math.max(orbMotion.tapImpulse, strength);
  orbMotion.burstUntil = Math.max(orbMotion.burstUntil, performance.now() + 420);
  ensureSharedOrbLoop();
}

function stepOrbPhysics(state, ts, dt, isPlayingThis, isLoadingThis) {
  // NPC idle baseline: always gently breathing & rotating slightly
  let targetSpeed = 0.24;
  let targetEnergy = 0.24;

  if (isPlayingThis) {
    targetSpeed = 1.08;
    targetEnergy = 1.0;
  } else if (isLoadingThis) {
    targetSpeed = 1.75;
    targetEnergy = 0.92;
  } else if (state.hovered) {
    // 500ms speed-up burst right on mouseenter, then settles into lively hovered motion
    if (ts < state.burstUntil) {
      targetSpeed = 2.25;
      targetEnergy = 0.96;
    } else {
      targetSpeed = 0.92;
      targetEnergy = 0.72;
    }
  } else if (ts < state.dipUntil) {
    // 500ms slow-down dip right after mouseleave, then glides back to NPC idle
    targetSpeed = 0.05;
    targetEnergy = 0.08;
  } else if (ts < state.tapHoldUntil) {
    targetSpeed = 1.15;
    targetEnergy = 0.92;
  }

  state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 8.5);
  state.energy += (targetEnergy - state.energy) * Math.min(1, dt * 6.5);
  state.tapImpulse *= Math.exp(-dt * 4.8);

  const effSpeed = Math.max(0.03, state.speed + state.tapImpulse * 1.15);
  state.rotY += dt * 1.18 * effSpeed;
  state.rotX += dt * 0.74 * effSpeed;
  state.rotZ += dt * 0.32 * effSpeed;
  state.phase += dt * (1.2 + effSpeed * 1.9);
}

function rotateVec3(v, rx, ry, rz) {
  // Rotate around Y (yaw)
  const cy = Math.cos(ry), sy = Math.sin(ry);
  let x = v.x * cy + v.z * sy;
  let y = v.y;
  let z = -v.x * sy + v.z * cy;
  // Rotate around X (pitch)
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  y = y1; z = z1;
  // Rotate around Z (roll)
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return {
    x: x * cz - y * sz,
    y: x * sz + y * cz,
    z
  };
}

function draw3DLobedOrb(canvas, shape, state, imgEl, cssSize = 56, samples = 84) {
  if (!canvas || !canvas.getContext) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const targetPx = Math.round(cssSize * dpr);
  if (canvas.width !== targetPx || canvas.height !== targetPx) {
    canvas.width = targetPx;
    canvas.height = targetPx;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssSize, cssSize);

  const cx = cssSize / 2;
  const cy = cssSize / 2;
  const scaleFactor = cssSize / 56;

  // Breathing core radius + tap bounce (sized so lobes never hit the canvas edge)
  const breath = Math.sin(state.phase) * 0.055 * state.energy;
  const tapBounce = Math.sin(state.tapImpulse * Math.PI) * 0.085;
  const coreR = 16.2 * scaleFactor * (1 + breath + tapBounce);
  const lobeBoost = 1 + 0.24 * state.energy + 0.22 * state.tapImpulse;

  // Rotate all 3D lobes for the voice into camera space
  const rotated = shape.lobes.map((l) => ({
    ...rotateVec3(l, state.rotX, state.rotY, state.rotZ),
    amp: l.amp * lobeBoost
  }));

  // Smooth spherical Gaussian kernel + soft tanh cap for zero sharp edges
  const pts = new Array(samples);
  const maxR = 26.4 * scaleFactor;
  const kSharp = shape.sharpness || 2.2;
  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    const dx = Math.cos(theta);
    const dy = Math.sin(theta);
    let protrusion = 0;
    for (let k = 0; k < rotated.length; k++) {
      const lobe = rotated[k];
      const dot = dx * lobe.x + dy * lobe.y;
      const bump = Math.exp(-kSharp * (1 - dot));
      protrusion += lobe.amp * 0.65 * bump;
    }
    const rawR = coreR * (1 + protrusion);
    const r = maxR * Math.tanh(rawR / maxR);
    pts[i] = { x: cx + dx * r, y: cy + dy * r };
  }

  ctx.beginPath();
  for (let i = 0; i < samples; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % samples];
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5;
    if (i === 0) {
      const prev = pts[samples - 1];
      ctx.moveTo((prev.x + p0.x) * 0.5, (prev.y + p0.y) * 0.5);
    }
    ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
  }
  ctx.closePath();

  ctx.save();
  ctx.clip();

  if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
    const driftX = Math.sin(state.rotY) * 4.5 * scaleFactor;
    const driftY = Math.sin(state.rotX) * 4.5 * scaleFactor;
    const drawSize = cssSize * 1.48;
    const hueDrift = Math.sin(state.phase * 0.65) * 14 * state.energy;
    const satDrift = 1 + Math.sin(state.phase * 0.95 + 0.8) * 0.12 * state.energy;
    const brightDrift = 1 + Math.cos(state.phase * 0.75) * 0.05 * state.energy;
    if (state.energy > 0.1) {
      ctx.filter = `hue-rotate(${hueDrift.toFixed(1)}deg) saturate(${satDrift.toFixed(2)}) brightness(${brightDrift.toFixed(2)})`;
    }
    ctx.drawImage(
      imgEl,
      cx - drawSize / 2 + driftX,
      cy - drawSize / 2 + driftY,
      drawSize,
      drawSize
    );
    ctx.filter = "none";
  } else {
    const fallbackGrad = ctx.createLinearGradient(6, 6, cssSize - 6, cssSize - 6);
    fallbackGrad.addColorStop(0, "#a78bfa");
    fallbackGrad.addColorStop(0.5, "#6941c6");
    fallbackGrad.addColorStop(1, "#3b2678");
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, cssSize, cssSize);
  }

  for (let k = 0; k < rotated.length; k++) {
    const lobe = rotated[k];
    if (lobe.z > 0.15) {
      const lx = cx + lobe.x * coreR * 0.85;
      const ly = cy + lobe.y * coreR * 0.85;
      const rad = coreR * (0.48 + lobe.z * 0.25);
      const alpha = Math.min(0.28, lobe.z * 0.26);
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad);
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      g.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cssSize, cssSize);
    }
  }

  const coreShade = ctx.createRadialGradient(cx - 5 * scaleFactor, cy - 6 * scaleFactor, 2, cx, cy, 27 * scaleFactor);
  coreShade.addColorStop(0, "rgba(255, 255, 255, 0.2)");
  coreShade.addColorStop(0.62, "rgba(0, 0, 0, 0)");
  coreShade.addColorStop(1, "rgba(12, 8, 28, 0.16)");
  ctx.fillStyle = coreShade;
  ctx.fillRect(0, 0, cssSize, cssSize);

  ctx.restore();
  ctx.restore();
}

function renderOrbCanvasFrame() {
  draw3DLobedOrb(voiceOrbCanvas, activeOrbShape, orbMotion, popupVoiceOrb, 56, 96);
}

function tickAllOrbs(ts) {
  const dt = sharedOrbLastTs ? Math.min(0.05, (ts - sharedOrbLastTs) / 1000) : 0.016;
  sharedOrbLastTs = ts;

  const pickerOpen = voicePickerPanel && !voicePickerPanel.classList.contains("hidden");
  const mainVisible = configuredView && !configuredView.classList.contains("hidden");

  if (mainVisible && voiceOrbCanvas) {
    stepOrbPhysics(orbMotion, ts, dt, currentStatus === "playing", currentStatus === "loading");
    renderOrbCanvasFrame();
  }

  if (pickerOpen && activePickerOrbs.size > 0) {
    for (const entry of activePickerOrbs.values()) {
      if (!entry.visible) continue;
      const isHoverPlaying = currentIsHoverAutoplay && activeHoverVoiceKey === entry.key && (currentStatus === "playing" || currentStatus === "loading");
      stepOrbPhysics(entry.state, ts, dt, isHoverPlaying, false);
      draw3DLobedOrb(entry.canvas, entry.shape, entry.state, entry.img, 56, 60);
    }
  }

  sharedOrbRafId = window.requestAnimationFrame(tickAllOrbs);
}

function ensureSharedOrbLoop() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    renderOrbCanvasFrame();
    return;
  }
  if (!sharedOrbRafId) {
    sharedOrbLastTs = 0;
    sharedOrbRafId = window.requestAnimationFrame(tickAllOrbs);
  }
}

function syncOrbProceduralMotion(withTapImpulse = false) {
  if (withTapImpulse) {
    orbMotion.tapImpulse = 1;
    orbMotion.tapHoldUntil = performance.now() + 1800;
  }
  ensureSharedOrbLoop();
}

if (popupVoiceOrb) {
  popupVoiceOrb.addEventListener("load", () => {
    applyVoiceAccentColors();
    renderOrbCanvasFrame();
  });
}

let heroHoverPlayTimer = null;

async function stopHoverTriggeredSample() {
  if (!currentIsHoverAutoplay) return;
  currentIsHoverAutoplay = false;
  activeHoverVoiceKey = null;
  for (const [el] of activePickerOrbs) {
    el.classList.remove("is-hover-playing");
  }
  stopHostedSampleAudio();
  await chrome.runtime.sendMessage({ type: "STOP" });
  if (!chrome.runtime.id) {
    renderPlaybackState({ status: "idle", isSample: false, progress: 0, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
}

if (voiceOrbPlayBtn) {
  voiceOrbPlayBtn.addEventListener("mouseenter", () => {
    orbMotion.hovered = true;
    orbMotion.burstUntil = performance.now() + 500;
    orbMotion.dipUntil = 0;
    ensureSharedOrbLoop();

    clearTimeout(heroHoverPlayTimer);
    if (currentStatus === "idle" || currentStatus === "error") {
      heroHoverPlayTimer = setTimeout(() => {
        if (orbMotion.hovered && (currentStatus === "idle" || currentStatus === "error")) {
          const [languageCode, voiceName] = selectedVoiceVal.split("|");
          playVoiceSample(languageCode, voiceName, true);
        }
      }, 2000);
    }
  });
  voiceOrbPlayBtn.addEventListener("mouseleave", () => {
    clearTimeout(heroHoverPlayTimer);
    heroHoverPlayTimer = null;
    orbMotion.hovered = false;
    orbMotion.burstUntil = 0;
    orbMotion.dipUntil = performance.now() + 500;
    ensureSharedOrbLoop();
    if (currentIsHoverAutoplay) {
      stopHoverTriggeredSample();
    }
  });
}

// --- Hosted Pre-Generated Demo MP3s (10 phrases per voice, zero Gemini / zero TTS cost) ---
// Set this to your public bucket/CDN URL once generated via scripts/generate-demos.mjs
const DEMO_AUDIO_BASE_URL = "";

const ORB_DEMO_PHRASES = [
  { id: "line-01", text: "Welcome to Audibly! Highlight any paragraph on the web, right-click, and let your browser read it aloud naturally." },
  { id: "line-02", text: "On December 5th, 2026, revenue rose 14.8% to $2,450,000—beating Q3 estimates by nearly three-quarters of a million." },
  { id: "line-03", text: "The HTTPS API returns Base64 MP3 audio over JSON, keeping latency below 250 milliseconds across Chrome tabs." },
  { id: "line-04", text: "Although the thorough colonel read the draught through twice, he still wondered how to pronounce Worcestershire sauce." },
  { id: "line-05", text: "Wait—have you ever noticed how much easier it is to proofread an email when you actually hear it spoken back to you?" },
  { id: "line-06", text: "Bioluminescent phytoplankton illuminate coastal tides through an enzymatic reaction involving luciferin and oxygen." },
  { id: "line-07", text: "\"Grab your headphones,\" she laughed. \"We have a twenty-minute walk, and this long-form essay is finally getting good.\"" },
  { id: "line-08", text: "From Reykjavik to Kyoto and Buenos Aires, travelers rely on clear audio guides to explore unfamiliar neighborhoods." },
  { id: "line-09", text: "Breaking update: researchers unveiled a lightweight battery capable of charging from zero to eighty percent in under six minutes." },
  { id: "line-10", text: "Rain tapped softly against the windowpane as the kettle began to hum, turning a quiet afternoon into the perfect time to listen." }
];
let lastOrbPhraseIndex = -1;
let activeHostedSampleAudio = null;

function stopHostedSampleAudio() {
  if (activeHostedSampleAudio) {
    activeHostedSampleAudio.pause();
    activeHostedSampleAudio.src = "";
    activeHostedSampleAudio = null;
  }
}

function pickRandomOrbDemoPhrase() {
  let idx = Math.floor(Math.random() * ORB_DEMO_PHRASES.length);
  if (idx === lastOrbPhraseIndex) {
    idx = (idx + 1) % ORB_DEMO_PHRASES.length;
  }
  lastOrbPhraseIndex = idx;
  return ORB_DEMO_PHRASES[idx];
}

async function tryPlayHostedSampleMp3(voiceName, phrase) {
  if (!DEMO_AUDIO_BASE_URL) return false;
  const base = DEMO_AUDIO_BASE_URL.replace(/\/+$/, "");
  const url = `${base}/${encodeURIComponent(voiceName)}/${encodeURIComponent(phrase.id)}.mp3`;
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    stopHostedSampleAudio();
    const audio = new Audio(blobUrl);
    activeHostedSampleAudio = audio;
    audio.addEventListener("timeupdate", () => {
      if (audio.duration > 0) {
        renderPlaybackState({
          status: audio.paused ? "paused" : "playing",
          isSample: true,
          progress: audio.currentTime / audio.duration,
          totalChunks: 1,
          chunkIndex: 0,
          preview: phrase.text
        });
      }
    });
    audio.addEventListener("ended", () => {
      URL.revokeObjectURL(blobUrl);
      if (activeHostedSampleAudio === audio) activeHostedSampleAudio = null;
      renderPlaybackState({ status: "idle", isSample: false, progress: 0, totalChunks: 0, chunkIndex: 0, preview: "" });
    });
    await audio.play();
    renderPlaybackState({ status: "playing", isSample: true, progress: 0.02, totalChunks: 1, chunkIndex: 0, preview: phrase.text });
    return true;
  } catch {
    return false;
  }
}

async function playVoiceSample(languageCode, voiceName, fromHover = false) {
  if (!languageCode || !voiceName) return;
  const phrase = pickRandomOrbDemoPhrase();
  currentIsSample = true;
  currentIsHoverAutoplay = Boolean(fromHover);
  activeHoverVoiceKey = fromHover ? `${languageCode}|${voiceName}` : null;
  syncOrbProceduralMotion(true);
  previewText.textContent = `“${phrase.text}”`;

  // 1. Try pre-generated hosted MP3 first (zero Gemini, zero TTS API quota)
  if (await tryPlayHostedSampleMp3(voiceName, phrase)) {
    return;
  }

  // 2. Fallback: local browser preview or direct Google TTS (never uses Gemini polish)
  if (!chrome.runtime.id) {
    renderPlaybackState({ status: "playing", isSample: true, totalChunks: 1, chunkIndex: 0, preview: phrase.text });
  }
  const res = await chrome.runtime.sendMessage({
    type: "SPEAK_TEXT",
    text: phrase.text,
    isSample: true,
    voiceOverride: { provider: activeProvider, languageCode, voiceName }
  });
  if (!res?.ok && res?.error) {
    orbMotion.tapHoldUntil = 0;
    currentIsHoverAutoplay = false;
    activeHoverVoiceKey = null;
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
}

async function playSelectedVoiceSample() {
  if (!selectedVoiceVal) return;
  const [languageCode, voiceName] = selectedVoiceVal.split("|");
  await playVoiceSample(languageCode, voiceName, false);
}

if (voiceOrbPlayBtn) {
  voiceOrbPlayBtn.addEventListener("click", async () => {
    clearTimeout(heroHoverPlayTimer);
    heroHoverPlayTimer = null;
    currentIsHoverAutoplay = false;
    activeHoverVoiceKey = null;
    syncOrbProceduralMotion(true);
    if (activeHostedSampleAudio) {
      if (!activeHostedSampleAudio.paused) {
        orbMotion.tapHoldUntil = 0;
        activeHostedSampleAudio.pause();
        renderPlaybackState({
          status: "paused",
          isSample: true,
          progress: activeHostedSampleAudio.duration ? activeHostedSampleAudio.currentTime / activeHostedSampleAudio.duration : 0,
          totalChunks: 1,
          chunkIndex: 0,
          preview: previewText.textContent.replace(/^“|”$/g, "")
        });
      } else {
        await activeHostedSampleAudio.play();
        renderPlaybackState({
          status: "playing",
          isSample: true,
          progress: activeHostedSampleAudio.duration ? activeHostedSampleAudio.currentTime / activeHostedSampleAudio.duration : 0,
          totalChunks: 1,
          chunkIndex: 0,
          preview: previewText.textContent.replace(/^“|”$/g, "")
        });
      }
      return;
    }
    if (currentStatus === "playing") {
      orbMotion.tapHoldUntil = 0;
      await chrome.runtime.sendMessage({ type: "PAUSE" });
      if (!chrome.runtime.id) {
        renderPlaybackState({ status: "paused", isSample: currentIsSample, totalChunks: 0, chunkIndex: 0, preview: previewText.textContent.replace(/^“|”$/g, "") });
      }
      return;
    }
    if (currentStatus === "paused") {
      await chrome.runtime.sendMessage({ type: "RESUME" });
      if (!chrome.runtime.id) {
        renderPlaybackState({ status: "playing", isSample: currentIsSample, totalChunks: 0, chunkIndex: 0, preview: previewText.textContent.replace(/^“|”$/g, "") });
      }
      return;
    }
    if (currentStatus === "loading") {
      orbMotion.tapHoldUntil = 0;
      await chrome.runtime.sendMessage({ type: "STOP" });
      return;
    }
    await playSelectedVoiceSample();
  });
}

pauseResumeBtn.addEventListener("click", async () => {
  nudgeHeroOrb(0.55);
  currentIsHoverAutoplay = false;
  if (activeHostedSampleAudio) {
    if (!activeHostedSampleAudio.paused) {
      activeHostedSampleAudio.pause();
      renderPlaybackState({
        status: "paused",
        isSample: true,
        progress: activeHostedSampleAudio.duration ? activeHostedSampleAudio.currentTime / activeHostedSampleAudio.duration : 0,
        totalChunks: 1,
        chunkIndex: 0,
        preview: previewText.textContent.replace(/^“|”$/g, "")
      });
    } else {
      await activeHostedSampleAudio.play();
      renderPlaybackState({
        status: "playing",
        isSample: true,
        progress: activeHostedSampleAudio.duration ? activeHostedSampleAudio.currentTime / activeHostedSampleAudio.duration : 0,
        totalChunks: 1,
        chunkIndex: 0,
        preview: previewText.textContent.replace(/^“|”$/g, "")
      });
    }
    return;
  }
  if (currentStatus === "playing") {
    await chrome.runtime.sendMessage({ type: "PAUSE" });
  } else if (currentStatus === "paused") {
    await chrome.runtime.sendMessage({ type: "RESUME" });
  }
});

stopBtn.addEventListener("click", async () => {
  nudgeHeroOrb(0.45);
  currentIsHoverAutoplay = false;
  activeHoverVoiceKey = null;
  stopHostedSampleAudio();
  await chrome.runtime.sendMessage({ type: "STOP" });
  if (!chrome.runtime.id) {
    renderPlaybackState({ status: "idle", isSample: false, progress: 0, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

readSelectionBtn.addEventListener("click", async () => {
  nudgeHeroOrb(0.75);
  currentIsHoverAutoplay = false;
  const res = await chrome.runtime.sendMessage({ type: "READ_ACTIVE_TAB", selectionOnly: true });
  if (!res?.ok && res?.error) {
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

readPageBtn.addEventListener("click", async () => {
  nudgeHeroOrb(0.75);
  currentIsHoverAutoplay = false;
  const res = await chrome.runtime.sendMessage({ type: "READ_ACTIVE_TAB", selectionOnly: false });
  if (!res?.ok && res?.error) {
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

polishReadBtn.addEventListener("click", async () => {
  nudgeHeroOrb(0.85);
  currentIsHoverAutoplay = false;
  polishReadBtn.disabled = true;
  const labelSpan = polishReadBtn.querySelector("span");
  if (labelSpan) labelSpan.textContent = "Polishing with Gemini…";
  try {
    const res = await chrome.runtime.sendMessage({ type: "POLISH_AND_READ_TAB" });
    if (!res?.ok && res?.error) {
      renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
    }
  } finally {
    polishReadBtn.disabled = false;
    if (labelSpan) labelSpan.textContent = "Polish with Gemini & Read Selection";
  }
});

// --- Custom 2-Column Visual Voice Picker Grid ---
let pickerObserver = null;

function shortVoiceTierTag(voiceName, voiceObj = null) {
  if (voiceObj?.provider === "amazon" || (voiceName || "").startsWith("polly:")) {
    const eng = (voiceObj?.engine || (voiceName || "").split(":")[1] || "neural").toLowerCase();
    if (eng === "generative") return "Generative";
    if (eng === "standard") return "Standard";
    return "Neural";
  }
  if (voiceObj?.provider === "openai-compat" || activeProvider === "openai-compat") return "OpenAI";
  const lower = (voiceName || "").toLowerCase();
  if (lower.includes("chirp3-hd") || /-chirp\d*-hd-/.test(lower) || lower.includes("chirp")) return "Chirp3 HD";
  if (lower.includes("neural2")) return "Neural2";
  if (lower.includes("wavenet")) return "WaveNet";
  return "Standard";
}

function formatCleanVoiceName(voiceName, gender = "") {
  if (window.AudiblyVoices?.formatCleanDisplayName) {
    return window.AudiblyVoices.formatCleanDisplayName(voiceName, gender);
  }
  if (!voiceName) return "";
  const chirpMatch = voiceName.match(/Chirp\d*-HD-(.+)$/i);
  if (chirpMatch) return chirpMatch[1];
  const letterMatch = voiceName.match(/-(Standard|Wavenet|Neural2)-([A-Z0-9]+)$/i);
  if (letterMatch) return `Voice ${letterMatch[2]}`;
  return voiceName.replace(/^en-[A-Z]{2}-/, "");
}

function getSelectedVoiceObject() {
  return allPopupVoices.find((v) => `${v.languageCode}|${v.name}` === selectedVoiceVal) || allPopupVoices[0] || null;
}

function updateSelectedVoiceLabel() {
  if (!selectedVoiceLabel) return;
  const v = getSelectedVoiceObject();
  if (v && window.AudiblyVoices) {
    selectedVoiceLabel.textContent = window.AudiblyVoices.formatRealVoiceLabel(v);
  } else {
    const [, name] = (selectedVoiceVal || "en-US|en-US-Standard-C").split("|");
    selectedVoiceLabel.textContent = name || "en-US-Standard-C";
  }
}

function populatePopupVoices(voiceList, selectedVal) {
  allPopupVoices = Array.isArray(voiceList) ? voiceList : [];
  if (selectedVal && allPopupVoices.some((v) => `${v.languageCode}|${v.name}` === selectedVal)) {
    selectedVoiceVal = selectedVal;
  } else if (allPopupVoices.length > 0) {
    selectedVoiceVal = `${allPopupVoices[0].languageCode}|${allPopupVoices[0].name}`;
  }
  const active = getSelectedVoiceObject();
  selectedVoiceGender = active?.gender || "";
  updateSelectedVoiceLabel();
}

function syncPopupVoiceOrb() {
  if (!popupVoiceOrb || !selectedVoiceVal) return;
  const [, voiceName] = selectedVoiceVal.split("|");
  const active = getSelectedVoiceObject();
  selectedVoiceGender = active?.gender || selectedVoiceGender || "";
  if (voiceName) {
    activeOrbShape = buildVoiceLobes(voiceName);
    orbMotion.rotY = activeOrbShape.initRotY;
    orbMotion.rotX = activeOrbShape.initRotX;
    orbMotion.rotZ = activeOrbShape.initRotZ;
    popupVoiceOrb.src = window.AudiblyVoices
      ? window.AudiblyVoices.getVoiceOrbDataUrl(voiceName, selectedVoiceGender)
      : `icons/voices/${voiceName}.svg`;
    applyVoiceAccentColors();
    renderOrbCanvasFrame();
  }
}

function clearPickerOrbs() {
  for (const entry of activePickerOrbs.values()) {
    clearTimeout(entry.hoverTimer);
  }
  activePickerOrbs.clear();
  if (pickerObserver) {
    pickerObserver.disconnect();
    pickerObserver = null;
  }
}

function syncPickerFilterChrome() {
  if (voiceSearchInput) {
    const count = allPopupVoices.length;
    if (activeProvider === "openai-compat") {
      voiceSearchInput.placeholder = `Search ${count} OpenAI voices (e.g. Nova, Warm, Female)…`;
    } else if (activeProvider === "amazon") {
      voiceSearchInput.placeholder = `Search ${count} Amazon Polly voices (e.g. Ruth, Neural, UK)…`;
    } else {
      voiceSearchInput.placeholder = `Search ${count} Google voices (e.g. Neural2, GB, Female)…`;
    }
  }
  if (voiceFilterPills) {
    if (activeProvider === "openai-compat") {
      voiceFilterPills.classList.add("hidden");
    } else {
      voiceFilterPills.classList.remove("hidden");
      const wavenetPill = voiceFilterPills.querySelector('[data-filter="wavenet"]');
      const neuralPill = voiceFilterPills.querySelector('[data-filter="neural2"]');
      const chirpPill = voiceFilterPills.querySelector('[data-filter="chirp3"]');
      if (activeProvider === "amazon") {
        if (wavenetPill) wavenetPill.classList.add("hidden");
        if (neuralPill) neuralPill.textContent = "Neural";
        if (chirpPill) chirpPill.textContent = "Generative";
      } else {
        if (wavenetPill) wavenetPill.classList.remove("hidden");
        if (neuralPill) neuralPill.textContent = "Neural2";
        if (chirpPill) chirpPill.textContent = "Chirp3 HD";
      }
    }
  }
}

function renderVoicePickerGrid() {
  if (!voicePickerList) return;
  syncPickerFilterChrome();
  clearPickerOrbs();
  voicePickerList.innerHTML = "";

  const q = (voiceSearchInput?.value || "").trim().toLowerCase();
  const filtered = allPopupVoices.filter((v) => {
    const nameLower = (v.name || "").toLowerCase();
    if (activePickerFilter !== "all") {
      if (activePickerFilter.startsWith("en-")) {
        if (v.languageCode !== activePickerFilter) return false;
      } else if (activePickerFilter === "chirp3") {
        if (!nameLower.includes("chirp") && v.engine !== "generative") return false;
      } else if (activePickerFilter === "neural2") {
        if (!nameLower.includes("neural2") && v.engine !== "neural") return false;
      } else if (activePickerFilter === "standard") {
        if (!nameLower.includes("standard") && v.engine !== "standard") return false;
      } else if (!nameLower.includes(activePickerFilter)) {
        return false;
      }
    }
    if (activeGenderFilter !== "all") {
      const g = (v.gender || v.ssmlGender || "").toLowerCase();
      if (g !== activeGenderFilter) return false;
    }
    if (q) {
      const label = window.AudiblyVoices ? window.AudiblyVoices.formatRealVoiceLabel(v).toLowerCase() : nameLower;
      return nameLower.includes(q) || label.includes(q) || (v.languageCode || "").toLowerCase().includes(q) || (v.gender || "").toLowerCase().includes(q);
    }
    return true;
  });

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "picker-empty";
    empty.textContent = "No voices match that filter.";
    voicePickerList.appendChild(empty);
    return;
  }

  if (typeof IntersectionObserver !== "undefined") {
    pickerObserver = new IntersectionObserver((entries) => {
      for (const ioEntry of entries) {
        const item = activePickerOrbs.get(ioEntry.target);
        if (item) item.visible = ioEntry.isIntersecting;
      }
    }, { root: voicePickerList, rootMargin: "80px 0px" });
  }

  for (const v of filtered) {
    const key = `${v.languageCode}|${v.name}`;
    const isSelected = key === selectedVoiceVal;
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = `picker-row${isSelected ? " selected" : ""}`;
    tile.setAttribute("role", "option");
    tile.setAttribute("aria-selected", String(isSelected));
    tile.dataset.voiceKey = key;

    const orbWrap = document.createElement("div");
    orbWrap.className = "picker-orb-wrap";

    const canvas = document.createElement("canvas");
    canvas.className = "picker-orb-canvas";
    canvas.width = 112;
    canvas.height = 112;
    canvas.setAttribute("aria-hidden", "true");

    const badge = document.createElement("span");
    badge.className = "picker-orb-hover-badge";
    badge.setAttribute("aria-hidden", "true");
    badge.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="3.8" height="14" rx="1.9"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.9"/></svg>`;

    orbWrap.appendChild(canvas);
    orbWrap.appendChild(badge);

    const meta = document.createElement("div");
    meta.className = "picker-row-meta";
    const nameEl = document.createElement("div");
    nameEl.className = "picker-row-name";
    nameEl.textContent = formatCleanVoiceName(v.name, v.gender || v.ssmlGender || "");
    nameEl.title = v.name;

    const subEl = document.createElement("div");
    subEl.className = "picker-row-sub";
    const rawGender = (v.gender || v.ssmlGender || "").toLowerCase();
    const genderLabel = rawGender === "male" ? "Male" : (rawGender === "female" ? "Female" : "");
    const regionCode = (v.languageCode || "").replace(/^en-/i, "");
    const regionText = document.createElement("span");
    regionText.textContent = genderLabel ? `${regionCode} · ${genderLabel}` : regionCode;
    const tierTag = document.createElement("span");
    tierTag.className = "picker-tier-tag";
    tierTag.textContent = shortVoiceTierTag(v.name, v);
    subEl.appendChild(regionText);
    subEl.appendChild(tierTag);

    meta.appendChild(nameEl);
    meta.appendChild(subEl);
    tile.appendChild(orbWrap);
    tile.appendChild(meta);

    const shape = buildVoiceLobes(v.name);
    const state = createOrbAnimState(shape);
    const img = getCachedOrbImage(v.name, v.gender || "");
    const entry = { key, canvas, shape, state, img, voice: v, visible: !pickerObserver, hoverTimer: null };
    activePickerOrbs.set(tile, entry);

    if (pickerObserver) {
      pickerObserver.observe(tile);
    }

    // NPC hover physics (+500ms burst, 2s hover autoplay, -500ms dip + stop on leave)
    tile.addEventListener("mouseenter", () => {
      state.hovered = true;
      state.burstUntil = performance.now() + 500;
      state.dipUntil = 0;
      ensureSharedOrbLoop();

      clearTimeout(entry.hoverTimer);
      entry.hoverTimer = setTimeout(async () => {
        if (!state.hovered) return;
        for (const [el] of activePickerOrbs) el.classList.remove("is-hover-playing");
        tile.classList.add("is-hover-playing");
        await playVoiceSample(v.languageCode, v.name, true);
      }, 2000);
    });

    tile.addEventListener("mouseleave", () => {
      clearTimeout(entry.hoverTimer);
      entry.hoverTimer = null;
      state.hovered = false;
      state.burstUntil = 0;
      state.dipUntil = performance.now() + 500;
      tile.classList.remove("is-hover-playing");
      ensureSharedOrbLoop();
      if (currentIsHoverAutoplay && activeHoverVoiceKey === key) {
        stopHoverTriggeredSample();
      }
    });

    tile.addEventListener("click", async () => {
      clearTimeout(entry.hoverTimer);
      entry.hoverTimer = null;
      currentIsHoverAutoplay = false;
      activeHoverVoiceKey = null;
      selectedVoiceVal = key;
      selectedVoiceGender = v.gender || "";
      updateSelectedVoiceLabel();
      syncPopupVoiceOrb();
      closeVoicePicker();
      if (activeProvider === "amazon") {
        await chrome.storage.local.set({ awsLanguageCode: v.languageCode, awsVoiceName: v.name, languageCode: v.languageCode, voiceName: v.name });
      } else if (activeProvider === "openai-compat") {
        await chrome.storage.local.set({ customVoice: v.name, voiceName: v.name });
      } else {
        await chrome.storage.local.set({ languageCode: v.languageCode, voiceName: v.name });
      }
      await playSelectedVoiceSample();
    });

    voicePickerList.appendChild(tile);
    draw3DLobedOrb(canvas, shape, state, img, 56, 60);
  }

  ensureSharedOrbLoop();
}

function openVoicePicker() {
  if (!voicePickerPanel) return;
  nudgeHeroOrb(0.65);
  settingsPanel.classList.add("hidden");
  configuredView.classList.add("hidden");
  voicePickerPanel.classList.remove("hidden");
  if (voicePickerTrigger) voicePickerTrigger.setAttribute("aria-expanded", "true");
  renderVoicePickerGrid();
}

function closeVoicePicker() {
  if (!voicePickerPanel) return;
  if (currentIsHoverAutoplay) {
    stopHoverTriggeredSample();
  }
  clearPickerOrbs();
  voicePickerPanel.classList.add("hidden");
  if (voicePickerTrigger) voicePickerTrigger.setAttribute("aria-expanded", "false");
  (hasConfiguredKey ? configuredView : unconfiguredView).classList.remove("hidden");
  nudgeHeroOrb(0.45);
}

if (voicePickerTrigger) {
  voicePickerTrigger.addEventListener("click", openVoicePicker);
}

if (closeVoicePickerBtn) {
  closeVoicePickerBtn.addEventListener("click", closeVoicePicker);
}

if (voiceSearchInput) {
  voiceSearchInput.addEventListener("input", () => renderVoicePickerGrid());
}

if (voiceFilterPills) {
  voiceFilterPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".picker-pill");
    if (!btn) return;
    activePickerFilter = btn.dataset.filter || "all";
    for (const pill of voiceFilterPills.querySelectorAll(".picker-pill")) {
      pill.classList.toggle("active", pill === btn);
    }
    renderVoicePickerGrid();
  });
}

if (voiceGenderPills) {
  voiceGenderPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".picker-pill");
    if (!btn) return;
    activeGenderFilter = btn.dataset.gender || "all";
    for (const pill of voiceGenderPills.querySelectorAll(".picker-pill")) {
      pill.classList.toggle("active", pill === btn);
    }
    renderVoicePickerGrid();
  });
}

speedSlider.addEventListener("input", () => {
  speedValue.textContent = `${Number(speedSlider.value).toFixed(2)}×`;
  nudgeHeroOrb(0.45);
});

speedSlider.addEventListener("change", async () => {
  nudgeHeroOrb(0.6);
  await chrome.storage.local.set({ speakingRate: Number(speedSlider.value) });
});

function syncGuardStateLabel() {
  if (!guardStateText) return;
  const isOn = Boolean(freeTierGuardToggle?.checked);
  guardStateText.textContent = isOn ? "On" : "Off";
  guardStateText.className = `guard-state ${isOn ? "on" : "off"}`;
}

function setConnectionState(mode) {
  // mode: "connected" | "disconnected" | "troubleshoot"
  if (!connectionStatusPill || !connectionStatusText) return;
  if (mode === "troubleshoot") {
    connectionStatusPill.classList.add("hidden");
    if (troubleshootBtn) troubleshootBtn.classList.remove("hidden");
  } else {
    connectionStatusPill.classList.remove("hidden");
    connectionStatusPill.className = `conn-pill ${mode === "connected" ? "connected" : "disconnected"}`;
    connectionStatusText.textContent = mode === "connected" ? "Connected" : "Disconnected";
    if (troubleshootBtn) troubleshootBtn.classList.add("hidden");
  }
}

if (usageToggleBtn && usageDetails) {
  usageToggleBtn.addEventListener("click", () => {
    nudgeHeroOrb(0.45);
    const isExpanded = usageToggleBtn.getAttribute("aria-expanded") === "true";
    const next = !isExpanded;
    usageToggleBtn.setAttribute("aria-expanded", String(next));
    usageDetails.classList.toggle("hidden", !next);
  });
}

if (closeTroubleshootBtn && troubleshootBox) {
  closeTroubleshootBtn.addEventListener("click", () => {
    troubleshootBox.classList.add("hidden");
  });
}

async function runGeminiTroubleshooting() {
  if (troubleshootBtn) {
    troubleshootBtn.disabled = true;
    const labelSpan = troubleshootBtn.querySelector("span:last-child");
    if (labelSpan) labelSpan.textContent = "Checking…";
  }
  if (troubleshootBox) troubleshootBox.classList.remove("hidden");
  if (troubleshootEngine) troubleshootEngine.textContent = "Gemini Diagnostics";
  if (troubleshootMessage) troubleshootMessage.textContent = "Inspecting your Google Cloud TTS connection and recent playback state…";

  try {
    if (!chrome.runtime.id) {
      // Local browser preview mode feedback
      setConnectionState(hasConfiguredKey ? "connected" : "disconnected");
      if (troubleshootEngine) troubleshootEngine.textContent = "Gemini Diagnostics (Preview)";
      if (troubleshootMessage) {
        troubleshootMessage.textContent = hasConfiguredKey
          ? "Connected to Google Cloud Text-to-Speech. Free Tier Protection is active and your selected voice is ready to read aloud."
          : "Disconnected: no Google Cloud API key is saved yet. Open Setup to connect your free-tier key.";
      }
      return;
    }

    const res = await chrome.runtime.sendMessage({ type: "TROUBLESHOOT_CONNECTION" });
    if (res?.ok) {
      setConnectionState(res.connected ? "connected" : (hasConfiguredKey ? "troubleshoot" : "disconnected"));
      if (troubleshootEngine) {
        troubleshootEngine.textContent = res.engine === "gemini-nano"
          ? "Gemini in Chrome Diagnostics"
          : "Connection Diagnostics";
      }
      if (troubleshootMessage) {
        troubleshootMessage.textContent = res.feedback || res.detail || "Check complete.";
      }
    } else {
      setConnectionState(hasConfiguredKey ? "troubleshoot" : "disconnected");
      if (troubleshootMessage) {
        troubleshootMessage.textContent = res?.error || "Could not complete diagnostics. Try opening Setup to re-verify your API key.";
      }
    }
  } catch (err) {
    setConnectionState(hasConfiguredKey ? "troubleshoot" : "disconnected");
    if (troubleshootMessage) {
      troubleshootMessage.textContent = `Diagnostic error: ${err?.message || "Unable to reach extension background."}`;
    }
  } finally {
    if (troubleshootBtn) {
      troubleshootBtn.disabled = false;
      const labelSpan = troubleshootBtn.querySelector("span:last-child");
      if (labelSpan) labelSpan.textContent = "Troubleshoot";
    }
  }
}

if (troubleshootBtn) {
  troubleshootBtn.addEventListener("click", runGeminiTroubleshooting);
}

// Allow press-and-hold on Connected / Disconnected pill to initiate Gemini troubleshooting with confirmation
if (connectionStatusPill && troubleshootConfirmModal) {
  let holdTimer = null;
  const startHold = () => {
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      troubleshootConfirmModal.classList.remove("hidden");
    }, 550);
  };
  const cancelHold = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
  };
  connectionStatusPill.addEventListener("pointerdown", startHold);
  connectionStatusPill.addEventListener("pointerup", cancelHold);
  connectionStatusPill.addEventListener("pointerleave", cancelHold);
  connectionStatusPill.addEventListener("pointercancel", cancelHold);
  connectionStatusPill.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      troubleshootConfirmModal.classList.remove("hidden");
    }
  });
}

if (cancelTroubleshootConfirmBtn && troubleshootConfirmModal) {
  cancelTroubleshootConfirmBtn.addEventListener("click", () => {
    troubleshootConfirmModal.classList.add("hidden");
  });
}

if (troubleshootConfirmModal) {
  troubleshootConfirmModal.addEventListener("click", (e) => {
    if (e.target === troubleshootConfirmModal) {
      troubleshootConfirmModal.classList.add("hidden");
    }
  });
}

if (runTroubleshootConfirmBtn && troubleshootConfirmModal) {
  runTroubleshootConfirmBtn.addEventListener("click", async () => {
    troubleshootConfirmModal.classList.add("hidden");
    await runGeminiTroubleshooting();
  });
}

freeTierGuardToggle.addEventListener("change", async () => {
  nudgeHeroOrb(0.5);
  syncGuardStateLabel();
  await chrome.storage.local.set({ freeTierGuard: freeTierGuardToggle.checked });
});

autoSendToggle.addEventListener("change", async () => {
  nudgeHeroOrb(0.45);
  await chrome.storage.local.set({ autoSendContextMenu: autoSendToggle.checked });
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "PLAYBACK_STATE" && msg.state) {
    renderPlaybackState(msg.state);
    chrome.storage.local.get("usage").then(({ usage }) => renderUsage(usage));
  }
});

async function init() {
  const data = await chrome.storage.local.get([
    "apiKey",
    "ttsProvider",
    "customApiBaseUrl",
    "customApiKey",
    "customModel",
    "customVoice",
    "awsAccessKeyId",
    "awsSecretAccessKey",
    "awsRegion",
    "awsVoiceName",
    "awsLanguageCode",
    "languageCode",
    "voiceName",
    "speakingRate",
    "pitch",
    "usage",
    "awsUsage",
    "openaiUsage",
    "freeTierLimits",
    "freeTierGuard",
    "autoSendContextMenu",
    "autoPolishBeforeRead",
    "showOverlay",
    "dimOverlayOnBrowse",
    "theme",
    "cachedFreeVoices",
    "cachedAmazonVoices"
  ]);

  const theme = data.theme || "light";
  applyTheme(theme);
  darkThemeToggle.checked = theme === "dark";

  activeProvider = data.ttsProvider === "openai-compat"
    ? "openai-compat"
    : (data.ttsProvider === "amazon" ? "amazon" : "google");
  if (providerSelect) providerSelect.value = activeProvider;
  if (customProviderFields) customProviderFields.classList.toggle("hidden", activeProvider !== "openai-compat");
  if (customBaseUrlInput) customBaseUrlInput.value = data.customApiBaseUrl || "https://api.openai.com/v1";
  if (customApiKeyInput) customApiKeyInput.value = data.customApiKey || "";
  if (customModelInput) customModelInput.value = data.customModel || "tts-1";
  if (customVoiceInput) customVoiceInput.value = data.customVoice || "nova";

  if (data.freeTierLimits && Number(data.freeTierLimits.standardLimit) > 0) {
    effectiveLimits = data.freeTierLimits;
  }

  const pitch = Number(data.pitch) || 0;
  pitchSlider.value = String(pitch);
  pitchValue.textContent = `${pitch > 0 ? "+" : ""}${pitch.toFixed(1)} st`;
  autoPolishToggle.checked = Boolean(data.autoPolishBeforeRead);
  if (mainAutoPolishToggle) mainAutoPolishToggle.checked = Boolean(data.autoPolishBeforeRead);
  showOverlayToggle.checked = data.showOverlay !== false;
  dimOverlayToggle.checked = data.dimOverlayOnBrowse !== false;

  const hasAnyProvider =
    Boolean((data.apiKey || "").trim()) ||
    Boolean((data.customApiKey || "").trim()) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(data.customApiBaseUrl || "") ||
    Boolean((data.awsAccessKeyId || "").trim() && (data.awsSecretAccessKey || "").trim());
  hasConfiguredKey = hasAnyProvider;
  if (!hasAnyProvider) {
    unconfiguredView.classList.remove("hidden");
    configuredView.classList.add("hidden");
    return;
  }

  unconfiguredView.classList.add("hidden");
  configuredView.classList.remove("hidden");

  await switchPopupProvider(activeProvider, false);
  ensureSharedOrbLoop();

  const rate = Number(data.speakingRate) || 1.0;
  speedSlider.value = String(rate);
  speedValue.textContent = `${rate.toFixed(2)}×`;

  freeTierGuardToggle.checked = data.freeTierGuard !== false;
  syncGuardStateLabel();
  autoSendToggle.checked = data.autoSendContextMenu !== false;

  const res = await chrome.runtime.sendMessage({ type: "GET_STATE" });
  if (res?.state) {
    renderPlaybackState(res.state);
  }

  // Quietly refresh adaptive free-tier limits & live voices once per 24h in background
  if (chrome.runtime.id) {
    chrome.runtime.sendMessage({ type: "SYNC_FREE_TIER_LIMITS" }).then((lres) => {
      if (lres?.limits) {
        effectiveLimits = lres.limits;
        renderUsage(data.usage, data.awsUsage, data.openaiUsage);
      }
    }).catch(() => {});

    if (activeProvider === "google" || activeProvider === "amazon") {
      chrome.runtime.sendMessage({ type: "SYNC_VOICES", provider: activeProvider }).then((vres) => {
        if (vres?.ok && Array.isArray(vres.voices) && !vres.fromCache) {
          switchPopupProvider(activeProvider, false);
        }
      }).catch(() => {});
    }
  }
}

init();
