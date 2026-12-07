const apiKeyInput = document.getElementById("apiKeyInput");
const toggleVisibilityBtn = document.getElementById("toggleVisibilityBtn");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const testVoiceBtn = document.getElementById("testVoiceBtn");
const clearKeyBtn = document.getElementById("clearKeyBtn");
const statusMsg = document.getElementById("statusMsg");
const missingNotice = document.getElementById("missingNotice");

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

      const { apiKey } = await chrome.storage.local.get("apiKey");
      if (!apiKey) {
        controller.stopVisuals();
        showVoicePreviewStatus(
          "Hosted demo bucket isn't configured yet—save your Google Cloud API key in Step 4 to preview live voices, or upload the demos via scripts/generate-demos.mjs.",
          "info"
        );
        return;
      }

      const res = await chrome.runtime.sendMessage({
        type: "SPEAK_TEXT",
        text: phrase.text,
        voiceOverride: { languageCode: voice.languageCode, voiceName: voice.name }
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

  const { apiKey, cachedFreeVoices, voiceName } = await chrome.storage.local.get(["apiKey", "cachedFreeVoices", "voiceName"]);
  if (voiceName) selectedVoiceName = voiceName;
  if (window.AudiblyVoices && Array.isArray(cachedFreeVoices) && cachedFreeVoices.length > 0) {
    allFreeVoices = cachedFreeVoices;
  }
  renderAllVoiceLists();
  if (apiKey) {
    apiKeyInput.value = apiKey;
    setConfiguredUI(true);
    showStatus("API key is saved and ready to use.", "success");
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

    await chrome.storage.local.set({ apiKey: key });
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
      text: "Hello! Audibly is connected to your Google Cloud Text-to-Speech API and ready to read aloud."
    });
    if (res?.ok) {
      showStatus("Playing test audio! You can now highlight any text on a webpage, right-click, and choose 'Read selected text aloud'.", "success");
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
  await chrome.storage.local.remove("apiKey");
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

// --- Optional Assisted Setup (Auto-Walkthrough) ---

const aiStatusBadge = document.getElementById("aiStatusBadge");
const closeTabCheckbox = document.getElementById("closeTabCheckbox");
const startAssistedBtn = document.getElementById("startAssistedBtn");
const stopAssistedBtn = document.getElementById("stopAssistedBtn");
const copyGeminiPromptBtn = document.getElementById("copyGeminiPromptBtn");
const assistedStatusMsg = document.getElementById("assistedStatusMsg");
const assistedLogBox = document.getElementById("assistedLogBox");

function showAssistedStatus(text, type = "info") {
  assistedStatusMsg.textContent = text;
  assistedStatusMsg.className = `status ${type}`;
  assistedStatusMsg.classList.remove("hidden");
}

function renderAssistedLogs(logs) {
  if (!Array.isArray(logs) || logs.length === 0) {
    assistedLogBox.classList.add("hidden");
    return;
  }
  assistedLogBox.innerHTML = "";
  for (const item of logs) {
    const line = document.createElement("div");
    if (item.isError) line.className = "log-err";
    line.textContent = `[${item.ts}] ${item.message}`;
    assistedLogBox.appendChild(line);
  }
  assistedLogBox.classList.remove("hidden");
  assistedLogBox.scrollTop = assistedLogBox.scrollHeight;
}

function renderAssistedState(state) {
  if (!state) return;
  const running = Boolean(state.running);
  startAssistedBtn.disabled = running;
  stopAssistedBtn.classList.toggle("hidden", !running);

  if (state.message) {
    const type =
      state.status === "done" ? "success" :
      state.status === "error" ? "error" : "info";
    showAssistedStatus(state.message, type);
  }

  renderAssistedLogs(state.logs);

  if (state.status === "done") {
    // Refresh Step 4 key field automatically
    chrome.storage.local.get("apiKey").then(({ apiKey }) => {
      if (apiKey) {
        apiKeyInput.value = apiKey;
        missingNotice.classList.add("hidden");
        setConfiguredUI(true);
        showStatus("API key saved via Assisted Setup! Click 'Test Voice' to try it.", "success");
      }
    });
  }
}

async function initAssistedSetup() {
  try {
    const aiInfo = await chrome.runtime.sendMessage({ type: "CHECK_BUILTIN_AI" });
    if (aiInfo?.availability === "available" || aiInfo?.availability === "readily") {
      aiStatusBadge.textContent = "Chrome Built-in AI: Ready";
      aiStatusBadge.classList.add("ready");
    } else if (aiInfo?.availability === "downloadable" || aiInfo?.availability === "after-download") {
      aiStatusBadge.textContent = "Chrome AI: Downloadable (DOM fallback ready)";
    } else {
      aiStatusBadge.textContent = "Guided DOM Mode (Chrome AI unavailable)";
    }
  } catch {
    aiStatusBadge.textContent = "Guided DOM Mode";
  }

  const res = await chrome.runtime.sendMessage({ type: "ASSISTED_SETUP_GET_STATE" });
  if (res?.state?.running || res?.state?.message) {
    renderAssistedState(res.state);
  }
}

const stepScopeModal = document.getElementById("stepScopeModal");
const stepScopeSubtitle = document.getElementById("stepScopeSubtitle");
const scopeFromHereBtn = document.getElementById("scopeFromHereBtn");
const scopeSingleBtn = document.getElementById("scopeSingleBtn");
const cancelScopeModalBtn = document.getElementById("cancelScopeModalBtn");

const assistedConfirmModal = document.getElementById("assistedConfirmModal");
const confirmScopeLabel = document.getElementById("confirmScopeLabel");
const cancelAssistedModalBtn = document.getElementById("cancelAssistedModalBtn");
const confirmAssistedModalBtn = document.getElementById("confirmAssistedModalBtn");

const apiTermsModal = document.getElementById("apiTermsModal");
const openApiTermsBtn = document.getElementById("openApiTermsBtn");
const ackApiTermsBtn = document.getElementById("ackApiTermsBtn");

let pendingAssistedRequest = { startStep: 1, mode: "from_here", label: "All steps (1–4)" };

function closeScopeModal() {
  stepScopeModal.classList.add("hidden");
}

function closeAssistedConfirmModal() {
  assistedConfirmModal.classList.add("hidden");
}

function closeApiTermsModal() {
  apiTermsModal.classList.add("hidden");
}

function openGeminiConfirmModal(startStep, mode, stepTitle) {
  const label =
    mode === "single"
      ? `${stepTitle} (this block only)`
      : startStep === 1
        ? "All steps (1–4)"
        : `${stepTitle} & all following blocks`;
  pendingAssistedRequest = { startStep, mode, label };
  confirmScopeLabel.textContent = label;
  assistedConfirmModal.classList.remove("hidden");
}

// Top "Allow & Run Assisted Setup" runs all steps from Step 1
startAssistedBtn.addEventListener("click", () => {
  openGeminiConfirmModal(1, "from_here", "Step 1");
});

// Per-step Play buttons open the 2-option Scope Modal ("This & After" vs "This Only")
document.querySelectorAll(".step-play-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const stepNum = Number(btn.dataset.step) || 1;
    const stepTitle = btn.dataset.stepTitle || `Step ${stepNum}`;
    pendingAssistedRequest = { startStep: stepNum, mode: "single", label: stepTitle, stepTitle };
    stepScopeSubtitle.textContent = `Selected: ${stepTitle}`;
    // Hide "This & After" on Step 4 since there are no blocks after Step 4
    scopeFromHereBtn.classList.toggle("hidden", stepNum >= 4);
    stepScopeModal.classList.remove("hidden");
  });
});

