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

const statusBadge = document.getElementById("statusBadge");
const statusBadgeFill = document.getElementById("statusBadgeFill");
const statusBadgeLabel = document.getElementById("statusBadgeLabel");
const chunkInfo = document.getElementById("chunkInfo");
const previewText = document.getElementById("previewText");
const errorText = document.getElementById("errorText");
const pauseResumeBtn = document.getElementById("pauseResumeBtn");
const stopBtn = document.getElementById("stopBtn");
const readSelectionBtn = document.getElementById("readSelectionBtn");
const readPageBtn = document.getElementById("readPageBtn");
const polishReadBtn = document.getElementById("polishReadBtn");

const voiceSelect = document.getElementById("voiceSelect");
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

let currentStatus = "idle";
let currentIsSample = false;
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
  await chrome.storage.local.set({ autoPolishBeforeRead: autoPolishToggle.checked });
});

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

function formatChars(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(num);
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function renderUsage(usage) {
  const month = getCurrentMonthKey();
  usageMonth.textContent = month;

  const std = usage && usage.month === month ? usage.standardChars : 0;
  const neural = usage && usage.month === month ? usage.neuralChars : 0;

  stdUsageText.textContent = `${formatChars(std)} / 4.0M`;
  stdUsageBar.style.width = `${Math.min(100, (std / 4_000_000) * 100)}%`;

  neuralUsageText.textContent = `${formatChars(neural)} / 1.0M`;
  neuralUsageBar.style.width = `${Math.min(100, (neural / 1_000_000) * 100)}%`;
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

const orbMotion = {
  rafId: null,
  lastTs: 0,
  rotY: 0.45,
  rotX: 0.35,
  rotZ: 0.1,
  phase: 0,
  energy: 0,
  hovered: false,
  tapImpulse: 0,
  tapHoldUntil: 0
};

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

function renderOrbCanvasFrame() {
  if (!voiceOrbCanvas || !voiceOrbCanvas.getContext) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssSize = 56;
  const targetPx = Math.round(cssSize * dpr);
  if (voiceOrbCanvas.width !== targetPx || voiceOrbCanvas.height !== targetPx) {
    voiceOrbCanvas.width = targetPx;
    voiceOrbCanvas.height = targetPx;
  }

  const ctx = voiceOrbCanvas.getContext("2d");
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssSize, cssSize);

  const cx = cssSize / 2;
  const cy = cssSize / 2;

  // Breathing core radius + tap bounce (sized so lobes never hit the canvas edge)
  const breath = Math.sin(orbMotion.phase) * 0.055 * orbMotion.energy;
  const tapBounce = Math.sin(orbMotion.tapImpulse * Math.PI) * 0.085;
  const coreR = 16.2 * (1 + breath + tapBounce);
  const lobeBoost = 1 + 0.24 * orbMotion.energy + 0.22 * orbMotion.tapImpulse;

  // Rotate all 3D lobes for the active voice into camera space
  const rotated = activeOrbShape.lobes.map((l) => ({
    ...rotateVec3(l, orbMotion.rotX, orbMotion.rotY, orbMotion.rotZ),
    amp: l.amp * lobeBoost
  }));

  // Sample 96 silhouette points around the 2D orthographic equator (z = 0)
  // Using a smooth spherical Gaussian kernel + soft tanh cap so there are ZERO sharp edges.
  const N = 96;
  const pts = new Array(N);
  const maxR = 26.4;
  const kSharp = activeOrbShape.sharpness || 2.2;
  for (let i = 0; i < N; i++) {
    const theta = (i / N) * Math.PI * 2;
    const dx = Math.cos(theta);
    const dy = Math.sin(theta);
    let protrusion = 0;
    for (let k = 0; k < rotated.length; k++) {
      const lobe = rotated[k];
      const dot = dx * lobe.x + dy * lobe.y;
      // Smooth spherical Gaussian bump: wide, soft, pillowy round lobes
      const bump = Math.exp(-kSharp * (1 - dot));
      protrusion += lobe.amp * 0.65 * bump;
    }
    const rawR = coreR * (1 + protrusion);
    const r = maxR * Math.tanh(rawR / maxR);
    pts[i] = { x: cx + dx * r, y: cy + dy * r };
  }

  // Build smooth closed organic silhouette path
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % N];
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5;
    if (i === 0) {
      const prev = pts[N - 1];
      ctx.moveTo((prev.x + p0.x) * 0.5, (prev.y + p0.y) * 0.5);
    }
    ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
  }
  ctx.closePath();

  // Clip to the 2D protruding silhouette and paint the selected voice's rich palette
  ctx.save();
  ctx.clip();

  if (popupVoiceOrb && popupVoiceOrb.complete && popupVoiceOrb.naturalWidth > 0) {
    // Draw the voice SVG slightly oversized and drifting with 3D yaw/pitch so its gradient fills every protruding lobe
    const driftX = Math.sin(orbMotion.rotY) * 4.5;
    const driftY = Math.sin(orbMotion.rotX) * 4.5;
    const drawSize = cssSize * 1.48;
    const hueDrift = Math.sin(orbMotion.phase * 0.65) * 14 * orbMotion.energy;
    const satDrift = 1 + Math.sin(orbMotion.phase * 0.95 + 0.8) * 0.12 * orbMotion.energy;
    const brightDrift = 1 + Math.cos(orbMotion.phase * 0.75) * 0.05 * orbMotion.energy;
    if (orbMotion.energy > 0.02) {
      ctx.filter = `hue-rotate(${hueDrift.toFixed(1)}deg) saturate(${satDrift.toFixed(2)}) brightness(${brightDrift.toFixed(2)})`;
    }
    ctx.drawImage(
      popupVoiceOrb,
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

  // Subtle 2D-perspective cues for lobes sweeping across the front face (z > 0)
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

  // Soft spherical core shading so the center reads as a round volume without harsh rim contrast
  const coreShade = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, 27);
  coreShade.addColorStop(0, "rgba(255, 255, 255, 0.2)");
  coreShade.addColorStop(0.62, "rgba(0, 0, 0, 0)");
  coreShade.addColorStop(1, "rgba(12, 8, 28, 0.16)");
  ctx.fillStyle = coreShade;
  ctx.fillRect(0, 0, cssSize, cssSize);

  ctx.restore();
  ctx.restore();
}

