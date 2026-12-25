// Floating mini-player overlay injected on demand into the active tab.
// Uses Shadow DOM so webpage CSS never breaks its styling.

(() => {
  if (window.__audiblyPlayerInitialized) return;
  window.__audiblyPlayerInitialized = true;

  const HOST_ID = "audibly-mini-player-host";
  let hostEl = null;
  let shadow = null;
  let cardEl = null;
  let playBtn = null;
  let playIcon = null;
  let stopBtn = null;
  let titleEl = null;
  let snippetEl = null;
  let currentStatus = "idle";
  let stagedText = "";
  let idleDimTimer = null;
  let isHovered = false;
  let dimEnabled = true;

  function ensureOverlay() {
    if (hostEl && document.contains(hostEl)) return;

    hostEl = document.createElement("div");
    hostEl.id = HOST_ID;
    Object.assign(hostEl.style, {
      position: "fixed",
      bottom: "20px",
      right: "20px",
      zIndex: "2147483647",
      pointerEvents: "auto"
    });

    shadow = hostEl.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        .player {
          display: flex;
          flex-direction: column;
          width: 344px;
          max-width: calc(100vw - 32px);
          padding: 11px 13px;
          border-radius: 18px;
          background: rgba(38, 33, 59, 0.94);
          color: #f6f4fa;
          border: 1px solid rgba(189, 168, 244, 0.28);
          box-shadow: 0 12px 32px rgba(48, 33, 78, 0.32);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          opacity: 0.98;
          transform: translateY(0);
          transition: background 0.35s ease, color 0.35s ease, border-color 0.35s ease, opacity 0.35s ease, box-shadow 0.35s ease, transform 0.25s ease;
        }
        /* Lighter, unobtrusive frosted state while the user is browsing the page */
        .player.is-browsing {
          background: rgba(246, 244, 250, 0.78);
          color: #26213b;
          border-color: rgba(232, 226, 239, 0.75);
          box-shadow: 0 6px 18px rgba(48, 33, 78, 0.12);
          opacity: 0.64;
        }
        .player.is-browsing .snippet { color: #475569; }
        .player.is-browsing .stop-btn { color: #475569; background: rgba(15, 23, 42, 0.08); }
        .player.is-hidden {
          opacity: 0;
          transform: translateY(14px);
          pointer-events: none;
        }
        .play-wrap {
          position: relative;
          width: 48px;
          height: 48px;
          flex-shrink: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .orbit-svg {
          position: absolute;
          inset: -6px;
          width: 60px;
          height: 60px;
          pointer-events: none;
          opacity: 0;
          transition: opacity 0.3s ease;
        }
        .play-wrap.is-playing .orbit-svg {
          opacity: 0.9;
          animation: orbitSpin 12s linear infinite;
        }
        .orbit-text {
          font-size: 4.8px;
          font-weight: 700;
          letter-spacing: 0.7px;
          fill: #93c5fd;
        }
        .player.is-browsing .orbit-text { fill: #2563eb; }

        .token-tooltip {
          position: absolute;
          bottom: calc(100% + 10px);
          left: 0;
          white-space: nowrap;
          padding: 5px 10px;
          border-radius: 8px;
          background: #0f172a;
          color: #f8fafc;
          border: 1px solid rgba(148, 163, 184, 0.35);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
          font-size: 11px;
          font-weight: 600;
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          opacity: 0;
          pointer-events: none;
          transform: translateY(4px);
          transition: opacity 0.18s ease, transform 0.18s ease;
          z-index: 10;
        }
        .play-wrap.is-playing:hover .token-tooltip {
          opacity: 1;
          transform: translateY(0);
        }

        .play-btn {
          position: relative;
          width: 40px;
          height: 40px;
          flex-shrink: 0;
          border-radius: 56% 44% 52% 48% / 48% 54% 46% 52%;
          border: none;
          background: linear-gradient(135deg, #fbbf24 0%, #f97316 45%, #e11d48 100%);
          color: #ffffff;
          font-size: 13px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          overflow: visible;
          box-shadow: 0 4px 12px rgba(249, 115, 22, 0.42), inset 0 2px 4px rgba(255, 255, 255, 0.42);
          transition: background 0.25s ease, transform 0.15s ease, border-radius 0.3s ease;
        }
        .play-btn:hover { transform: scale(1.06); }
        .play-btn:active { transform: scale(0.94); }
        .play-btn.is-playing {
          border-radius: 48% 52% 46% 54% / 54% 46% 54% 46%;
          background: linear-gradient(135deg, #c084fc 0%, #7c3aed 52%, #3730a3 100%);
          box-shadow: 0 4px 14px rgba(124, 58, 237, 0.48), inset 0 2px 4px rgba(255, 255, 255, 0.42);
        }
        .play-icon {
          position: relative;
          z-index: 2;
          line-height: 1;
          transition: opacity 0.2s ease, transform 0.25s ease;
        }
        .ring {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          opacity: 0;
          transform: rotate(-90deg);
          pointer-events: none;
        }
        .ring-track { fill: none; stroke: rgba(255,255,255,0.24); stroke-width: 2.8; }
        .ring-bar { fill: none; stroke: #ffffff; stroke-width: 2.8; stroke-linecap: round; stroke-dasharray: 88; stroke-dashoffset: 66; }

        /* Linear deterministic remaining-audio ring while playing (no bounce, no acceleration) */
        .play-btn.is-playing .ring {
          opacity: 1;
          animation: none;
          transform: rotate(-90deg);
        }
        .play-btn.is-playing .ring-bar {
          animation: none;
          stroke-dasharray: 88 88;
          transition: stroke-dashoffset 0.15s linear;
        }

        .play-btn.is-loading .play-icon { opacity: 0; transform: scale(0.45); }
        .play-btn.is-loading .ring { opacity: 1; animation: spin 1.15s linear infinite; }
        .play-btn.is-loading .ring-bar { animation: indet 1.4s ease-in-out infinite; }

        .play-btn.is-completing .play-icon { opacity: 0; transform: scale(0.45); }
        .play-btn.is-completing .ring { opacity: 1; animation: spin 0.34s linear infinite; }
        .play-btn.is-completing .ring-bar { animation: fillSolid 0.38s ease forwards; }

        .play-btn.is-glow { animation: glowPulse 0.65s ease-out forwards; }
        .play-btn.is-glow .ring { opacity: 1; animation: ringFade 0.5s ease-out forwards; }
        .play-btn.is-glow .ring-bar { stroke-dasharray: 88 0; stroke-dashoffset: 0; }
        .play-btn.is-glow .play-icon { opacity: 1; transform: scale(1); }

        @keyframes orbitSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

        @keyframes spin { from { transform: rotate(-90deg); } to { transform: rotate(270deg); } }
        @keyframes indet {
          0% { stroke-dasharray: 12 76; stroke-dashoffset: 0; }
          50% { stroke-dasharray: 54 34; stroke-dashoffset: -18; }
          100% { stroke-dasharray: 12 76; stroke-dashoffset: -88; }
        }
        @keyframes fillSolid {
          0% { stroke-dasharray: 34 54; stroke-dashoffset: 0; }
          100% { stroke-dasharray: 88 0; stroke-dashoffset: 0; }
        }
        @keyframes ringFade {
          0% { opacity: 1; transform: rotate(-90deg) scale(1); }
          100% { opacity: 0; transform: rotate(-90deg) scale(1.4); }
        }
        @keyframes glowPulse {
          0% { box-shadow: 0 0 0 0 rgba(59,130,246,0.85), 0 0 14px 4px rgba(96,165,250,0.85); }
          100% { box-shadow: 0 0 0 10px rgba(59,130,246,0), 0 0 0 0 rgba(96,165,250,0); }
        }

        .cost-strip {
          display: none;
          margin-top: 6px;
          padding-top: 6px;
          border-top: 1px solid rgba(255, 255, 255, 0.14);
          font-size: 11px;
          color: #cbd5e1;
          line-height: 1.4;
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        }
        .cost-strip.visible { display: block; }
        .cost-pill {
          display: inline-block;
          padding: 1px 6px;
          border-radius: 999px;
          background: rgba(34, 197, 94, 0.22);
          color: #86efac;
          font-weight: 700;
          margin-right: 6px;
        }
        .cost-pill.paid {
          background: rgba(245, 158, 11, 0.24);
          color: #fde68a;
        }
        .player.is-browsing .cost-strip { color: #334155; border-top-color: rgba(148, 163, 184, 0.35); }
        .player.is-browsing .cost-pill { background: rgba(22, 163, 74, 0.14); color: #15803d; }

        .player-wrap {
          display: flex;
          flex-direction: column;
        }
        .player-main {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .meta { flex: 1; min-width: 0; }
        .title {
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.01em;
          margin-bottom: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .snippet {
          font-size: 11.5px;
          color: #cbd5e1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: color 0.35s ease;
        }
        .polish-btn {
          display: none;
          align-items: center;
          gap: 4px;
          padding: 5px 9px;
          border-radius: 999px;
          border: 1px solid rgba(189, 168, 244, 0.45);
          background: rgba(105, 65, 198, 0.28);
          color: #f6f4fa;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          flex-shrink: 0;
          transition: background 0.15s ease, transform 0.12s ease;
        }
        .polish-btn.visible { display: inline-flex; }
        .polish-btn:hover:not(:disabled) { background: rgba(105, 65, 198, 0.55); transform: scale(1.03); }
        .polish-btn:disabled { opacity: 0.55; cursor: wait; }
        .player.is-browsing .polish-btn { color: #5031a4; background: rgba(105, 65, 198, 0.12); }

        .stop-btn {
          width: 28px;
          height: 28px;
          flex-shrink: 0;
          border-radius: 50%;
          border: none;
          background: rgba(255, 255, 255, 0.12);
          color: #e2e8f0;
          font-size: 13px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s ease, color 0.2s ease;
        }
        .stop-btn:hover { background: rgba(239, 68, 68, 0.85); color: #ffffff; }
      </style>
      <div class="player is-hidden" id="card">
        <div class="player-main">
          <div class="play-wrap" id="playWrap">
            <div class="token-tooltip" id="tokenTooltip">| Token Usage | 0.0K • 0</div>
            <svg class="orbit-svg" viewBox="0 0 60 60" aria-hidden="true">
              <defs>
                <path id="audiblyOrbitPath" d="M 30,30 m -24,0 a 24,24 0 1,1 48,0 a 24,24 0 1,1 -48,0"></path>
              </defs>
              <text class="orbit-text">
                <textPath id="orbitTextPath" href="#audiblyOrbitPath" startOffset="0%">0 tokens • 0.00K tokens • </textPath>
              </text>
            </svg>
            <button type="button" class="play-btn" id="playBtn" aria-label="Pause or resume">
              <svg class="ring" viewBox="0 0 36 36" aria-hidden="true">
                <circle class="ring-track" cx="18" cy="18" r="14"></circle>
                <circle class="ring-bar" id="ringBar" cx="18" cy="18" r="14"></circle>
              </svg>
              <span class="play-icon" id="playIcon">❚❚</span>
            </button>
          </div>
          <div class="meta">
            <div class="title" id="title">Audibly</div>
            <div class="snippet" id="snippet">Preparing audio…</div>
          </div>
          <button type="button" class="polish-btn" id="polishBtn" title="Rewrite with Gemini for natural spoken tone (expands numbers &amp; abbreviations)">✨ Polish</button>
          <button type="button" class="stop-btn" id="stopBtn" title="Stop reading" aria-label="Stop reading">✕</button>
        </div>
        <div class="cost-strip" id="costStrip"></div>
      </div>
    `;

    cardEl = shadow.getElementById("card");
    playBtn = shadow.getElementById("playBtn");
    playIcon = shadow.getElementById("playIcon");
    stopBtn = shadow.getElementById("stopBtn");
    titleEl = shadow.getElementById("title");
    snippetEl = shadow.getElementById("snippet");

    cardEl.addEventListener("mouseenter", () => {
      isHovered = true;
      clearTimeout(idleDimTimer);
      cardEl.classList.remove("is-browsing");
    });

    cardEl.addEventListener("mouseleave", () => {
      isHovered = false;
      scheduleBrowsingDim(1800);
    });

    playBtn.addEventListener("click", () => {
      if (currentStatus === "staged" && stagedText) {
        const textToSend = stagedText;
        stagedText = "";
        chrome.runtime.sendMessage({ type: "SPEAK_TEXT", text: textToSend, fromOverlay: true }).catch(() => {});
      } else if (currentStatus === "playing") {
        chrome.runtime.sendMessage({ type: "PAUSE" }).catch(() => {});
      } else if (currentStatus === "paused") {
        chrome.runtime.sendMessage({ type: "RESUME" }).catch(() => {});
      }
    });

    const polishBtn = shadow.getElementById("polishBtn");
    polishBtn.addEventListener("click", async () => {
      if (!stagedText || polishBtn.disabled) return;
      polishBtn.disabled = true;
      polishBtn.textContent = "✨ Polishing…";
      titleEl.textContent = "Gemini · Rewriting for natural speech…";
      try {
        const res = await chrome.runtime.sendMessage({
          type: "POLISH_TEXT_FOR_SPEECH",
          text: stagedText
        });
        if (res?.ok && res.text) {
          stagedText = res.text;
          const engineTag = res.engine === "gemini" ? "Gemini Polished" : "Normalized";
          renderState({
            status: "staged",
            stagedText: res.text,
            preview: res.preview,
            charCount: res.text.length,
            totalTokens: res.costEstimate?.tokens || Math.max(1, Math.round(res.text.length / 4)),
            costEstimate: res.costEstimate || null
          });
          titleEl.textContent = `${engineTag} · Click ▶ to play`;
        } else {
          titleEl.textContent = res?.error || "Could not polish text";
        }
      } catch {
        titleEl.textContent = "Polish unavailable on this tab";
      } finally {
        polishBtn.disabled = false;
        polishBtn.textContent = "✨ Polish";
      }
    });

    stopBtn.addEventListener("click", () => {
      if (currentStatus === "staged") {
        stagedText = "";
        renderState({ status: "idle" });
        return;
      }
      chrome.runtime.sendMessage({ type: "STOP" }).catch(() => {});
    });

    document.body.appendChild(hostEl);
  }

  function scheduleBrowsingDim(delayMs = 2600) {
    clearTimeout(idleDimTimer);
    if (!dimEnabled || isHovered || !cardEl || currentStatus === "error") return;
    idleDimTimer = setTimeout(() => {
      if (dimEnabled && !isHovered && cardEl && (currentStatus === "playing" || currentStatus === "paused")) {
        cardEl.classList.add("is-browsing");
      }
    }, delayMs);
  }

  // Lighten immediately when the user scrolls or interacts with the underlying page
  const onPageBrowse = () => {
    if (dimEnabled && !isHovered && cardEl && (currentStatus === "playing" || currentStatus === "paused")) {
      cardEl.classList.add("is-browsing");
    }
  };
  window.addEventListener("scroll", onPageBrowse, { passive: true });
  window.addEventListener("wheel", onPageBrowse, { passive: true });
  window.addEventListener("mousedown", (e) => {
    if (hostEl && !hostEl.contains(e.target)) onPageBrowse();
  }, { passive: true });

  function runCompletionHandover() {
    if (!playBtn) return;
    playBtn.classList.remove("is-loading");
    playBtn.classList.add("is-completing");
    setTimeout(() => {
      if (!playBtn) return;
      playBtn.classList.remove("is-completing");
      playBtn.classList.add("is-glow");
      setTimeout(() => {
        if (playBtn) playBtn.classList.remove("is-glow");
      }, 680);
    }, 380);
  }

  function renderState(state) {
    const prevStatus = currentStatus;
    currentStatus = state?.status || "idle";

    if (currentStatus === "idle") {
      if (cardEl) {
        cardEl.classList.add("is-hidden");
        setTimeout(() => {
          if (currentStatus === "idle" && hostEl) {
            hostEl.remove();
            hostEl = null;
          }
        }, 280);
      }
      return;
    }

    ensureOverlay();
    if (typeof state?.dimOverlayOnBrowse === "boolean") {
      dimEnabled = state.dimOverlayOnBrowse;
      if (!dimEnabled) cardEl.classList.remove("is-browsing");
    }
    cardEl.classList.remove("is-hidden");

    const partText = state.totalChunks > 1 ? ` · Part ${state.chunkIndex + 1}/${state.totalChunks}` : "";

    const playWrap = shadow.getElementById("playWrap");
    const ringBar = shadow.getElementById("ringBar");
    const tokenTooltip = shadow.getElementById("tokenTooltip");
    const orbitTextPath = shadow.getElementById("orbitTextPath");
    const tokens = Number(state.totalTokens) || 0;
    const abbrevK = (tokens / 1000).toFixed(tokens >= 10000 ? 1 : 2);
    if (tokenTooltip) {
      tokenTooltip.textContent = `| Token Usage | ${abbrevK}K • ${tokens.toLocaleString()}`;
    }
    if (orbitTextPath) {
      orbitTextPath.textContent = `${tokens.toLocaleString()} tokens • ${abbrevK}K tokens • `;
    }

    const costStrip = shadow.getElementById("costStrip");
    if (costStrip && state.costEstimate) {
      const c = state.costEstimate;
      const pctText = c.pctOfMonthly < 0.01 ? "<0.01%" : `${c.pctOfMonthly.toFixed(c.pctOfMonthly < 1 ? 3 : 2)}%`;
      const remText = c.remainingAfter >= 1_000_000
        ? `${(c.remainingAfter / 1_000_000).toFixed(2)}M`
        : `${(c.remainingAfter / 1_000).toFixed(1)}K`;
      const isPaid = c.estimatedUsd > 0;
      const priceLabel = !c.limit
        ? "No price estimate"
        : isPaid ? `~$${c.estimatedUsd.toFixed(4)} overage` : "Within free-tier estimate";
      costStrip.innerHTML =
        `<span class="cost-pill${isPaid ? " paid" : ""}">${priceLabel}</span>` +
        `${c.chars.toLocaleString()} chars · ${c.tokens.toLocaleString()} tok (${abbrevK}K) · ` +
        (c.limit ? `<strong>${pctText}</strong> of ${c.tierLabel} (${remText} left)` : c.tierLabel);
      costStrip.classList.add("visible");
    } else if (costStrip && currentStatus !== "staged") {
      costStrip.classList.remove("visible");
    }

    const polishBtn = shadow.getElementById("polishBtn");
    if (polishBtn) {
      polishBtn.classList.toggle("visible", currentStatus === "staged");
    }

    if (currentStatus === "staged") {
      stagedText = state.stagedText || "";
      cardEl.classList.remove("is-browsing");
      playWrap?.classList.remove("is-playing");
      playBtn.classList.remove("is-loading", "is-completing", "is-glow", "is-playing");
      playIcon.textContent = "▶";
      titleEl.textContent = "Audibly · Click ▶ to send and play";
      snippetEl.textContent = state.preview || "Ready to send";
    } else if (currentStatus === "loading") {
      cardEl.classList.remove("is-browsing");
      playWrap?.classList.remove("is-playing");
      playBtn.classList.remove("is-completing", "is-glow", "is-playing");
      playBtn.classList.add("is-loading");
      titleEl.textContent = `Audibly · Synthesizing…${partText}`;
      snippetEl.textContent = state.preview || "Preparing audio…";
    } else if (currentStatus === "playing") {
      playIcon.textContent = "❚❚";
      titleEl.textContent = `Audibly · Reading${partText}`;
      snippetEl.textContent = state.preview || "Playing audio…";
      playWrap?.classList.add("is-playing");
      if (prevStatus === "loading") {
        runCompletionHandover();
        setTimeout(() => {
          if (currentStatus === "playing" && playBtn) playBtn.classList.add("is-playing");
        }, 1080);
      } else {
        playBtn.classList.remove("is-loading", "is-completing", "is-glow");
        playBtn.classList.add("is-playing");
      }
      // Deterministic linear remaining-audio progress (88 -> 0 as audio plays)
      if (ringBar) {
        const progress = Math.max(0, Math.min(1, Number(state.progress) || 0));
        ringBar.style.strokeDashoffset = String((88 * progress).toFixed(2));
      }
      scheduleBrowsingDim(2600);
    } else if (currentStatus === "paused") {
      playWrap?.classList.remove("is-playing");
      playBtn.classList.remove("is-loading", "is-completing", "is-glow", "is-playing");
      playIcon.textContent = "▶";
      titleEl.textContent = `Audibly · Paused${partText}`;
      snippetEl.textContent = state.preview || "Paused";
      scheduleBrowsingDim(3000);
    } else if (currentStatus === "error") {
      cardEl.classList.remove("is-browsing");
      playWrap?.classList.remove("is-playing");
      playBtn.classList.remove("is-loading", "is-completing", "is-glow", "is-playing");
      playIcon.textContent = "!";
      titleEl.textContent = "Audibly · Error";
      snippetEl.textContent = state.error || "Playback error";
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "AUDIBLY_PLAYER_UPDATE" && msg.state) {
      renderState(msg.state);
    }
  });
})();