scopeFromHereBtn.addEventListener("click", () => {
  const { startStep, stepTitle } = pendingAssistedRequest;
  closeScopeModal();
  openGeminiConfirmModal(startStep, "from_here", stepTitle || `Step ${startStep}`);
});

scopeSingleBtn.addEventListener("click", () => {
  const { startStep, stepTitle } = pendingAssistedRequest;
  closeScopeModal();
  openGeminiConfirmModal(startStep, "single", stepTitle || `Step ${startStep}`);
});

cancelScopeModalBtn.addEventListener("click", closeScopeModal);
stepScopeModal.addEventListener("click", (e) => {
  if (e.target === stepScopeModal) closeScopeModal();
});

cancelAssistedModalBtn.addEventListener("click", closeAssistedConfirmModal);
assistedConfirmModal.addEventListener("click", (e) => {
  if (e.target === assistedConfirmModal) closeAssistedConfirmModal();
});

confirmAssistedModalBtn.addEventListener("click", async () => {
  const { startStep, mode } = pendingAssistedRequest;
  closeAssistedConfirmModal();

  // Step 4 only does not need console.cloud.google.com permission
  if (startStep !== 4) {
    showAssistedStatus("Requesting temporary permission for console.cloud.google.com…", "info");
    try {
      const granted = await chrome.permissions.request({
        origins: ["https://console.cloud.google.com/*"]
      });
      if (!granted) {
        showAssistedStatus("Permission declined. You can follow the manual steps below anytime.", "info");
        return;
      }
    } catch (err) {
      showAssistedStatus(`Could not request permission: ${err.message}`, "error");
      return;
    }
  }

  try {
    const res = await chrome.runtime.sendMessage({
      type: "ASSISTED_SETUP_START",
      closeTabWhenDone: closeTabCheckbox.checked,
      startStep,
      mode
    });

    if (!res?.ok && res?.error) {
      showAssistedStatus(res.error, "error");
    }
  } catch (err) {
    showAssistedStatus(`Could not start assisted setup: ${err.message}`, "error");
  }
});