function tickOrbProceduralMotion(ts) {
  if (!voiceOrbCanvas) {
    orbMotion.rafId = null;
    return;
  }

  const dt = orbMotion.lastTs ? Math.min(0.05, (ts - orbMotion.lastTs) / 1000) : 0.016;
  orbMotion.lastTs = ts;

  const isActive = currentStatus === "playing" || currentStatus === "loading" || orbMotion.hovered || ts < orbMotion.tapHoldUntil;
  const targetEnergy = currentStatus === "playing"
    ? 1
    : (currentStatus === "loading"
      ? 0.9
      : (ts < orbMotion.tapHoldUntil ? 0.95 : (orbMotion.hovered ? 0.58 : 0)));

  orbMotion.energy += (targetEnergy - orbMotion.energy) * Math.min(1, dt * 6.0);
  orbMotion.tapImpulse *= Math.exp(-dt * 4.8);

  const speed = (currentStatus === "loading" ? 1.85 : 1.05) * (orbMotion.energy + orbMotion.tapImpulse * 1.15);
  orbMotion.rotY += dt * 1.25 * speed;
  orbMotion.rotX += dt * 0.78 * speed;
  orbMotion.rotZ += dt * 0.34 * speed;
  orbMotion.phase += dt * (currentStatus === "loading" ? 4.2 : 2.6);

  renderOrbCanvasFrame();

  if (!isActive && orbMotion.energy < 0.01 && orbMotion.tapImpulse < 0.01) {
    orbMotion.energy = 0;
    orbMotion.tapImpulse = 0;
    renderOrbCanvasFrame();
    orbMotion.rafId = null;
    orbMotion.lastTs = 0;
    return;
  }

  orbMotion.rafId = window.requestAnimationFrame(tickOrbProceduralMotion);
}

function syncOrbProceduralMotion(withTapImpulse = false) {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    renderOrbCanvasFrame();
    return;
  }
  if (withTapImpulse) {
    orbMotion.tapImpulse = 1;
    orbMotion.tapHoldUntil = performance.now() + 2800;
  }
  const shouldRun = withTapImpulse || orbMotion.hovered || currentStatus === "playing" || currentStatus === "loading" || orbMotion.energy > 0.01;
  if (shouldRun && !orbMotion.rafId) {
    orbMotion.lastTs = 0;
    orbMotion.rafId = window.requestAnimationFrame(tickOrbProceduralMotion);
  } else if (!shouldRun) {
    renderOrbCanvasFrame();
  }
}

if (popupVoiceOrb) {
  popupVoiceOrb.addEventListener("load", () => {
    applyVoiceAccentColors();
    renderOrbCanvasFrame();
  });
}

