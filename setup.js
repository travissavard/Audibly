const apiKeyInput = document.getElementById("apiKeyInput");
const toggleVisibilityBtn = document.getElementById("toggleVisibilityBtn");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const testVoiceBtn = document.getElementById("testVoiceBtn");
const clearKeyBtn = document.getElementById("clearKeyBtn");
const statusMsg = document.getElementById("statusMsg");
const missingNotice = document.getElementById("missingNotice");
const moveNoticeBox = document.getElementById("moveNotice");

// --- Hosted Demo Voice Audio (14 voices x 10 phrases = 140 MP3s) ---
// Set this to your public Google Cloud Storage or Firebase Storage bucket URL after running scripts/generate-demos.mjs
// Example: "https://storage.googleapis.com/audibly-voice-demos/demos"
const DEMO_AUDIO_BASE_URL = "";

const DEMO_PHRASES = [
  { id: "line-01", title: "1. Natural Article Intro", text: "Welcome to Audibly! Highlight any paragraph on the web, right-click, and let your browser read it aloud naturally." },
  { id: "line-02", title: "2. Numbers, Dates & Currency", text: "On December 5th, 2026, revenue rose 14.8% to $2,450,000—beating Q3 estimates by nearly three-quarters of a million." },
  { id: "line-03", title: "3. Tech Acronyms & URLs", text: "The HTTPS API returns Base64 MP3 audio over JSON, keeping latency below 250 milliseconds across Chrome tabs." },
  { id: "line-04", title: "4. Tricky English Pronunciations", text: "Although the thorough colonel read the draught through twice, he still wondered how to pronounce Worcestershire sauce." },
  { id: "line-05", title: "5. Expressive Question & Rhythm", text: "Wait—have you ever noticed how much easier it is to proofread an email when you actually hear it spoken back to you?" },
  { id: "line-06", title: "6. Science & Vocabulary", text: "Bioluminescent phytoplankton illuminate coastal tides through an enzymatic reaction involving luciferin and oxygen." },
  { id: "line-07", title: "7. Conversational Dialogue", text: "\"Grab your headphones,\" she laughed. \"We have a twenty-minute walk, and this long-form essay is finally getting good.\"" },
  { id: "line-08", title: "8. Geography & Proper Nouns", text: "From Reykjavik to Kyoto and Buenos Aires, travelers rely on clear audio guides to explore unfamiliar neighborhoods." },
  { id: "line-09", title: "9. Fast-Paced News Summary", text: "Breaking update: researchers unveiled a lightweight battery capable of charging from zero to eighty percent in under six minutes." },
  { id: "line-10", title: "10. Calm Storytelling", text: "Rain tapped softly against the windowpane as the kettle began to hum, turning a quiet afternoon into the perfect time to listen." }
];

const VOICE_CATEGORY_DOM = {
  standard: {
    list: document.getElementById("standardVoiceList"),
    search: document.getElementById("standardVoiceSearch"),
    pills: document.getElementById("standardFilterPills")
  },
  wavenet: {
    list: document.getElementById("wavenetVoiceList"),
    search: document.getElementById("wavenetVoiceSearch"),
    pills: document.getElementById("wavenetFilterPills")
  },
  neural2: {
    list: document.getElementById("neural2VoiceList"),
    search: document.getElementById("neural2VoiceSearch"),
    pills: document.getElementById("neural2FilterPills")
  },
  chirp3: {
    list: document.getElementById("chirp3VoiceList"),
    search: document.getElementById("chirp3VoiceSearch"),
    pills: document.getElementById("chirp3FilterPills")
  }
};
const voicePreviewStatus = document.getElementById("voicePreviewStatus");

const voiceScriptPopover = document.getElementById("voiceScriptPopover");
const scriptPopoverVoiceLabel = document.getElementById("scriptPopoverVoiceLabel");
const scriptPopoverList = document.getElementById("scriptPopoverList");
const closeScriptPopoverBtn = document.getElementById("closeScriptPopoverBtn");

let activeDemoAudio = null;
let lastPhraseIndex = -1;

function showVoicePreviewStatus(text, type = "info") {
  voicePreviewStatus.textContent = text;
  voicePreviewStatus.className = `status ${type}`;
  voicePreviewStatus.classList.remove("hidden");
}

function stopActiveDemoAudio() {
  if (activeDemoAudio) {
    activeDemoAudio.pause();
    activeDemoAudio.src = "";
    activeDemoAudio = null;
  }
}

function pickRandomPhrase() {
  let idx = Math.floor(Math.random() * DEMO_PHRASES.length);
  if (idx === lastPhraseIndex) {
    idx = (idx + 1) % DEMO_PHRASES.length;
  }
  lastPhraseIndex = idx;
  return DEMO_PHRASES[idx];
}