// Separate Startup API Costs & Google Terms modal
openApiTermsBtn.addEventListener("click", () => {
  apiTermsModal.classList.remove("hidden");
});

ackApiTermsBtn.addEventListener("click", async () => {
  await chrome.storage.local.set({ apiTermsAcknowledged: true });
  closeApiTermsModal();
});

apiTermsModal.addEventListener("click", (e) => {
  if (e.target === apiTermsModal) closeApiTermsModal();
});

async function checkStartupApiTermsNotice() {
  const { apiTermsAcknowledged } = await chrome.storage.local.get("apiTermsAcknowledged");
  if (!apiTermsAcknowledged) {
    apiTermsModal.classList.remove("hidden");
  }
}

stopAssistedBtn.addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "ASSISTED_SETUP_STOP" });
});

copyGeminiPromptBtn.addEventListener("click", async () => {
  const prompt =
    "Open https://console.cloud.google.com/apis/library/texttospeech.googleapis.com, enable the Cloud Text-to-Speech API on my selected project, then go to APIs & Services > Credentials, click '+ Create credentials' > 'API key', restrict the API key to only 'Cloud Text-to-Speech API' (leave Application restrictions as None), click Create, and show me the created API key so I can paste it into Audibly.";
  try {
    await navigator.clipboard.writeText(prompt);
    showAssistedStatus("Copied! Paste this into Chrome's Gemini side panel if you'd like Gemini in Chrome to walk through it.", "success");
  } catch {
    showAssistedStatus("Could not copy to clipboard automatically.", "error");
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "ASSISTED_SETUP_STATUS" && msg.state) {
    renderAssistedState(msg.state);
  }
});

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
    if (!stepScopeModal.classList.contains("hidden")) closeScopeModal();
    if (!assistedConfirmModal.classList.contains("hidden")) closeAssistedConfirmModal();
    if (!apiTermsModal.classList.contains("hidden")) closeApiTermsModal();
    if (!voiceScriptPopover.classList.contains("hidden")) closeScriptPopover();
    if (setupSettingsModal && !setupSettingsModal.classList.contains("hidden")) closeSetupSettingsModal();
  }
});

// =========================================================================
// Multi-Provider Setup (Google Cloud TTS · OpenAI Voices · Amazon Polly)
// =========================================================================

const providerChooser = document.getElementById("providerChooser");
const googleProviderPane = document.getElementById("googleProviderPane");
const openaiProviderPane = document.getElementById("openaiProviderPane");
const amazonProviderPane = document.getElementById("amazonProviderPane");
const googleProviderStatus = document.getElementById("googleProviderStatus");
const openaiProviderStatus = document.getElementById("openaiProviderStatus");
const amazonProviderStatus = document.getElementById("amazonProviderStatus");