if (voiceOrbPlayBtn) {
  voiceOrbPlayBtn.addEventListener("mouseenter", () => {
    orbMotion.hovered = true;
    syncOrbProceduralMotion();
  });
  voiceOrbPlayBtn.addEventListener("mouseleave", () => {
    orbMotion.hovered = false;
    syncOrbProceduralMotion();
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

async function playSelectedVoiceSample() {
  if (!voiceSelect.value) return;
  const [languageCode, voiceName] = voiceSelect.value.split("|");
  const phrase = pickRandomOrbDemoPhrase();
  currentIsSample = true;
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
    voiceOverride: { languageCode, voiceName }
  });
  if (!res?.ok && res?.error) {
    orbMotion.tapHoldUntil = 0;
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
}

if (voiceOrbPlayBtn) {
  voiceOrbPlayBtn.addEventListener("click", async () => {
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
  stopHostedSampleAudio();
  await chrome.runtime.sendMessage({ type: "STOP" });
  if (!chrome.runtime.id) {
    renderPlaybackState({ status: "idle", isSample: false, progress: 0, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

readSelectionBtn.addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "READ_ACTIVE_TAB", selectionOnly: true });
  if (!res?.ok && res?.error) {
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

readPageBtn.addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "READ_ACTIVE_TAB", selectionOnly: false });
  if (!res?.ok && res?.error) {
    renderPlaybackState({ status: "error", error: res.error, totalChunks: 0, chunkIndex: 0, preview: "" });
  }
});

polishReadBtn.addEventListener("click", async () => {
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

function populatePopupVoices(voiceList, selectedVal) {
  if (!window.AudiblyVoices) return;
  const std = voiceList.filter((v) => v.tier === "standard");
  const neural = voiceList.filter((v) => v.tier === "neural");

  voiceSelect.innerHTML = "";
  const addGroup = (label, items) => {
    const grp = document.createElement("optgroup");
    grp.label = label;
    for (const v of items) {
      const opt = document.createElement("option");
      opt.value = `${v.languageCode}|${v.name}`;
      opt.textContent = window.AudiblyVoices.formatRealVoiceLabel(v);
      opt.dataset.gender = v.gender || "";
      grp.appendChild(opt);
    }
    voiceSelect.appendChild(grp);
  };

  addGroup("Standard — 4M free chars/month", std);
  addGroup("WaveNet, Neural2 & Chirp 3: HD — Free tier", neural);

  if ([...voiceSelect.options].some((o) => o.value === selectedVal)) {
    voiceSelect.value = selectedVal;
  }
}

function syncPopupVoiceOrb() {
  if (!popupVoiceOrb || !voiceSelect.value) return;
  const [, voiceName] = voiceSelect.value.split("|");
  const gender = voiceSelect.options[voiceSelect.selectedIndex]?.dataset?.gender || "";
  if (voiceName) {
    activeOrbShape = buildVoiceLobes(voiceName);
    orbMotion.rotY = activeOrbShape.initRotY;
    orbMotion.rotX = activeOrbShape.initRotX;
    orbMotion.rotZ = activeOrbShape.initRotZ;
    popupVoiceOrb.src = window.AudiblyVoices
      ? window.AudiblyVoices.getVoiceOrbDataUrl(voiceName, gender)
      : `icons/voices/${voiceName}.svg`;
    applyVoiceAccentColors();
    renderOrbCanvasFrame();
  }
}

voiceSelect.addEventListener("change", async () => {
  const [languageCode, voiceName] = voiceSelect.value.split("|");
  syncPopupVoiceOrb();
  await chrome.storage.local.set({ languageCode, voiceName });
  await playSelectedVoiceSample();
});

speedSlider.addEventListener("input", () => {
  speedValue.textContent = `${Number(speedSlider.value).toFixed(2)}×`;
});

speedSlider.addEventListener("change", async () => {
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
  syncGuardStateLabel();
  await chrome.storage.local.set({ freeTierGuard: freeTierGuardToggle.checked });
});

autoSendToggle.addEventListener("change", async () => {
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
    "languageCode",
    "voiceName",
    "speakingRate",
    "pitch",
    "usage",
    "freeTierGuard",
    "autoSendContextMenu",
    "autoPolishBeforeRead",
    "showOverlay",
    "dimOverlayOnBrowse",
    "theme",
    "cachedFreeVoices"
  ]);

  const theme = data.theme || "light";
  applyTheme(theme);
  darkThemeToggle.checked = theme === "dark";

  const pitch = Number(data.pitch) || 0;
  pitchSlider.value = String(pitch);
  pitchValue.textContent = `${pitch > 0 ? "+" : ""}${pitch.toFixed(1)} st`;
  autoPolishToggle.checked = Boolean(data.autoPolishBeforeRead);
  showOverlayToggle.checked = data.showOverlay !== false;
  dimOverlayToggle.checked = data.dimOverlayOnBrowse !== false;

  hasConfiguredKey = Boolean(data.apiKey);
  if (!hasConfiguredKey) {
    unconfiguredView.classList.remove("hidden");
    configuredView.classList.add("hidden");
    return;
  }

  unconfiguredView.classList.add("hidden");
  configuredView.classList.remove("hidden");

  const lang = data.languageCode || "en-US";
  const voice = data.voiceName || "en-US-Standard-C";
  const val = `${lang}|${voice}`;
  if (window.AudiblyVoices) {
    const list = Array.isArray(data.cachedFreeVoices) && data.cachedFreeVoices.length > 0
      ? data.cachedFreeVoices
      : window.AudiblyVoices.BUILTIN_FREE_VOICES;
    populatePopupVoices(list, val);
  } else if ([...voiceSelect.options].some((o) => o.value === val)) {
    voiceSelect.value = val;
  }
  syncPopupVoiceOrb();

  const rate = Number(data.speakingRate) || 1.0;
  speedSlider.value = String(rate);
  speedValue.textContent = `${rate.toFixed(2)}×`;

  freeTierGuardToggle.checked = data.freeTierGuard !== false;
  syncGuardStateLabel();
  setConnectionState(hasConfiguredKey ? "connected" : "disconnected");
  autoSendToggle.checked = data.autoSendContextMenu !== false;

  renderUsage(data.usage);

  const res = await chrome.runtime.sendMessage({ type: "GET_STATE" });
  if (res?.state) {
    renderPlaybackState(res.state);
  }
}

init();