async function tryFetchHostedDemoAudio(voiceName, phraseId) {
  if (!DEMO_AUDIO_BASE_URL) return null;
  const base = DEMO_AUDIO_BASE_URL.replace(/\/+$/, "");
  const url = `${base}/${encodeURIComponent(voiceName)}/${encodeURIComponent(phraseId)}.mp3`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function formatOrbitTokenText(totalTokens) {
  const exact = Math.max(0, Math.round(Number(totalTokens) || 0));
  const abbrevK = (exact / 1000).toFixed(exact >= 10000 ? 1 : 2);
  return `${exact.toLocaleString()} tokens • ${abbrevK}K tokens • `;
}

function formatTokenTooltipText(totalTokens) {
  const exact = Math.max(0, Math.round(Number(totalTokens) || 0));
  const abbrevK = (exact / 1000).toFixed(exact >= 10000 ? 1 : 2);
  return `| Token Usage | ${abbrevK}K • ${exact.toLocaleString()}`;
}

async function getMonthlyTotalTokens() {
  const { usage } = await chrome.storage.local.get("usage");
  if (!usage) return 0;
  return Math.round(((usage.standardChars || 0) + (usage.neuralChars || 0)) / 4);
}

function resetPlayBtnStates(playBtn, playWrap) {
  playBtn.classList.remove("is-loading", "is-completing", "is-glow-handover", "is-playing");
  if (playWrap) playWrap.classList.remove("is-playing");
  const icon = playBtn.querySelector(".voice-play-icon");
  if (icon) icon.textContent = "▶";
  const bar = playBtn.querySelector(".voice-ring-bar");
  if (bar) bar.style.strokeDashoffset = "";
}

async function finishPlayBtnAnimation(playBtn) {
  // Phase 2: Speed up & solidify into a full determinate circle
  playBtn.classList.remove("is-loading");
  playBtn.classList.add("is-completing");
  await waitMs(420);

  // Phase 3: Solid bar turns into glow while icon takes over, then glow disappears
  playBtn.classList.remove("is-completing");
  playBtn.classList.add("is-glow-handover");
  await waitMs(740);

  playBtn.classList.remove("is-glow-handover");
}

function closeScriptPopover() {
  voiceScriptPopover.classList.add("hidden");
}

closeScriptPopoverBtn.addEventListener("click", closeScriptPopover);
document.addEventListener("click", (e) => {
  if (!voiceScriptPopover.classList.contains("hidden") && !voiceScriptPopover.contains(e.target) && !e.target.closest(".play-voice-btn")) {
    closeScriptPopover();
  }
});

function estimatePhraseCost(text) {
  const chars = text.length;
  const tokens = Math.max(1, Math.round(chars / 4));
  return { chars, tokens, badge: `${chars} chars · ~${tokens} tok` };
}

function openScriptPopover(anchorBtn, voiceLabel, onPickPhrase) {
  scriptPopoverVoiceLabel.textContent = `${voiceLabel} — 10 Demo Scripts`;
  scriptPopoverList.innerHTML = "";

  const randomBtn = document.createElement("button");
  randomBtn.type = "button";
  randomBtn.className = "script-option";
  randomBtn.innerHTML =
    `<div class="script-option-top"><strong>🎲 Random Script</strong><span class="script-cost-badge">~25–32 tok</span></div>` +
    `<span class="script-preview">Play a random phrase from the 10 demos below</span>`;
  randomBtn.addEventListener("click", () => {
    closeScriptPopover();
    onPickPhrase(pickRandomPhrase());
  });
  scriptPopoverList.appendChild(randomBtn);

  for (const phrase of DEMO_PHRASES) {
    const cost = estimatePhraseCost(phrase.text);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "script-option";
    btn.innerHTML =
      `<div class="script-option-top"><strong>${phrase.title}</strong><span class="script-cost-badge">${cost.badge}</span></div>` +
      `<span class="script-preview">${phrase.text}</span>`;
    btn.addEventListener("click", () => {
      closeScriptPopover();
      onPickPhrase(phrase);
    });
    scriptPopoverList.appendChild(btn);
  }

  voiceScriptPopover.classList.remove("hidden");
  const rect = anchorBtn.getBoundingClientRect();
  const popRect = voiceScriptPopover.getBoundingClientRect();
  let left = rect.right - popRect.width;
  let top = rect.bottom + 8;
  if (left < 12) left = 12;
  if (left + popRect.width > window.innerWidth - 12) left = window.innerWidth - popRect.width - 12;
  if (top + popRect.height > window.innerHeight - 12) top = Math.max(12, rect.top - popRect.height - 8);
  voiceScriptPopover.style.left = `${left}px`;
  voiceScriptPopover.style.top = `${top}px`;
}

// --- Filterable Always-Expanded Voice Lists ---

let allFreeVoices = window.AudiblyVoices ? [...window.AudiblyVoices.BUILTIN_FREE_VOICES] : [];
let selectedVoiceName = "en-US-Standard-D";
let activeRowController = null;

const categoryFilters = {
  standard: { query: "", pill: "all" },
  wavenet: { query: "", pill: "all" },
  neural2: { query: "", pill: "all" },
  chirp3: { query: "", pill: "all" }
};

function stopAnyPlayingVoiceRow() {
  stopActiveDemoAudio();
  if (activeRowController) {
    activeRowController.stopVisuals();
    activeRowController = null;
  }
}

function matchesVoiceFilter(voice, filterState) {
  const pill = filterState.pill;
  if (pill && pill !== "all") {
    if (pill === "Male" || pill === "Female") {
      if ((voice.gender || "").toLowerCase() !== pill.toLowerCase()) return false;
    } else if (!voice.name.toLowerCase().includes(pill.toLowerCase()) && voice.languageCode.toLowerCase() !== pill.toLowerCase()) {
      return false;
    }
  }
  const q = (filterState.query || "").trim().toLowerCase();
  if (q) {
    const hay = `${voice.name} ${voice.languageCode} ${voice.gender || ""}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function createVoiceRowElement(voice, idx) {
  const row = document.createElement("div");
  row.className = "voice-row";
  if (voice.name === selectedVoiceName) row.classList.add("is-selected");
  row.setAttribute("role", "option");
  row.setAttribute("aria-selected", String(voice.name === selectedVoiceName));
  row.dataset.voiceName = voice.name;

  const orb = document.createElement("img");
  orb.className = "voice-orb";
  orb.src = window.AudiblyVoices
    ? window.AudiblyVoices.getVoiceOrbDataUrl(voice.name, voice.gender || "")
    : `icons/voices/${voice.name}.svg`;
  orb.alt = `${voice.name} vocalized orb`;

  const meta = document.createElement("div");
  meta.className = "voice-row-meta";
  const nameEl = document.createElement("span");
  nameEl.className = "voice-row-name";
  nameEl.textContent = voice.name;
  const subEl = document.createElement("span");
  subEl.className = "voice-row-sub";
  subEl.textContent = `${voice.gender || "Neutral"} · ${voice.languageCode}`;
  meta.appendChild(nameEl);
  meta.appendChild(subEl);

  const playWrap = document.createElement("div");
  playWrap.className = "play-wrap";
  playWrap.innerHTML = `
    <div class="token-tooltip">| Token Usage | 0.0K • 0</div>
    <div class="token-vscroll" aria-hidden="true">
      <div class="token-progress-fill"></div>
      <div class="token-marquee-mask">
        <div class="token-vscroll-track">
          <span class="token-vscroll-item">0 tokens • 0.00K tokens •</span>
          <span class="token-vscroll-item">0 tokens • 0.00K tokens •</span>
        </div>
      </div>
    </div>
    <button type="button" class="play-voice-btn" title="Click for random demo · Hold to pick from 10 scripts" aria-label="Play ${voice.name} preview (hold for scripts)">
      <svg class="voice-ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle class="voice-ring-track" cx="18" cy="18" r="14"></circle>
        <circle class="voice-ring-bar" cx="18" cy="18" r="14"></circle>
      </svg>
      <span class="voice-play-icon" aria-hidden="true">▶</span>
    </button>
  `;

  const tooltipEl = playWrap.querySelector(".token-tooltip");
  const vscrollTrack = playWrap.querySelector(".token-vscroll-track");
  const hProgressFill = playWrap.querySelector(".token-progress-fill");
  const playBtn = playWrap.querySelector(".play-voice-btn");

  let holdTimer = null;
  let didLongPress = false;
  let linearProgressTimer = null;
  let isCurrentlyPlaying = false;

  const controller = {
    stopVisuals() {
      clearInterval(linearProgressTimer);
      linearProgressTimer = null;
      isCurrentlyPlaying = false;
      resetPlayBtnStates(playBtn, playWrap);
      orb.classList.remove("is-speaking");
      if (hProgressFill) hProgressFill.style.width = "0%";
      playBtn.disabled = false;
    }
  };

  async function selectThisVoice() {
    selectedVoiceName = voice.name;
    document.querySelectorAll(".voice-row.is-selected").forEach((el) => {
      el.classList.remove("is-selected");
      el.setAttribute("aria-selected", "false");
    });
    row.classList.add("is-selected");
    row.setAttribute("aria-selected", "true");
    await chrome.storage.local.set({ languageCode: voice.languageCode, voiceName: voice.name });
  }

  function startLinearPlayingVisuals(durationMs, recordingTokens, audioEl = null) {
    isCurrentlyPlaying = true;
    activeRowController = controller;
    orb.classList.add("is-speaking");
    if (tooltipEl) tooltipEl.textContent = formatTokenTooltipText(recordingTokens);
    if (vscrollTrack) {
      const exact = Math.max(0, Math.round(Number(recordingTokens) || 0));
      const abbrevK = (exact / 1000).toFixed(exact >= 10000 ? 1 : 2);
      const text = `${exact.toLocaleString()} tokens • ${abbrevK}K tokens •`;
      vscrollTrack.innerHTML =
        `<span class="token-vscroll-item">${text}</span>` +
        `<span class="token-vscroll-item">${text}</span>`;
    }

    const icon = playBtn.querySelector(".voice-play-icon");
    const bar = playBtn.querySelector(".voice-ring-bar");
    if (icon) icon.textContent = "❚❚";
    playWrap.classList.add("is-playing");
    playBtn.classList.add("is-playing");
    if (bar) bar.style.strokeDashoffset = "0";

    const startedAt = Date.now();
    clearInterval(linearProgressTimer);
    linearProgressTimer = setInterval(() => {
      if (!isCurrentlyPlaying) {
        clearInterval(linearProgressTimer);
        return;
      }
      let ratio = 0;
      if (audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
        ratio = Math.min(1, audioEl.currentTime / audioEl.duration);
        if (audioEl.ended) {
          controller.stopVisuals();
          return;
        }
      } else {
        ratio = Math.min(1, (Date.now() - startedAt) / durationMs);
        if (ratio >= 1) {
          controller.stopVisuals();
          return;
        }
      }
      if (bar) bar.style.strokeDashoffset = (88 * ratio).toFixed(2);
      if (hProgressFill) hProgressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    }, 100);
  }

  async function runRowPreview(chosenPhrase = null) {
    if (playBtn.disabled) return;
    await selectThisVoice();
    stopAnyPlayingVoiceRow();

    const phrase = chosenPhrase || pickRandomPhrase();
    const cost = estimatePhraseCost(phrase.text);

    playBtn.disabled = true;
    playBtn.classList.add("is-loading");
    showVoicePreviewStatus(`Loading ${voice.name} — ${phrase.title}…`, "info");

    try {
      const startedAt = Date.now();
      const hostedBlobUrl = await tryFetchHostedDemoAudio(voice.name, phrase.id);
      if (hostedBlobUrl) {
        const elapsed = Date.now() - startedAt;
        if (elapsed < 450) await waitMs(450 - elapsed);

        await finishPlayBtnAnimation(playBtn);
        activeDemoAudio = new Audio(hostedBlobUrl);
        activeDemoAudio.onended = () => {
          URL.revokeObjectURL(hostedBlobUrl);
          controller.stopVisuals();
        };
        await activeDemoAudio.play();
        playBtn.disabled = false;
        startLinearPlayingVisuals(6000, cost.tokens, activeDemoAudio);
        showVoicePreviewStatus(`Playing ${voice.name} (${phrase.title} · ${cost.badge} — hosted free demo): “${phrase.text}”`, "success");
        return;
      }

      const { apiKey } = await storeGet(["apiKey"]);
      if (!apiKey) {
        controller.stopVisuals();
        showVoicePreviewStatus(
          "Save your Google Cloud API key in Step 4 first, then you can preview any voice here.",
          "info"
        );
        return;
      }

      const res = await chrome.runtime.sendMessage({
        type: "SPEAK_TEXT",
        text: phrase.text,
        voiceOverride: { provider: "google", languageCode: voice.languageCode, voiceName: voice.name }
      });

      const elapsed = Date.now() - startedAt;
      if (elapsed < 450) await waitMs(450 - elapsed);

      if (res?.ok) {
        await finishPlayBtnAnimation(playBtn);
        playBtn.disabled = false;
        startLinearPlayingVisuals(Math.max(3500, phrase.text.length * 65), cost.tokens);
        showVoicePreviewStatus(`Playing ${voice.name} (${phrase.title} · ${cost.badge}): “${phrase.text}”`, "success");
      } else {
        controller.stopVisuals();
        showVoicePreviewStatus(res?.error || "Could not play voice preview.", "error");
      }
    } catch (err) {
      controller.stopVisuals();
      showVoicePreviewStatus(`Preview failed: ${err.message}`, "error");
    } finally {
      playBtn.disabled = false;
    }
  }

  row.addEventListener("click", (e) => {
    if (e.target.closest(".play-wrap")) return;
    selectThisVoice();
    storeSet({ ttsProvider: "google" }).then(() => showMoveNotice(moveNoticeBox));
  });

  const startHold = () => {
    if (playBtn.disabled) return;
    didLongPress = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      didLongPress = true;
      openScriptPopover(playBtn, voice.name, (phrase) => runRowPreview(phrase));
    }, 400);
  };
  const cancelHold = () => clearTimeout(holdTimer);

  playBtn.addEventListener("pointerdown", startHold);
  playBtn.addEventListener("pointerup", cancelHold);
  playBtn.addEventListener("pointerleave", cancelHold);
  playBtn.addEventListener("pointercancel", cancelHold);

  playBtn.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    cancelHold();
    openScriptPopover(playBtn, voice.name, (phrase) => runRowPreview(phrase));
  });

  playBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (didLongPress) {
      e.preventDefault();
      didLongPress = false;
      return;
    }
    closeScriptPopover();
    if (isCurrentlyPlaying) {
      stopAnyPlayingVoiceRow();
      chrome.runtime.sendMessage({ type: "STOP" }).catch(() => {});
      return;
    }
    runRowPreview();
  });

  row.appendChild(orb);
  row.appendChild(meta);
  row.appendChild(playWrap);
  return row;
}

function renderCategoryVoiceList(category) {
  const dom = VOICE_CATEGORY_DOM[category];
  if (!dom?.list) return;
  const filtered = allFreeVoices.filter((v) => {
    const cat = window.AudiblyVoices ? window.AudiblyVoices.classifyVoiceCategory(v.name) : v.tier;
    return cat === category && matchesVoiceFilter(v, categoryFilters[category]);
  });
  dom.list.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "voice-empty";
    empty.textContent = "No voices match that filter.";
    dom.list.appendChild(empty);
    return;
  }
  filtered.forEach((v, idx) => dom.list.appendChild(createVoiceRowElement(v, idx)));
}

function renderAllVoiceLists() {
  for (const cat of Object.keys(VOICE_CATEGORY_DOM)) {
    renderCategoryVoiceList(cat);
  }
}

for (const [cat, dom] of Object.entries(VOICE_CATEGORY_DOM)) {
  if (dom.search) {
    dom.search.addEventListener("input", () => {
      categoryFilters[cat].query = dom.search.value;
      renderCategoryVoiceList(cat);
    });
  }
  if (dom.pills) {
    dom.pills.addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-pill");
      if (!btn) return;
      categoryFilters[cat].pill = btn.dataset.filter || "all";
      dom.pills.querySelectorAll(".filter-pill").forEach((p) => p.classList.toggle("active", p === btn));
      renderCategoryVoiceList(cat);
    });
  }
}
renderAllVoiceLists();

function showStatus(text, type = "info") {
  statusMsg.textContent = text;
  statusMsg.className = `status ${type}`;
  statusMsg.classList.remove("hidden");
}

function setConfiguredUI(hasKey) {
  testVoiceBtn.disabled = !hasKey;
  clearKeyBtn.classList.toggle("hidden", !hasKey);
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("notice") === "missing_key") {
    missingNotice.classList.remove("hidden");
  }

  const { apiKey, cachedFreeVoices, voiceName, secretErrors } = await storeGet(["apiKey", "cachedFreeVoices", "voiceName"]);
  navigator.storage?.persist?.().catch(() => {}); // asks Chrome not to evict the encryption key
  if (voiceName) selectedVoiceName = voiceName;
  if (window.AudiblyVoices && Array.isArray(cachedFreeVoices) && cachedFreeVoices.length > 0) {
    allFreeVoices = cachedFreeVoices;
  }
  renderAllVoiceLists();
  if (apiKey) {
    apiKeyInput.value = apiKey;
    setConfiguredUI(true);
    showStatus("API key is saved and ready to use.", "success");
  } else if (secretErrors.length > 0) {
    showStatus(UNREADABLE_KEY_MESSAGE, "error");
  }
}

toggleVisibilityBtn.addEventListener("click", () => {
  const isHidden = apiKeyInput.type === "password";
  apiKeyInput.type = isHidden ? "text" : "password";
  toggleVisibilityBtn.textContent = isHidden ? "Hide" : "Show";
});

saveKeyBtn.addEventListener("click", async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    showStatus("Please paste your Google Cloud API key first.", "error");
    return;
  }

  saveKeyBtn.disabled = true;
  showStatus("Validating API key with Google Cloud Text-to-Speech…", "info");

  try {
    const result = await chrome.runtime.sendMessage({
      type: "VALIDATE_KEY",
      apiKey: key
    });

    if (!result?.ok) {
      showStatus(result?.error || "Could not validate API key.", "error");
      return;
    }

    await storeSet({ apiKey: key, ttsProvider: "google" });
    await showMoveNotice(moveNoticeBox);
    if (window.AudiblyVoices && Array.isArray(result.voices) && result.voices.length > 0) {
      allFreeVoices = window.AudiblyVoices.mergeWithLiveVoices(result.voices);
      await chrome.storage.local.set({ cachedFreeVoices: allFreeVoices });
      renderAllVoiceLists();
    }
    missingNotice.classList.add("hidden");
    setConfiguredUI(true);
    showStatus(
      `API key verified and saved! (${result.voiceCount} voices available). Click "Test Voice" or right-click any text on a webpage to read aloud.`,
      "success"
    );
  } catch (err) {
    showStatus(`Validation failed: ${err.message}`, "error");
  } finally {
    saveKeyBtn.disabled = false;
  }
});

testVoiceBtn.addEventListener("click", async () => {
  testVoiceBtn.disabled = true;
  showStatus("Synthesizing test audio…", "info");

  try {
    const res = await chrome.runtime.sendMessage({
      type: "SPEAK_TEXT",
      text: "Hello! Audibly is connected to your Google Cloud Text-to-Speech API and ready to read aloud.",
      voiceOverride: { provider: "google" }
    });
    if (res?.ok) {
      showStatus("Playing test audio! You can now highlight any text on a webpage, right-click, and choose 'Read selection'.", "success");
    } else {
      showStatus(res?.error || "Test failed.", "error");
    }
  } catch (err) {
    showStatus(`Test failed: ${err.message}`, "error");
  } finally {
    testVoiceBtn.disabled = false;
  }
});

clearKeyBtn.addEventListener("click", async () => {
  await storeSet({ apiKey: "" });
  apiKeyInput.value = "";
  setConfiguredUI(false);
  showStatus("API key removed from local storage.", "info");
});

// --- Visual Walkthrough Carousel & Lightbox ---

const WALKTHROUGH_SLIDES = [
  {
    src: "guide/step3a-create-credentials.png",
    caption: "1. Click <strong>+ Create credentials</strong> and choose <strong>API key</strong>."
  },
  {
    src: "guide/step3b-select-api-restrictions.png",
    caption: "2. In the right-hand drawer, click <strong>Select API restrictions</strong>."
  },
  {
    src: "guide/step3c-filter-tts-api.png",
    caption: "3. Type <strong>Cloud Text-to-Speech API</strong>, check the box, and click <strong>OK</strong>."
  },
  {
    src: "guide/step3d-confirm-create.png",
    caption: "4. Verify <strong>Cloud Text-to-Speech API</strong> is listed, keep Application restrictions as <strong>None</strong>, and click <strong>Create</strong>."
  },
  {
    src: "guide/step3e-copy-key.png",
    caption: "5. Click the <strong>Copy</strong> icon next to your newly created API key, then paste it in Step 4 below."
  }
];

let currentSlide = 0;
const walkthroughImg = document.getElementById("walkthroughImg");
const walkthroughCaption = document.getElementById("walkthroughCaption");
const slideCounter = document.getElementById("slideCounter");
const prevSlideBtn = document.getElementById("prevSlideBtn");
const nextSlideBtn = document.getElementById("nextSlideBtn");
const walkthroughTabs = document.querySelectorAll("#credWalkthrough .tab");

function renderSlide(index) {
  currentSlide = Math.max(0, Math.min(WALKTHROUGH_SLIDES.length - 1, index));
  const slide = WALKTHROUGH_SLIDES[currentSlide];
  walkthroughImg.src = slide.src;
  walkthroughImg.dataset.zoom = slide.src;
  walkthroughCaption.innerHTML = slide.caption;
  slideCounter.textContent = `${currentSlide + 1} / ${WALKTHROUGH_SLIDES.length}`;
  prevSlideBtn.disabled = currentSlide === 0;
  nextSlideBtn.disabled = currentSlide === WALKTHROUGH_SLIDES.length - 1;
  walkthroughTabs.forEach((tab, i) => tab.classList.toggle("active", i === currentSlide));
}

walkthroughTabs.forEach((tab) => {
  tab.addEventListener("click", () => renderSlide(Number(tab.dataset.slide)));
});
prevSlideBtn.addEventListener("click", () => renderSlide(currentSlide - 1));
nextSlideBtn.addEventListener("click", () => renderSlide(currentSlide + 1));

// Click-to-enlarge lightbox
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxClose = document.getElementById("lightboxClose");

const apiTermsModal = document.getElementById("apiTermsModal");
const openApiTermsBtn = document.getElementById("openApiTermsBtn");
const ackApiTermsBtn = document.getElementById("ackApiTermsBtn");

function closeApiTermsModal() {
  apiTermsModal.classList.add("hidden");
}

// Startup API Costs & Google Terms modal
openApiTermsBtn.addEventListener("click", () => {
  apiTermsModal.classList.remove("hidden");
});

ackApiTermsBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ apiTermsAcknowledged: true });
  closeApiTermsModal();
});

// Until the notice is accepted once, it can only be closed with its button
async function dismissApiTermsModalIfAccepted() {
  const { apiTermsAcknowledged } = await chrome.storage.local.get("apiTermsAcknowledged");
  if (apiTermsAcknowledged) closeApiTermsModal();
}

apiTermsModal.addEventListener("click", (e) => {
  if (e.target === apiTermsModal) dismissApiTermsModalIfAccepted();
});

async function checkStartupApiTermsNotice() {
  const { apiTermsAcknowledged } = await chrome.storage.local.get("apiTermsAcknowledged");
  if (!apiTermsAcknowledged) {
    apiTermsModal.classList.remove("hidden");
  }
}

document.addEventListener("click", (e) => {
  const img = e.target.closest(".guide-img");
  if (!img) return;
  lightboxImg.src = img.dataset.zoom || img.src;
  lightbox.classList.remove("hidden");
});

function closeLightbox() {
  lightbox.classList.add("hidden");
  lightboxImg.src = "";
}

lightboxClose.addEventListener("click", closeLightbox);
lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});
// --- Settings & Optional Features Modal ---
const openSetupSettingsBtn = document.getElementById("openSetupSettingsBtn");
const setupSettingsModal = document.getElementById("setupSettingsModal");
const closeSetupSettingsBtn = document.getElementById("closeSetupSettingsBtn");
const setupDarkThemeToggle = document.getElementById("setupDarkThemeToggle");
const setupAutoPolishToggle = document.getElementById("setupAutoPolishToggle");
const setupAutoSendToggle = document.getElementById("setupAutoSendToggle");
const setupShowOverlayToggle = document.getElementById("setupShowOverlayToggle");
const setupDimOverlayToggle = document.getElementById("setupDimOverlayToggle");
const setupFreeTierGuardToggle = document.getElementById("setupFreeTierGuardToggle");

function applySetupTheme(theme) {
  document.body.classList.toggle("theme-dark", theme === "dark");
}

function closeSetupSettingsModal() {
  setupSettingsModal?.classList.add("hidden");
}

openSetupSettingsBtn?.addEventListener("click", () => {
  setupSettingsModal?.classList.remove("hidden");
});
closeSetupSettingsBtn?.addEventListener("click", closeSetupSettingsModal);
setupSettingsModal?.addEventListener("click", (e) => {
  if (e.target === setupSettingsModal) closeSetupSettingsModal();
});

setupDarkThemeToggle?.addEventListener("change", async () => {
  const theme = setupDarkThemeToggle.checked ? "dark" : "light";
  applySetupTheme(theme);
  await chrome.storage.local.set({ theme });
});
setupAutoPolishToggle?.addEventListener("change", async () => {
  await chrome.storage.local.set({ autoPolishBeforeRead: setupAutoPolishToggle.checked });
});
setupAutoSendToggle?.addEventListener("change", async () => {
  await chrome.storage.local.set({ autoSendContextMenu: setupAutoSendToggle.checked });
});
setupShowOverlayToggle?.addEventListener("change", async () => {
  await chrome.storage.local.set({ showOverlay: setupShowOverlayToggle.checked });
});
setupDimOverlayToggle?.addEventListener("change", async () => {
  await chrome.storage.local.set({ dimOverlayOnBrowse: setupDimOverlayToggle.checked });
});
setupFreeTierGuardToggle?.addEventListener("change", async () => {
  await chrome.storage.local.set({ freeTierGuard: setupFreeTierGuardToggle.checked });
});

async function initSetupSettings() {
  const data = await chrome.storage.local.get([
    "theme",
    "autoPolishBeforeRead",
    "autoSendContextMenu",
    "showOverlay",
    "dimOverlayOnBrowse",
    "freeTierGuard"
  ]);
  const theme = data.theme || "light";
  applySetupTheme(theme);
  if (setupDarkThemeToggle) setupDarkThemeToggle.checked = theme === "dark";
  if (setupAutoPolishToggle) setupAutoPolishToggle.checked = Boolean(data.autoPolishBeforeRead);
  if (setupAutoSendToggle) setupAutoSendToggle.checked = data.autoSendContextMenu !== false;
  if (setupShowOverlayToggle) setupShowOverlayToggle.checked = data.showOverlay !== false;
  if (setupDimOverlayToggle) setupDimOverlayToggle.checked = data.dimOverlayOnBrowse !== false;
  if (setupFreeTierGuardToggle) setupFreeTierGuardToggle.checked = data.freeTierGuard !== false;
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!lightbox.classList.contains("hidden")) closeLightbox();
    if (!apiTermsModal.classList.contains("hidden")) dismissApiTermsModalIfAccepted();
    if (!voiceScriptPopover.classList.contains("hidden")) closeScriptPopover();
    if (setupSettingsModal && !setupSettingsModal.classList.contains("hidden")) closeSetupSettingsModal();
  }
});

// =========================================================================
// Multi-Provider Setup (Google Cloud TTS · Amazon Polly · the user's own server)
// =========================================================================

const providerChooser = document.getElementById("providerChooser");
const googleProviderPane = document.getElementById("googleProviderPane");
const serverProviderPane = document.getElementById("serverProviderPane");
const amazonProviderPane = document.getElementById("amazonProviderPane");
const googleProviderStatus = document.getElementById("googleProviderStatus");
const serverProviderStatus = document.getElementById("serverProviderStatus");
const amazonProviderStatus = document.getElementById("amazonProviderStatus");

// Own Server Setup DOM
const serverAddressInput = document.getElementById("serverAddressInput");
const serverKeyInput = document.getElementById("serverKeyInput");
const toggleServerKeyBtn = document.getElementById("toggleServerKeyBtn");
const serverVoiceInput = document.getElementById("serverVoiceInput");
const serverModelInput = document.getElementById("serverModelInput");
const serverLimitInput = document.getElementById("serverLimitInput");
const saveServerBtn = document.getElementById("saveServerBtn");
const testServerBtn = document.getElementById("testServerBtn");
const removeServerBtn = document.getElementById("removeServerBtn");
const serverStatusMsg = document.getElementById("serverStatusMsg");
const oldKeyCard = document.getElementById("oldKeyCard");
const oldKeyMsg = document.getElementById("oldKeyMsg");

// Amazon Polly Setup DOM
const amazonVoiceSearch = document.getElementById("amazonVoiceSearch");
const amazonFilterPills = document.getElementById("amazonFilterPills");
const amazonVoiceList = document.getElementById("amazonVoiceList");
const amazonVoicePreviewStatus = document.getElementById("amazonVoicePreviewStatus");
const awsAccessKeyInput = document.getElementById("awsAccessKeyInput");
const awsSecretKeyInput = document.getElementById("awsSecretKeyInput");
const toggleAwsSecretBtn = document.getElementById("toggleAwsSecretBtn");
const awsRegionSelect = document.getElementById("awsRegionSelect");
const saveAwsKeysBtn = document.getElementById("saveAwsKeysBtn");
const testAwsVoiceBtn = document.getElementById("testAwsVoiceBtn");
const clearAwsKeysBtn = document.getElementById("clearAwsKeysBtn");
const awsStatusMsg = document.getElementById("awsStatusMsg");
const copyAmazonPromptBtn = document.getElementById("copyAmazonPromptBtn");

let activeAmazonFilter = "all";
let savedServer = { address: "", key: "", origin: "" };
let selectedAmazonVoice = "polly:neural:Joanna";
let cachedAmazonSetupVoices = [];

function showProviderMsg(el, text, type = "info") {
  if (!el) return;
  el.textContent = text;
  el.className = `status ${type}`;
  el.classList.remove("hidden");
}

function setProviderTab(provider) {
  const p = provider === "server" || provider === "openai-compat"
    ? "server"
    : (provider === "amazon" ? "amazon" : "google");

  if (googleProviderPane) googleProviderPane.classList.toggle("hidden", p !== "google");
  if (serverProviderPane) serverProviderPane.classList.toggle("hidden", p !== "server");
  if (amazonProviderPane) amazonProviderPane.classList.toggle("hidden", p !== "amazon");

  if (providerChooser) {
    for (const btn of providerChooser.querySelectorAll(".provider-card")) {
      const isMatch = btn.dataset.provider === p;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    }
  }
}

async function refreshProviderStatusBadges() {
  const data = await storeGet([
    "apiKey",
    "customApiBaseUrl",
    "customVoice",
    "awsAccessKeyId",
    "awsSecretAccessKey"
  ]);
  const hasGoogle = Boolean((data.apiKey || "").trim());
  const hasServer = Boolean(data.customVoice) && !serverAddress(data.customApiBaseUrl).error;
  const hasAmazon = Boolean((data.awsAccessKeyId || "").trim() && (data.awsSecretAccessKey || "").trim());

  const applyPill = (el, connected) => {
    if (!el) return;
    el.textContent = connected ? "Connected" : "Not Set Up";
    el.classList.toggle("connected", connected);
  };
  applyPill(googleProviderStatus, hasGoogle);
  applyPill(serverProviderStatus, hasServer);
  applyPill(amazonProviderStatus, hasAmazon);
}

function buildSimpleProviderVoiceRow(voice, isSelected, onSelect, onPlayPhrase) {
  const row = document.createElement("div");
  row.className = `voice-row${isSelected ? " selected" : ""}`;
  row.setAttribute("role", "option");
  row.setAttribute("aria-selected", String(isSelected));

  const orbSrc = window.AudiblyVoices
    ? window.AudiblyVoices.getVoiceOrbDataUrl(voice.name, voice.gender || "")
    : "";
  const cleanName = window.AudiblyVoices?.formatCleanDisplayName
    ? window.AudiblyVoices.formatCleanDisplayName(voice.name, voice.gender || "")
    : voice.name;
  const subLabel = voice.provider === "amazon"
    ? `${(voice.languageCode || "en-US").replace("en-", "")} · ${voice.gender || ""} · ${(voice.engine || "neural").toUpperCase()}`
    : (voice.gender || "");

  row.innerHTML = `
    <img src="${orbSrc}" alt="" class="voice-orb">
    <div class="voice-info">
      <div class="voice-name-row">
        <span class="voice-name">${cleanName}</span>
        <span class="voice-meta">${subLabel}</span>
      </div>
    </div>
    <div class="play-wrap">
      <button type="button" class="play-voice-btn" title="Click for random demo · Hold to pick from 10 scripts" aria-label="Preview ${cleanName}">
        <span class="voice-play-icon">▶</span>
      </button>
    </div>
  `;

  const playBtn = row.querySelector(".play-voice-btn");
  let holdTimer = null;
  let didHold = false;

  row.addEventListener("click", (e) => {
    if (e.target.closest(".play-wrap")) return;
    onSelect(voice);
  });

  playBtn.addEventListener("pointerdown", () => {
    didHold = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      didHold = true;
      openScriptPopover(playBtn, cleanName, (phrase) => onPlayPhrase(voice, phrase));
    }, 420);
  });
  const cancelHold = () => clearTimeout(holdTimer);
  playBtn.addEventListener("pointerup", cancelHold);
  playBtn.addEventListener("pointerleave", cancelHold);
  playBtn.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    openScriptPopover(playBtn, cleanName, (phrase) => onPlayPhrase(voice, phrase));
  });
  playBtn.addEventListener("click", () => {
    if (didHold) {
      didHold = false;
      return;
    }
    onPlayPhrase(voice, pickRandomPhrase());
  });

  return row;
}

function fillSuggestions(id, names) {
  document.getElementById(id).replaceChildren(...(names || []).map((name) => {
    const option = document.createElement("option");
    option.value = name;
    return option;
  }));
}

function showSavedServer(saved) {
  const address = serverAddress(saved.customApiBaseUrl);
  savedServer = { address: saved.customApiBaseUrl || "", key: saved.customApiKey || "", origin: address.origin || "" };
  serverAddressInput.value = savedServer.address;
  serverKeyInput.value = savedServer.key;
  serverVoiceInput.value = saved.customVoice || "";
  serverModelInput.value = saved.customModel || "";
  serverLimitInput.value = saved.serverMonthlyLimit || "";
  fillSuggestions("serverVoiceOptions", saved.cachedServerVoices);
  fillSuggestions("serverModelOptions", saved.cachedServerModels);
  testServerBtn.disabled = !(savedServer.origin && saved.customVoice);
  removeServerBtn.classList.toggle("hidden", !savedServer.address);
}

// The old OpenAI key stays until the user removes it here or in the notice
async function showOldKeyCard() {
  const name = encName("oldOpenaiKey");
  const stored = await chrome.storage.local.get(["oldOpenaiKey", name]);
  oldKeyCard.classList.toggle("hidden", !stored.oldOpenaiKey && !stored[name]);
}

async function dropServerAccess(origin) {
  if (origin) await chrome.permissions.remove({ origins: [origin] }).catch(() => {});
}

function renderAmazonVoiceList() {
  if (!amazonVoiceList || !window.AudiblyVoices) return;
  const list = cachedAmazonSetupVoices.length > 0
    ? cachedAmazonSetupVoices
    : (window.AudiblyVoices.AMAZON_POLLY_VOICES || []);
  const q = (amazonVoiceSearch?.value || "").trim().toLowerCase();

  const filtered = list.filter((v) => {
    if (activeAmazonFilter !== "all") {
      if (["generative", "neural", "standard"].includes(activeAmazonFilter)) {
        if (v.engine !== activeAmazonFilter) return false;
      } else if (activeAmazonFilter.startsWith("en-")) {
        if (v.languageCode !== activeAmazonFilter) return false;
      } else if ((v.gender || "") !== activeAmazonFilter) {
        return false;
      }
    }
    if (q) {
      return `${v.voiceId || v.name} ${v.engine || ""} ${v.languageCode || ""} ${v.gender || ""}`.toLowerCase().includes(q);
    }
    return true;
  });

  amazonVoiceList.innerHTML = "";
  for (const v of filtered) {
    const row = buildSimpleProviderVoiceRow(
      v,
      v.name === selectedAmazonVoice,
      async (voice) => {
        selectedAmazonVoice = voice.name;
        await storeSet({
          awsVoiceName: voice.name,
          awsLanguageCode: voice.languageCode,
          ttsProvider: "amazon"
        });
        await showMoveNotice(moveNoticeBox);
        renderAmazonVoiceList();
      },
      async (voice, phrase) => {
        selectedAmazonVoice = voice.name;
        await chrome.storage.local.set({ awsVoiceName: voice.name, awsLanguageCode: voice.languageCode });
        renderAmazonVoiceList();
        const stored = await storeGet(["awsAccessKeyId", "awsSecretAccessKey"]);
        if (!(stored.awsAccessKeyId || "").trim() || !(stored.awsSecretAccessKey || "").trim()) {
          showProviderMsg(amazonVoicePreviewStatus, "Save your AWS Polly keys in Step 4 below first to hear live Amazon Polly voice previews.", "info");
          return;
        }
        showProviderMsg(amazonVoicePreviewStatus, `Playing Amazon Polly ${voice.voiceId || voice.name} (${voice.engine}) — “${phrase.text}”`, "success");
        const res = await chrome.runtime.sendMessage({
          type: "SPEAK_TEXT",
          text: phrase.text,
          isSample: true,
          voiceOverride: { provider: "amazon", languageCode: voice.languageCode, voiceName: voice.name }
        });
        if (!res?.ok) {
          showProviderMsg(amazonVoicePreviewStatus, res?.error || "Could not play Amazon Polly preview.", "error");
        }
      }
    );
    amazonVoiceList.appendChild(row);
  }
}

async function initMultiProviderSetup() {
  if (providerChooser) {
    providerChooser.addEventListener("click", (e) => {
      const card = e.target.closest(".provider-card");
      if (!card) return;
      setProviderTab(card.dataset.provider);
    });
  }

  // One-click copy buttons (e.g. audibly-polly, AmazonPollyReadOnlyAccess)
  document.querySelectorAll(".mini-copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const txt = btn.dataset.copy || "";
      if (!txt) return;
      let copied = false;
      try {
        await navigator.clipboard.writeText(txt);
        copied = true;
      } catch {
        try {
          const ta = document.createElement("textarea");
          ta.value = txt;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand("copy");
          ta.remove();
        } catch {
          copied = false;
        }
      }
      const orig = btn.textContent;
      btn.textContent = copied ? "Copied!" : "Select & Copy";
      setTimeout(() => { btn.textContent = orig; }, 1400);
    });
  });

  // Own server
  toggleServerKeyBtn.addEventListener("click", () => {
    const hidden = serverKeyInput.type === "password";
    serverKeyInput.type = hidden ? "text" : "password";
    toggleServerKeyBtn.textContent = hidden ? "Hide" : "Show";
  });

  // A saved key belongs to its server: do not carry it over to another address
  serverAddressInput.addEventListener("change", () => {
    if (savedServer.key && serverKeyInput.value === savedServer.key && serverAddress(serverAddressInput.value).origin !== savedServer.origin) {
      serverKeyInput.value = "";
      showProviderMsg(serverStatusMsg, "New address: enter the key for this server, if it needs one.", "info");
    }
  });

  saveServerBtn.addEventListener("click", async () => {
    const address = serverAddress(serverAddressInput.value);
    if (address.error) {
      showProviderMsg(serverStatusMsg, address.error, "error");
      return;
    }
    // Ask Chrome for this one server only, directly from the click
    try {
      if (!(await chrome.permissions.request({ origins: [address.origin] }))) {
        showProviderMsg(serverStatusMsg, "You did not allow this address, so nothing was sent or saved.", "error");
        return;
      }
    } catch (err) {
      showProviderMsg(serverStatusMsg, `Chrome did not accept this address: ${err.message}`, "error");
      return;
    }

    let saved = false;
    saveServerBtn.disabled = true;
    showProviderMsg(serverStatusMsg, "Checking your server…", "info");
    try {
      const key = serverKeyInput.value.trim();
      const res = await chrome.runtime.sendMessage({ type: "CHECK_SERVER", apiKey: key, address: address.base });
      if (!res?.ok) {
        showProviderMsg(serverStatusMsg, res?.error || "Your server could not be checked.", "error");
        return;
      }
      fillSuggestions("serverVoiceOptions", res.voices);
      fillSuggestions("serverModelOptions", res.models);
      const voice = serverVoiceInput.value.trim();
      if (!voice) {
        const hint = res.voices.length > 0 ? `It lists ${res.voices.length} voices: pick one` : "It does not list its voices: type one";
        showProviderMsg(serverStatusMsg, `Your server answered. ${hint}, then press Connect & Save again. Nothing is saved yet.`, "info");
        serverVoiceInput.focus();
        return;
      }
      const before = savedServer.origin;
      const values = {
        ttsProvider: "openai-compat",
        customApiBaseUrl: address.base,
        customApiKey: key,
        customModel: serverModelInput.value.trim(),
        customVoice: voice,
        serverMonthlyLimit: Math.max(0, Math.floor(Number(serverLimitInput.value) || 0)),
        cachedServerVoices: res.voices,
        cachedServerModels: res.models
      };
      await storeSet(values);
      saved = true;
      showSavedServer(values);
      if (before !== address.origin) await dropServerAccess(before);
      showProviderMsg(serverStatusMsg, "Connected and saved. Your own server is now active. Press Test Voice to hear it.", "success");
      await showMoveNotice(moveNoticeBox);
      await refreshProviderStatusBadges();
    } catch (err) {
      showProviderMsg(serverStatusMsg, err.message, "error");
    } finally {
      if (!saved && address.origin !== savedServer.origin) await dropServerAccess(address.origin);
      saveServerBtn.disabled = false;
    }
  });

  testServerBtn.addEventListener("click", async () => {
    const phrase = pickRandomPhrase();
    const { customVoice } = await chrome.storage.local.get("customVoice");
    showProviderMsg(serverStatusMsg, "Asking your server to read a sample…", "info");
    const res = await chrome.runtime.sendMessage({
      type: "SPEAK_TEXT",
      text: phrase.text,
      isSample: true,
      voiceOverride: { provider: "openai-compat", voiceName: customVoice }
    });
    showProviderMsg(serverStatusMsg, res?.ok ? `Sent to your server (voice ${customVoice}): “${phrase.text}”` : (res?.error || "Test failed."), res?.ok ? "success" : "error");
  });

  // Reading starts after the answer above, so a server error arrives here
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "PLAYBACK_STATE" && msg.state?.status === "error" && !serverProviderPane.classList.contains("hidden")) {
      showProviderMsg(serverStatusMsg, msg.state.error, "error");
    }
  });

  removeServerBtn.addEventListener("click", async () => {
    const origin = savedServer.origin;
    const { ttsProvider } = await chrome.storage.local.get("ttsProvider");
    await storeSet({ customApiKey: "" });
    await chrome.storage.local.remove(["customApiBaseUrl", "customModel", "customVoice", "serverMonthlyLimit", "serverUsage", "cachedServerVoices", "cachedServerModels"]);
    if (ttsProvider === "openai-compat") await chrome.storage.local.set({ ttsProvider: "google" });
    await dropServerAccess(origin);
    showSavedServer({});
    showProviderMsg(serverStatusMsg, "Server, key and Chrome's permission for it were removed.", "info");
    await refreshProviderStatusBadges();
  });

  document.getElementById("showOldKeyBtn").addEventListener("click", async () => {
    const { oldOpenaiKey } = await storeGet(["oldOpenaiKey"]);
    showProviderMsg(oldKeyMsg, oldOpenaiKey || "This key can no longer be decrypted on this computer.", oldOpenaiKey ? "info" : "error");
  });

  document.getElementById("removeOldKeyBtn").addEventListener("click", async () => {
    await storeSet({ oldOpenaiKey: "" });
    oldKeyMsg.classList.add("hidden");
    oldKeyMsg.textContent = "";
    await showOldKeyCard();
    await showMoveNotice(moveNoticeBox, showOldKeyCard);
    showProviderMsg(serverStatusMsg, "Your saved OpenAI key was removed from this computer.", "info");
  });

  // Amazon Polly filters & controls
  amazonVoiceSearch?.addEventListener("input", renderAmazonVoiceList);
  amazonFilterPills?.addEventListener("click", (e) => {
    const pill = e.target.closest(".filter-pill");
    if (!pill) return;
    activeAmazonFilter = pill.dataset.filter || "all";
    amazonFilterPills.querySelectorAll(".filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
    renderAmazonVoiceList();
  });

  toggleAwsSecretBtn?.addEventListener("click", () => {
    const hidden = awsSecretKeyInput.type === "password";
    awsSecretKeyInput.type = hidden ? "text" : "password";
    toggleAwsSecretBtn.textContent = hidden ? "Hide" : "Show";
  });

  saveAwsKeysBtn?.addEventListener("click", async () => {
    const accessKeyId = (awsAccessKeyInput?.value || "").trim();
    const secretAccessKey = (awsSecretKeyInput?.value || "").trim();
    const region = awsRegionSelect?.value || "us-east-1";

    saveAwsKeysBtn.disabled = true;
    showProviderMsg(awsStatusMsg, `Testing AWS Polly connection in ${region}…`, "info");
    try {
      const res = await chrome.runtime.sendMessage({
        type: "VALIDATE_AWS_KEYS",
        accessKeyId,
        secretAccessKey,
        region
      });
      if (!res?.ok) {
        showProviderMsg(awsStatusMsg, res?.error || "AWS Polly validation failed.", "error");
        return;
      }
      await storeSet({
        ttsProvider: "amazon",
        awsAccessKeyId: accessKeyId,
        awsSecretAccessKey: secretAccessKey,
        awsRegion: region,
        awsVoiceName: selectedAmazonVoice
      });
      await showMoveNotice(moveNoticeBox);
      const { cachedAmazonVoices } = await chrome.storage.local.get("cachedAmazonVoices");
      if (Array.isArray(cachedAmazonVoices) && cachedAmazonVoices.length > 0) {
        cachedAmazonSetupVoices = cachedAmazonVoices;
        renderAmazonVoiceList();
      }
      if (testAwsVoiceBtn) testAwsVoiceBtn.disabled = false;
      if (clearAwsKeysBtn) clearAwsKeysBtn.classList.remove("hidden");
      showProviderMsg(awsStatusMsg, `Connected! Amazon Polly (${res.voiceCount || 40}+ voices in ${region}) is now active. Click "Test Polly Voice" to hear it!`, "success");
      await refreshProviderStatusBadges();
    } catch (err) {
      showProviderMsg(awsStatusMsg, err.message, "error");
    } finally {
      saveAwsKeysBtn.disabled = false;
    }
  });

  testAwsVoiceBtn?.addEventListener("click", async () => {
    const phrase = pickRandomPhrase();
    showProviderMsg(awsStatusMsg, `Speaking test sample with Amazon Polly…`, "info");
    const res = await chrome.runtime.sendMessage({
      type: "SPEAK_TEXT",
      text: phrase.text,
      isSample: true,
      voiceOverride: { provider: "amazon", languageCode: "en-US", voiceName: selectedAmazonVoice }
    });
    if (res?.ok) {
      showProviderMsg(awsStatusMsg, `Playing Amazon Polly: “${phrase.text}”`, "success");
    } else {
      showProviderMsg(awsStatusMsg, res?.error || "Amazon Polly test failed.", "error");
    }
  });

  clearAwsKeysBtn?.addEventListener("click", async () => {
    await storeSet({ awsAccessKeyId: "", awsSecretAccessKey: "" });
    if (awsAccessKeyInput) awsAccessKeyInput.value = "";
    if (awsSecretKeyInput) awsSecretKeyInput.value = "";
    if (testAwsVoiceBtn) testAwsVoiceBtn.disabled = true;
    clearAwsKeysBtn.classList.add("hidden");
    showProviderMsg(awsStatusMsg, "AWS Polly keys removed from local storage.", "info");
    await refreshProviderStatusBadges();
  });

  copyAmazonPromptBtn?.addEventListener("click", async () => {
    const prompt = [
      "Help me set up a safe, read-only Amazon Polly IAM user for the Audibly Chrome extension:",
      "1. Open https://us-east-1.console.aws.amazon.com/iam/home#/users/create (pause if I need to sign in to AWS).",
      "2. Guide me to create a user named 'audibly-polly' with ONLY the 'AmazonPollyReadOnlyAccess' policy attached (never use root keys).",
      "3. Open the new user's Security credentials tab -> Create access key -> Third-party service.",
      "4. Remind me to paste the Access Key ID (AKIA...) and Secret Access Key into Audibly Setup Step 4 and click 'Validate & Save AWS Keys'."
    ].join("\n");
    try {
      await navigator.clipboard.writeText(prompt);
      copyAmazonPromptBtn.textContent = "Copied Gemini Prompt!";
      setTimeout(() => { copyAmazonPromptBtn.textContent = "Copy Prompt for Gemini in Chrome"; }, 1800);
    } catch {
      // ignore
    }
  });

  // Load saved Amazon and own-server settings
  const saved = await storeGet([
    "ttsProvider",
    "customApiKey",
    "customApiBaseUrl",
    "customModel",
    "customVoice",
    "serverMonthlyLimit",
    "cachedServerVoices",
    "cachedServerModels",
    "awsAccessKeyId",
    "awsSecretAccessKey",
    "awsRegion",
    "awsVoiceName",
    "cachedAmazonVoices"
  ]);

  if (awsAccessKeyInput && saved.awsAccessKeyId) awsAccessKeyInput.value = saved.awsAccessKeyId;
  if (awsSecretKeyInput && saved.awsSecretAccessKey) awsSecretKeyInput.value = saved.awsSecretAccessKey;
  if (awsRegionSelect && saved.awsRegion) awsRegionSelect.value = saved.awsRegion;
  if (saved.awsVoiceName) selectedAmazonVoice = saved.awsVoiceName;
  if (Array.isArray(saved.cachedAmazonVoices) && saved.cachedAmazonVoices.length > 0) {
    cachedAmazonSetupVoices = saved.cachedAmazonVoices;
  }
  if (saved.awsAccessKeyId && saved.awsSecretAccessKey && testAwsVoiceBtn) {
    testAwsVoiceBtn.disabled = false;
    clearAwsKeysBtn?.classList.remove("hidden");
  }

  showSavedServer(saved);
  await showOldKeyCard();
  if (saved.secretErrors.includes("customApiKey")) showProviderMsg(serverStatusMsg, UNREADABLE_KEY_MESSAGE, "error");
  if (saved.secretErrors.some((field) => field.startsWith("aws"))) showProviderMsg(awsStatusMsg, UNREADABLE_KEY_MESSAGE, "error");

  renderAmazonVoiceList();
  await refreshProviderStatusBadges();

  const urlProvider = new URLSearchParams(window.location.search).get("provider");
  setProviderTab(urlProvider || saved.ttsProvider || "google");
}

async function startSetupPage() {
  await leaveOpenAI().catch(() => {});
  await showMoveNotice(moveNoticeBox, showOldKeyCard);
  init();
  initSetupSettings();
  initMultiProviderSetup();
}

checkStartupApiTermsNotice();
startSetupPage();