// OpenAI Setup DOM
const openaiVoiceSearch = document.getElementById("openaiVoiceSearch");
const openaiFilterPills = document.getElementById("openaiFilterPills");
const openaiVoiceList = document.getElementById("openaiVoiceList");
const openaiVoicePreviewStatus = document.getElementById("openaiVoicePreviewStatus");
const openaiKeyInput = document.getElementById("openaiKeyInput");
const toggleOpenaiKeyBtn = document.getElementById("toggleOpenaiKeyBtn");
const openaiModelSelect = document.getElementById("openaiModelSelect");
const openaiSpendCapInput = document.getElementById("openaiSpendCapInput");
const openaiBaseUrlInput = document.getElementById("openaiBaseUrlInput");
const saveOpenaiKeyBtn = document.getElementById("saveOpenaiKeyBtn");
const testOpenaiVoiceBtn = document.getElementById("testOpenaiVoiceBtn");
const clearOpenaiKeyBtn = document.getElementById("clearOpenaiKeyBtn");
const openaiStatusMsg = document.getElementById("openaiStatusMsg");
const copyOpenaiPromptBtn = document.getElementById("copyOpenaiPromptBtn");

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

let activeOpenaiFilter = "all";
let activeAmazonFilter = "all";
let selectedOpenaiVoice = "nova";
let selectedAmazonVoice = "polly:neural:Joanna";
let cachedAmazonSetupVoices = [];

function showProviderMsg(el, text, type = "info") {
  if (!el) return;
  el.textContent = text;
  el.className = `status ${type}`;
  el.classList.remove("hidden");
}

function setProviderTab(provider) {
  const p = provider === "openai" || provider === "openai-compat"
    ? "openai"
    : (provider === "amazon" ? "amazon" : "google");

  if (googleProviderPane) googleProviderPane.classList.toggle("hidden", p !== "google");
  if (openaiProviderPane) openaiProviderPane.classList.toggle("hidden", p !== "openai");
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
  const data = await chrome.storage.local.get([
    "apiKey",
    "customApiKey",
    "customApiBaseUrl",
    "awsAccessKeyId",
    "awsSecretAccessKey"
  ]);
  const hasGoogle = Boolean((data.apiKey || "").trim());
  const hasOpenai = Boolean((data.customApiKey || "").trim()) || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(data.customApiBaseUrl || "");
  const hasAmazon = Boolean((data.awsAccessKeyId || "").trim() && (data.awsSecretAccessKey || "").trim());

  const applyPill = (el, connected) => {
    if (!el) return;
    el.textContent = connected ? "Connected" : "Not Set Up";
    el.classList.toggle("connected", connected);
  };
  applyPill(googleProviderStatus, hasGoogle);
  applyPill(openaiProviderStatus, hasOpenai);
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
    : `${voice.gender || ""} · ${voice.desc || "OpenAI Speech"}`;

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

function renderOpenaiVoiceList() {
  if (!openaiVoiceList || !window.AudiblyVoices) return;
  const list = window.AudiblyVoices.OPENAI_PRESET_VOICES || [];
  const q = (openaiVoiceSearch?.value || "").trim().toLowerCase();
  const filtered = list.filter((v) => {
    if (activeOpenaiFilter !== "all" && (v.gender || "") !== activeOpenaiFilter) return false;
    if (q) {
      return `${v.name} ${v.gender || ""} ${v.desc || ""}`.toLowerCase().includes(q);
    }
    return true;
  });

  openaiVoiceList.innerHTML = "";
  for (const v of filtered) {
    const row = buildSimpleProviderVoiceRow(
      v,
      v.name === selectedOpenaiVoice,
      async (voice) => {
        selectedOpenaiVoice = voice.name;
        await chrome.storage.local.set({ customVoice: voice.name, voiceName: voice.name, ttsProvider: "openai-compat" });
        renderOpenaiVoiceList();
      },
      async (voice, phrase) => {
        selectedOpenaiVoice = voice.name;
        await chrome.storage.local.set({ customVoice: voice.name });
        renderOpenaiVoiceList();
        const stored = await chrome.storage.local.get(["customApiKey", "customApiBaseUrl"]);
        const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(stored.customApiBaseUrl || "");
        if (!(stored.customApiKey || "").trim() && !isLocal) {
          showProviderMsg(openaiVoicePreviewStatus, "Save your OpenAI API key in Step 3 below first to hear live OpenAI voice previews.", "info");
          return;
        }
        showProviderMsg(openaiVoicePreviewStatus, `Playing OpenAI ${voice.name} — “${phrase.text}”`, "success");
        const res = await chrome.runtime.sendMessage({
          type: "SPEAK_TEXT",
          text: phrase.text,
          isSample: true,
          voiceOverride: { provider: "openai-compat", languageCode: "en-US", voiceName: voice.name }
        });
        if (!res?.ok) {
          showProviderMsg(openaiVoicePreviewStatus, res?.error || "Could not play OpenAI preview.", "error");
        }
      }
    );
    openaiVoiceList.appendChild(row);
  }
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
        await chrome.storage.local.set({
          awsVoiceName: voice.name,
          awsLanguageCode: voice.languageCode,
          voiceName: voice.name,
          languageCode: voice.languageCode,
          ttsProvider: "amazon"
        });
        renderAmazonVoiceList();
      },
      async (voice, phrase) => {
        selectedAmazonVoice = voice.name;
        await chrome.storage.local.set({ awsVoiceName: voice.name, awsLanguageCode: voice.languageCode });
        renderAmazonVoiceList();
        const stored = await chrome.storage.local.get(["awsAccessKeyId", "awsSecretAccessKey"]);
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

  // OpenAI filters & controls
  openaiVoiceSearch?.addEventListener("input", renderOpenaiVoiceList);
  openaiFilterPills?.addEventListener("click", (e) => {
    const pill = e.target.closest(".filter-pill");
    if (!pill) return;
    activeOpenaiFilter = pill.dataset.filter || "all";
    openaiFilterPills.querySelectorAll(".filter-pill").forEach((p) => p.classList.toggle("active", p === pill));
    renderOpenaiVoiceList();
  });

  toggleOpenaiKeyBtn?.addEventListener("click", () => {
    const hidden = openaiKeyInput.type === "password";
    openaiKeyInput.type = hidden ? "text" : "password";
    toggleOpenaiKeyBtn.textContent = hidden ? "Hide" : "Show";
  });

  saveOpenaiKeyBtn?.addEventListener("click", async () => {
    const key = (openaiKeyInput?.value || "").trim();
    const baseUrl = (openaiBaseUrlInput?.value || "https://api.openai.com/v1").trim().replace(/\/+$/, "");
    const model = openaiModelSelect?.value || "tts-1";
    const spendCap = Math.max(1, Number(openaiSpendCapInput?.value) || 5);

    // If using a non-default base URL, request least-privilege host permission for that origin only
    if (baseUrl !== "https://api.openai.com/v1" && chrome.permissions?.request) {
      try {
        const origin = new URL(baseUrl).origin;
        const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
        if (!granted) {
          showProviderMsg(openaiStatusMsg, "Host permission was declined for your custom Base URL.", "error");
          return;
        }
      } catch {
        showProviderMsg(openaiStatusMsg, "Please enter a valid http(s) Base URL.", "error");
        return;
      }
    }

    saveOpenaiKeyBtn.disabled = true;
    showProviderMsg(openaiStatusMsg, "Verifying OpenAI API key…", "info");
    try {
      const res = await chrome.runtime.sendMessage({ type: "VALIDATE_OPENAI_KEY", apiKey: key, baseUrl });
      if (!res?.ok) {
        showProviderMsg(openaiStatusMsg, res?.error || "OpenAI key validation failed.", "error");
        return;
      }
      await chrome.storage.local.set({
        ttsProvider: "openai-compat",
        customApiKey: key,
        customApiBaseUrl: baseUrl,
        customModel: model,
        customVoice: selectedOpenaiVoice,
        openaiSpendCapUsd: spendCap
      });
      if (testOpenaiVoiceBtn) testOpenaiVoiceBtn.disabled = false;
      if (clearOpenaiKeyBtn) clearOpenaiKeyBtn.classList.remove("hidden");
      showProviderMsg(openaiStatusMsg, `Connected! OpenAI Voices is now active (Spend Guard: $${spendCap.toFixed(2)}/mo). Click "Test OpenAI Voice" to hear it!`, "success");
      await refreshProviderStatusBadges();
    } finally {
      saveOpenaiKeyBtn.disabled = false;
    }
  });

  testOpenaiVoiceBtn?.addEventListener("click", async () => {
    const phrase = pickRandomPhrase();
    showProviderMsg(openaiStatusMsg, `Speaking test sample with OpenAI ${selectedOpenaiVoice}…`, "info");
    const res = await chrome.runtime.sendMessage({
      type: "SPEAK_TEXT",
      text: phrase.text,
      isSample: true,
      voiceOverride: { provider: "openai-compat", languageCode: "en-US", voiceName: selectedOpenaiVoice }
    });
    if (res?.ok) {
      showProviderMsg(openaiStatusMsg, `Playing OpenAI ${selectedOpenaiVoice}: “${phrase.text}”`, "success");
    } else {
      showProviderMsg(openaiStatusMsg, res?.error || "Test playback failed.", "error");
    }
  });

  clearOpenaiKeyBtn?.addEventListener("click", async () => {
    await chrome.storage.local.set({ customApiKey: "" });
    if (openaiKeyInput) openaiKeyInput.value = "";
    if (testOpenaiVoiceBtn) testOpenaiVoiceBtn.disabled = true;
    clearOpenaiKeyBtn.classList.add("hidden");
    showProviderMsg(openaiStatusMsg, "OpenAI API key removed from local storage.", "info");
    await refreshProviderStatusBadges();
  });

  copyOpenaiPromptBtn?.addEventListener("click", async () => {
    const prompt = [
      "Help me set up an OpenAI API key for the Audibly Chrome extension:",
      "1. Open https://platform.openai.com/settings/organization/billing/overview and check if I have prepaid credits (pause so I can add $5 myself if needed; never enter payment details for me and leave Auto-recharge OFF).",
      "2. Open https://platform.openai.com/api-keys, guide me to click '+ Create new secret key', name it 'Audibly', and copy the sk-... key.",
      "3. Remind me to paste the key into Audibly Setup Step 3 and click 'Validate & Save OpenAI Key'."
    ].join("\n");
    try {
      await navigator.clipboard.writeText(prompt);
      copyOpenaiPromptBtn.textContent = "Copied Gemini Prompt!";
      setTimeout(() => { copyOpenaiPromptBtn.textContent = "Copy Prompt for Gemini in Chrome"; }, 1800);
    } catch {
      // ignore
    }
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
      await chrome.storage.local.set({
        ttsProvider: "amazon",
        awsAccessKeyId: accessKeyId,
        awsSecretAccessKey: secretAccessKey,
        awsRegion: region,
        awsVoiceName: selectedAmazonVoice
      });
      const { cachedAmazonVoices } = await chrome.storage.local.get("cachedAmazonVoices");
      if (Array.isArray(cachedAmazonVoices) && cachedAmazonVoices.length > 0) {
        cachedAmazonSetupVoices = cachedAmazonVoices;
        renderAmazonVoiceList();
      }
      if (testAwsVoiceBtn) testAwsVoiceBtn.disabled = false;
      if (clearAwsKeysBtn) clearAwsKeysBtn.classList.remove("hidden");
      showProviderMsg(awsStatusMsg, `Connected! Amazon Polly (${res.voiceCount || 40}+ voices in ${region}) is now active. Click "Test Polly Voice" to hear it!`, "success");
      await refreshProviderStatusBadges();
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
    await chrome.storage.local.set({ awsAccessKeyId: "", awsSecretAccessKey: "" });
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

  // Load saved OpenAI & Amazon settings
  const saved = await chrome.storage.local.get([
    "ttsProvider",
    "customApiKey",
    "customApiBaseUrl",
    "customModel",
    "customVoice",
    "openaiSpendCapUsd",
    "awsAccessKeyId",
    "awsSecretAccessKey",
    "awsRegion",
    "awsVoiceName",
    "cachedAmazonVoices"
  ]);

  if (openaiKeyInput && saved.customApiKey) openaiKeyInput.value = saved.customApiKey;
  if (openaiBaseUrlInput && saved.customApiBaseUrl) openaiBaseUrlInput.value = saved.customApiBaseUrl;
  if (openaiModelSelect && saved.customModel) openaiModelSelect.value = saved.customModel;
  if (openaiSpendCapInput && saved.openaiSpendCapUsd) openaiSpendCapInput.value = String(saved.openaiSpendCapUsd);
  if (saved.customVoice) selectedOpenaiVoice = saved.customVoice;
  if (saved.customApiKey && testOpenaiVoiceBtn) {
    testOpenaiVoiceBtn.disabled = false;
    clearOpenaiKeyBtn?.classList.remove("hidden");
  }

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

  renderOpenaiVoiceList();
  renderAmazonVoiceList();
  await refreshProviderStatusBadges();

  const urlProvider = new URLSearchParams(window.location.search).get("provider");
  setProviderTab(urlProvider || saved.ttsProvider || "google");
}

init();
initAssistedSetup();
initSetupSettings();
initMultiProviderSetup();
checkStartupApiTermsNotice();
