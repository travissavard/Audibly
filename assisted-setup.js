// Optional Assisted Setup Engine for Audibly
// Uses Chrome's Built-in AI (LanguageModel / Gemini Nano) when available,
// with deterministic DOM matching as a reliable fallback.
// Only runs after explicit user consent via chrome.permissions.request().

const AUDIBLY_PROJECT_NAME = "Audibly-Chrome";
const AUDIBLY_PROJECT_REGEX = /audibly/i;

const OVERALL_SETUP_GOAL = [
  "Overall Goal: Set up a FREE-TIER Google Cloud Text-to-Speech API key for the Audibly Chrome extension.",
  "Required milestones in order:",
  "1. Use an existing Google Cloud project matching 'Audibly' (e.g. 'Audibly-Chrome'), or create 'Audibly-Chrome'.",
  "2. Confirm a billing account is linked for free-tier access (NEVER enter payment info or click paid upgrades; if billing is missing, ask the user).",
  "3. Ensure 'Cloud Text-to-Speech API' is enabled on that project.",
  "4. On APIs & Services > Credentials, click '+ Create credentials' > 'API key', open 'Select API restrictions' (NOT the '?' help icon), select ONLY 'Cloud Text-to-Speech API', click 'OK', keep Application restrictions = 'None', and click 'Create'.",
  "5. Wait for the 'API key created' dialog showing an AIza... key.",
  "Never click '?' help tooltips, never click paid upgrade buttons, and never repeat a failed click."
].join("\n");

let assistedState = {
  running: false,
  runId: 0,
  tabId: null,
  status: "idle", // idle | running | done | stopped | error
  message: "",
  aiUsed: false,
  logs: []
};

function broadcastAssistedState() {
  chrome.runtime.sendMessage({
    type: "ASSISTED_SETUP_STATUS",
    state: { ...assistedState, logs: [...assistedState.logs] }
  }).catch(() => {});
}

function logAssistedStep(message, { isError = false, bannerMode = null, updateBanner = true } = {}) {
  const now = new Date();
  const ts = now.toTimeString().slice(0, 8);
  assistedState.message = message;
  assistedState.logs.push({ ts, message, isError });
  if (assistedState.logs.length > 30) {
    assistedState.logs.shift();
  }
  broadcastAssistedState();
  if (updateBanner && assistedState.tabId) {
    const mode = bannerMode || (isError ? "error" : "running");
    updatePageBanner(assistedState.tabId, message, assistedState.logs.slice(-3), mode);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function checkBuiltInAiStatus() {
  try {
    if (typeof LanguageModel === "undefined") {
      return { supported: false, availability: "unavailable" };
    }
    const availability = await LanguageModel.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }]
    });
    return { supported: availability !== "no" && availability !== "unavailable", availability };
  } catch {
    return { supported: false, availability: "unavailable" };
  }
}

async function createLocalAiSession(timeoutMs = 3000) {
  try {
    const info = await checkBuiltInAiStatus();
    if (info.availability !== "available" && info.availability !== "readily") {
      return null;
    }
    const createPromise = LanguageModel.create({
      initialPrompts: [
        {
          role: "system",
          content:
            OVERALL_SETUP_GOAL + "\n\n" +
            "You are a careful browser setup assistant. Given the current sub-goal, URL, page snippet, and numbered interactive elements, decide the SINGLE best next action. " +
            'Reply ONLY with strict JSON: {"thought":"short reasoning","action":"click|type|scroll_down|scroll_up|wait|need_user","index":0,"text":"","reason":""}'
        }
      ]
    });
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs));
    return await Promise.race([createPromise, timeoutPromise]);
  } catch {
    return null;
  }
}

async function aiDecideNextAction(session, subGoal, url, pageSnippet, candidates, historyLines = []) {
  if (!session) return null;
  try {
    const list = candidates
      .slice(0, 35)
      .map((c) => `${c.idx}: [${c.tag}${c.role ? `/${c.role}` : ""}] "${c.text}"${c.aria ? ` (aria: ${c.aria})` : ""}`)
      .join("\n");
    const prompt = [
      `Sub-goal: ${subGoal}`,
      `URL: ${url}`,
      historyLines.length ? `Recent attempts:\n${historyLines.slice(-4).join("\n")}` : "",
      `Visible page text:\n${pageSnippet.slice(0, 900)}`,
      `Interactive elements:\n${list}`,
      "Respond with JSON only:"
    ].filter(Boolean).join("\n\n");

    const raw = await session.prompt(prompt);
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

async function aiSelectCandidate(session, goal, candidates) {
  if (!session || !candidates.length) return -1;
  const decision = await aiDecideNextAction(session, goal, "", "", candidates, []);
  if (decision?.thought) {
    logAssistedStep(`AI thought: ${decision.thought}`);
  }
  const idx = Number(decision?.index);
  return decision?.action === "click" && Number.isInteger(idx) && idx >= 0 ? idx : -1;
}

async function updatePageBanner(tabId, text, recentLogs = [], mode = "running") {
  // mode: "running" | "paused" | "error"
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (bannerText, logs, bannerMode) => {
        let el = document.getElementById("audibly-assisted-banner");
        if (!el) {
          el = document.createElement("div");
          el.id = "audibly-assisted-banner";
          Object.assign(el.style, {
            position: "fixed",
            bottom: "16px",
            left: "16px",
            zIndex: "2147483647",
            width: "375px",
            maxWidth: "calc(100vw - 32px)",
            padding: "12px 14px",
            borderRadius: "12px",
            fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
            fontSize: "12.5px",
            color: "#ffffff",
            boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
            border: "1px solid rgba(255,255,255,0.22)"
          });

          const header = document.createElement("div");
          Object.assign(header.style, {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            marginBottom: "6px"
          });

          const titleWrap = document.createElement("div");
          Object.assign(titleWrap.style, { display: "flex", alignItems: "center", gap: "8px", fontWeight: "700" });
          const dot = document.createElement("span");
          dot.id = "audibly-assisted-dot";
          Object.assign(dot.style, {
            width: "9px",
            height: "9px",
            borderRadius: "50%",
            background: "#4ade80",
            display: "inline-block",
            flexShrink: "0"
          });
          const title = document.createElement("span");
          title.id = "audibly-assisted-title";
          title.textContent = "Audibly Assisted Setup";
          titleWrap.appendChild(dot);
          titleWrap.appendChild(title);

          const btnGroup = document.createElement("div");
          Object.assign(btnGroup.style, { display: "flex", alignItems: "center", gap: "6px" });

          const resumeBtn = document.createElement("button");
          resumeBtn.id = "audibly-assisted-resume";
          resumeBtn.textContent = "Resume ▶";
          Object.assign(resumeBtn.style, {
            display: "none",
            background: "#16a34a",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.45)",
            borderRadius: "999px",
            padding: "3px 10px",
            fontSize: "11.5px",
            fontWeight: "700",
            cursor: "pointer"
          });
          resumeBtn.onclick = () => {
            window.__audiblyUserResumed = true;
            resumeBtn.style.display = "none";
          };

          const stopBtn = document.createElement("button");
          stopBtn.textContent = "Stop";
          Object.assign(stopBtn.style, {
            background: "rgba(255,255,255,0.18)",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.35)",
            borderRadius: "999px",
            padding: "3px 10px",
            fontSize: "11.5px",
            fontWeight: "600",
            cursor: "pointer"
          });
          stopBtn.onclick = () => {
            window.__audiblyUserStopped = true;
            el.remove();
          };

          btnGroup.appendChild(resumeBtn);
          btnGroup.appendChild(stopBtn);
          header.appendChild(titleWrap);
          header.appendChild(btnGroup);

          const currentLine = document.createElement("div");
          currentLine.id = "audibly-assisted-banner-text";
          Object.assign(currentLine.style, { fontWeight: "600", marginBottom: "6px", lineHeight: "1.35" });

          const logBox = document.createElement("div");
          logBox.id = "audibly-assisted-banner-logs";
          Object.assign(logBox.style, {
            fontSize: "11px",
            lineHeight: "1.4",
            opacity: "0.9",
            borderTop: "1px solid rgba(255,255,255,0.2)",
            paddingTop: "6px",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          });

          el.appendChild(header);
          el.appendChild(currentLine);
          el.appendChild(logBox);
          document.body.appendChild(el);
        }

        const isErr = bannerMode === "error";
        const isPaused = bannerMode === "paused";
        el.style.background = isErr
          ? "rgba(153, 27, 27, 0.96)"
          : isPaused
            ? "rgba(146, 64, 14, 0.97)"
            : "rgba(30, 58, 138, 0.96)";

        const dot = document.getElementById("audibly-assisted-dot");
        if (dot) dot.style.background = isErr ? "#fca5a5" : isPaused ? "#fde047" : "#4ade80";

        const titleEl = document.getElementById("audibly-assisted-title");
        if (titleEl) {
          titleEl.textContent = isPaused
            ? "Action Needed (Paused)"
            : isErr
              ? "Assisted Setup Paused"
              : "Audibly Assisted Setup";
        }

        const resumeBtn = document.getElementById("audibly-assisted-resume");
        if (resumeBtn) {
          resumeBtn.style.display = isPaused ? "inline-block" : "none";
        }

        const lbl = document.getElementById("audibly-assisted-banner-text");
        if (lbl) lbl.textContent = bannerText;

        const logBox = document.getElementById("audibly-assisted-banner-logs");
        if (logBox && Array.isArray(logs)) {
          logBox.innerHTML = "";
          for (const item of logs) {
            const line = document.createElement("div");
            line.textContent = `[${item.ts}] ${item.message}`;
            logBox.appendChild(line);
          }
        }
      },
      args: [text, recentLogs, mode]
    });
  } catch {
    // Tab may be navigating or on accounts.google.com
  }
}

async function pauseForUserInput(tabId, runId, reason, autoResumeCheckFn = null, maxWaitMs = 180000) {
  assistedState.status = "paused";
  logAssistedStep(`Paused — ${reason} (Complete this on the page, then click "Resume ▶" on the overlay.)`, {
    bannerMode: "paused"
  });

  // Reset resume flag in the page
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => { window.__audiblyUserResumed = false; }
    });
  } catch { /* ignore */ }

  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    if (await checkUserStoppedInPage(tabId)) throw new Error("USER_STOPPED");

    // Check if user clicked "Resume ▶" in the overlay
    try {
      const res = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          if (window.__audiblyUserResumed) {
            window.__audiblyUserResumed = false;
            return true;
          }
          return false;
        }
      });
      if (res?.[0]?.result) {
        assistedState.status = "running";
        logAssistedStep("Resuming Assisted Setup…");
        return true;
      }
    } catch { /* tab may be navigating */ }

    // Or auto-resume if the required condition is already satisfied!
    if (autoResumeCheckFn) {
      try {
        if (await autoResumeCheckFn()) {
          assistedState.status = "running";
          logAssistedStep("Detected completion — automatically resuming Assisted Setup!");
          return true;
        }
      } catch { /* ignore */ }
    }

    await sleep(1200);
  }
  throw new Error(`Timed out waiting for user input: ${reason}`);
}

async function removePageBanner(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const el = document.getElementById("audibly-assisted-banner");
        if (el) el.remove();
      }
    });
  } catch {
    // Ignore
  }
}

async function checkUserStoppedInPage(tabId) {
  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => Boolean(window.__audiblyUserStopped)
    });
    return Boolean(res?.[0]?.result);
  } catch {
    return false;
  }
}

async function getTabInfo(tabId) {
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return null;
  }
}

async function waitForCloudConsole(tabId, runId, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!assistedState.running || assistedState.runId !== runId) return null;
    const tab = await getTabInfo(tabId);
    if (!tab) throw new Error("Helper tab was closed.");
    if (tab.url && tab.url.startsWith("https://console.cloud.google.com/") && tab.status === "complete") {
      if (await checkUserStoppedInPage(tabId)) {
        throw new Error("USER_STOPPED");
      }
      return tab;
    }
    if (tab.url && tab.url.includes("accounts.google.com")) {
      assistedState.message = "Waiting for you to sign in to Google Cloud…";
      broadcastAssistedState();
    }
    await sleep(800);
  }
  throw new Error("Timed out waiting for Google Cloud Console to load.");
}

async function collectInteractiveElements(tabId) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const selector = [
        "button",
        "a",
        "input",
        "[role='button']",
        "[role='menuitem']",
        "[role='option']",
        "[role='checkbox']",
        "[role='combobox']",
        "[role='listbox']",
        "mat-select",
        "cfc-select",
        "mat-option",
        "mat-checkbox"
      ].join(", ");

      // Traverse main DOM + Shadow DOM roots so Angular/WebComponent controls are never missed
      const seen = new Set();
      const nodes = [];
      function walk(root) {
        if (!root) return;
        for (const el of root.querySelectorAll(selector)) {
          if (!seen.has(el)) {
            seen.add(el);
            nodes.push(el);
          }
        }
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      }
      walk(document);

      const results = [];
      let idx = 0;
      for (const el of nodes) {
        if (el.closest("#audibly-assisted-banner")) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) continue;
        const style = window.getComputedStyle(el);
        if (style.visibility === "hidden" || style.display === "none" || style.opacity === "0") continue;
        const text = (el.innerText || el.textContent || el.placeholder || "").replace(/\s+/g, " ").trim().slice(0, 120);
        const aria = (el.getAttribute("aria-label") || "").trim().slice(0, 120);
        const role = (el.getAttribute("role") || "").trim().toLowerCase();
        if (!text && !aria) continue;
        el.dataset.audiblyIdx = String(idx);
        results.push({ idx, tag: el.tagName.toLowerCase(), role, text, aria, width: Math.round(rect.width) });
        idx++;
      }
      return results;
    }
  });
  return res?.[0]?.result || [];
}

async function clickTaggedElement(tabId, audiblyIdx) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: (targetIdx) => {
      function findTagged(root) {
        const direct = root.querySelector(`[data-audibly-idx="${targetIdx}"]`);
        if (direct) return direct;
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) {
            const found = findTagged(el.shadowRoot);
            if (found) return found;
          }
        }
        return null;
      }
      const el = findTagged(document);
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const prevOutline = el.style.outline;
      el.style.outline = "3px solid #f59e0b";
      setTimeout(() => { el.style.outline = prevOutline; }, 900);

      // Robust click sequence for Angular Material / Cloud Console controls
      el.focus?.();
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
      el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, composed: true }));
      el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, composed: true }));
      el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
      el.click();
      return true;
    },
    args: [audiblyIdx]
  });
  return Boolean(res?.[0]?.result);
}

async function scrollDrawersAndPage(tabId, direction = "down") {
  const delta = direction === "up" ? -380 : 380;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (dy) => {
        window.scrollBy({ top: dy, behavior: "smooth" });
        const scrollables = document.querySelectorAll(
          ".cdk-overlay-pane, .mat-mdc-select-panel, mat-drawer, [role='dialog'], cfc-panel, .cfc-panel-body, main"
        );
        for (const el of scrollables) {
          if (el.scrollHeight > el.clientHeight + 20) {
            el.scrollBy({ top: dy, behavior: "smooth" });
          }
        }
      },
      args: [delta]
    });
  } catch {
    // Ignore
  }
}

async function runAiRecoveryLoop(tabId, runId, session, subGoal, isGoalAchievedFn, maxTurns = 5) {
  const history = [];
  const clickedCounts = new Map();

  for (let turn = 1; turn <= maxTurns; turn++) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    if (await checkUserStoppedInPage(tabId)) throw new Error("USER_STOPPED");

    if (await isGoalAchievedFn()) {
      logAssistedStep(`Goal verified: ${subGoal}`);
      return true;
    }

    const tab = await getTabInfo(tabId);
    const candidates = await collectInteractiveElements(tabId);
    const snippetRes = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 1000)
    });
    const snippet = snippetRes?.[0]?.result || "";

    if (!session) {
      // Even without Gemini Nano, try scrolling drawers/page as a fallback before giving up
      logAssistedStep(`Fallback attempt ${turn}/${maxTurns}: scrolling page/drawer to reveal controls…`);
      await scrollDrawersAndPage(tabId, turn % 2 === 1 ? "down" : "up");
      await sleep(900);
      continue;
    }

    logAssistedStep(`AI recovery (${turn}/${maxTurns}): analyzing screen for "${subGoal}"…`);
    const decision = await aiDecideNextAction(session, subGoal, tab?.url || "", snippet, candidates, history);
    if (!decision) {
      await scrollDrawersAndPage(tabId, "down");
      await sleep(800);
      continue;
    }

    if (decision.thought) {
      logAssistedStep(`AI thinking: ${decision.thought}`);
    }

    if (decision.action === "need_user") {
      logAssistedStep(`Paused for you: ${decision.reason || decision.thought || subGoal}`);
      return false;
    }

    if (decision.action === "scroll_down" || decision.action === "scroll_up") {
      await scrollDrawersAndPage(tabId, decision.action === "scroll_up" ? "up" : "down");
      history.push(`Turn ${turn}: scrolled ${decision.action}`);
      await sleep(900);
      continue;
    }

    if (decision.action === "wait") {
      history.push(`Turn ${turn}: waited`);
      await sleep(1500);
      continue;
    }

    if (decision.action === "click") {
      const idx = Number(decision.index);
      const cand = candidates.find((c) => c.idx === idx);
      const count = clickedCounts.get(idx) || 0;
      const isRisky = cand && /help|tooltip|upgrade|activate full|billing/i.test(`${cand.text} ${cand.aria}`);
      if (cand && count < 2 && !isRisky) {
        clickedCounts.set(idx, count + 1);
        logAssistedStep(`AI fallback clicking "${cand.text || cand.aria}"…`);
        await clickTaggedElement(tabId, idx);
        history.push(`Turn ${turn}: clicked [${idx}] "${cand.text || cand.aria}"`);
        await sleep(1100);
      } else {
        history.push(`Turn ${turn}: skipped unsafe/repeated click [${idx}]`);
        await scrollDrawersAndPage(tabId, "down");
        await sleep(800);
      }
      continue;
    }

    if (decision.action === "type" && decision.text) {
      await typeIntoFilterInput(tabId, decision.text);
      history.push(`Turn ${turn}: typed "${decision.text}"`);
      await sleep(900);
    }
  }

  return await isGoalAchievedFn();
}

async function findAndClick(tabId, runId, session, goal, deterministicMatcher, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    if (await checkUserStoppedInPage(tabId)) throw new Error("USER_STOPPED");

    const candidates = await collectInteractiveElements(tabId);
    // 1. Try deterministic matcher first for speed & precision
    let matched = candidates.find(deterministicMatcher);

    // 2. If not matched and Chrome Built-in AI (Gemini Nano) is available, ask it!
    if (!matched && session && candidates.length > 0) {
      const aiIdx = await aiSelectCandidate(session, goal, candidates);
      if (aiIdx >= 0 && candidates[aiIdx]) {
        matched = candidates[aiIdx];
        assistedState.aiUsed = true;
      }
    }

    if (matched) {
      const ok = await clickTaggedElement(tabId, matched.idx);
      if (ok) return matched;
    }
    await sleep(700);
  }
  return null;
}

async function typeIntoFilterInput(tabId, value) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: (textToType) => {
      function collectInputs(root, out = []) {
        if (!root) return out;
        for (const el of root.querySelectorAll("input, textarea, [contenteditable='true']")) {
          out.push(el);
        }
        for (const el of root.querySelectorAll("*")) {
          if (el.shadowRoot) collectInputs(el.shadowRoot, out);
        }
        return out;
      }

      const isVisible = (el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width < 30 || rect.height < 12) return false;
        const style = window.getComputedStyle(el);
        return style.visibility !== "hidden" && style.display !== "none";
      };

      // 1. Prefer any visible text/search input inside the open Angular Material overlay
      const overlay = document.querySelector(".cdk-overlay-container");
      let target = null;
      if (overlay) {
        const overlayInputs = collectInputs(overlay).filter((el) => {
          if (!isVisible(el)) return false;
          const type = (el.getAttribute("type") || "text").toLowerCase();
          return type !== "checkbox" && type !== "radio" && type !== "hidden";
        });
        target = overlayInputs[0] || null;
      }

      // 2. Fallback: explicitly labeled filter input anywhere in the document
      if (!target) {
        target = collectInputs(document).find((el) => {
          if (!isVisible(el)) return false;
          const type = (el.getAttribute("type") || "text").toLowerCase();
          if (type === "checkbox" || type === "radio" || type === "hidden") return false;
          const ph = (el.getAttribute("placeholder") || "").toLowerCase();
          const aria = (el.getAttribute("aria-label") || "").toLowerCase();
          return ph.includes("filter") || aria.includes("filter");
        }) || null;
      }

      if (!target) return false;

      target.focus();
      target.click();

      if (target.isContentEditable) {
        target.textContent = textToType;
      } else {
        const proto = target.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
        if (setter) setter.call(target, textToType);
        else target.value = textToType;
      }

      target.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, data: textToType, inputType: "insertText" }));
      target.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      target.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, composed: true, key: "I" }));
      return true;
    },
    args: [value]
  });
  return Boolean(res?.[0]?.result);
}

async function openApiRestrictionsDropdown(tabId) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      // Find the actual "No APIs selected" / "Select API restrictions" dropdown trigger,
      // explicitly skipping small '?' help tooltip icon buttons.
      const candidates = Array.from(document.querySelectorAll(
        "cfc-select, mat-select, [role='combobox'], [role='listbox'], [role='button'], button, .mat-mdc-select-trigger, .cfc-select-trigger"
      ));
      const match = candidates.find((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width < 120 || rect.height < 18) return false; // skip small '?' help icons!
        const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
        const aria = (el.getAttribute("aria-label") || "").toLowerCase();
        if (aria.includes("help") || aria.includes("tooltip")) return false;
        return text.includes("no apis selected") || aria.includes("select api restrictions");
      });
      if (!match) return false;
      match.scrollIntoView({ behavior: "smooth", block: "center" });
      match.click();
      return true;
    }
  });
  return Boolean(res?.[0]?.result);
}

async function checkTtsApiOptionInOverlay(tabId) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const overlay = document.querySelector(".cdk-overlay-container") || document;
      function findAndClickOption() {
        const items = Array.from(overlay.querySelectorAll(
          "mat-option, [role='option'], mat-checkbox, [role='checkbox'], label, li, div"
        ));
        const match = items.find((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width < 40 || rect.height < 14 || rect.height > 64) return false;
          const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
          return text === "cloud text-to-speech api";
        });
        if (!match) return false;
        match.scrollIntoView({ block: "center" });
        const checkbox = match.querySelector("input[type='checkbox'], .mdc-checkbox, mat-checkbox") || match;
        checkbox.click();
        return true;
      }

      if (findAndClickOption()) return true;

      // Fallback: scroll any scrollable list inside the overlay to find Cloud Text-to-Speech API even without filtering
      const listContainers = Array.from(overlay.querySelectorAll("*")).filter(
        (el) => el.scrollHeight > el.clientHeight + 40
      );
      for (const box of listContainers) {
        for (let pos = 0; pos <= box.scrollHeight; pos += 220) {
          box.scrollTop = pos;
          if (findAndClickOption()) return true;
        }
      }
      return false;
    }
  });
  return Boolean(res?.[0]?.result);
}

async function isTtsApiSelectedInDrawer(tabId) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const bodyText = (document.body?.innerText || "").toLowerCase();
      return !bodyText.includes("no apis selected") && bodyText.includes("cloud text-to-speech api");
    }
  });
  return Boolean(res?.[0]?.result);
}

async function getCurrentProjectFromTopBar(tabId) {
  const res = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const urlMatch = window.location.href.match(/[?&]project=([^&]+)/);
      const projectId = urlMatch ? decodeURIComponent(urlMatch[1]) : "";
      const switcher = document.querySelector(
        "button.cfc-switcher-button, [data-testid='project-switcher'], button[aria-label*='project' i], cfc-project-switcher button"
      );
      const projectName = (switcher?.innerText || switcher?.textContent || "").replace(/\s+/g, " ").trim();
      return { projectId, projectName };
    }
  });
  return res?.[0]?.result || { projectId: "", projectName: "" };
}

async function findExistingAudiblyProjectInPicker(tabId, runId) {
  // Open the Cloud Console project switcher modal
  const opened = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const switcher = document.querySelector(
        "button.cfc-switcher-button, [data-testid='project-switcher'], button[aria-label*='project' i], cfc-project-switcher button"
      );
      if (!switcher) return false;
      switcher.click();
      return true;
    }
  });
  if (!opened?.[0]?.result) return null;

  await sleep(1500);
  if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");

  // Look for any existing project whose name or ID matches /audibly/i
  const found = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const dialog = document.querySelector("mat-dialog-container, [role='dialog'], .cdk-overlay-container") || document;
      const rows = Array.from(dialog.querySelectorAll("a, button, tr, [role='row'], [role='option']"));
      for (const el of rows) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 16) continue;
        const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
        if (/audibly/i.test(text) && !/new project/i.test(text)) {
          const link = el.querySelector("a, button") || el;
          link.click();
          return text.slice(0, 80);
        }
      }
      // Close dialog if no match found
      const closeBtn = dialog.querySelector("button[aria-label*='close' i], button[aria-label*='cancel' i]");
      if (closeBtn) closeBtn.click();
      return "";
    }
  });
  return found?.[0]?.result || "";
}

async function ensureAudiblyProject(tabId, runId, aiSession) {
  logAssistedStep(`Checking active Google Cloud project (naming convention: "${AUDIBLY_PROJECT_NAME}")…`);

  // Wait briefly for the top bar project switcher to render
  let info = { projectId: "", projectName: "" };
  for (let i = 0; i < 8; i++) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    info = await getCurrentProjectFromTopBar(tabId);
    if (info.projectName || info.projectId) break;
    await sleep(600);
  }

  if (AUDIBLY_PROJECT_REGEX.test(info.projectName) || AUDIBLY_PROJECT_REGEX.test(info.projectId)) {
    logAssistedStep(`Using existing project: ${info.projectName || info.projectId}`);
    return info.projectId;
  }

  logAssistedStep(`Active project is "${info.projectName || "none"}" — checking if an Audibly project already exists…`);
  const picked = await findExistingAudiblyProjectInPicker(tabId, runId);
  if (picked) {
    logAssistedStep(`Switched to existing project: ${picked}`);
    await sleep(2500);
    await waitForCloudConsole(tabId, runId);
    const updated = await getCurrentProjectFromTopBar(tabId);
    return updated.projectId;
  }

  // No existing Audibly project found -> create one using the naming convention
  logAssistedStep(`No existing Audibly project found — creating "${AUDIBLY_PROJECT_NAME}"…`);
  await chrome.tabs.update(tabId, { url: "https://console.cloud.google.com/projectcreate" });
  await sleep(1500);
  await waitForCloudConsole(tabId, runId);
  await sleep(1800);

  const filled = await chrome.scripting.executeScript({
    target: { tabId },
    func: (projName) => {
      const inputs = Array.from(document.querySelectorAll("input[type='text'], input:not([type])"));
      const target = inputs.find((inp) => {
        const rect = inp.getBoundingClientRect();
        if (rect.width < 80 || rect.height < 16) return false;
        const label = (inp.getAttribute("aria-label") || inp.placeholder || inp.name || "").toLowerCase();
        return label.includes("project") || label.includes("name") || (inp.value || "").toLowerCase().includes("my project");
      });
      if (!target) return false;
      target.focus();
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      if (setter) setter.call(target, projName);
      else target.value = projName;
      target.dispatchEvent(new InputEvent("input", { bubbles: true, data: projName, inputType: "insertText" }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    },
    args: [AUDIBLY_PROJECT_NAME]
  });

  if (!filled?.[0]?.result) {
    throw new Error(`Could not auto-fill project name "${AUDIBLY_PROJECT_NAME}". Please create the project on the open tab and retry.`);
  }

  await sleep(700);
  const clickedCreate = await findAndClick(
    tabId,
    runId,
    aiSession,
    "Click the blue Create button to create the new Google Cloud project",
    (c) => c.text.toLowerCase() === "create",
    10000
  );
  if (!clickedCreate) {
    throw new Error(`Filled "${AUDIBLY_PROJECT_NAME}", but could not click Create. Click Create on the open tab and retry.`);
  }

  logAssistedStep(`Creating project "${AUDIBLY_PROJECT_NAME}" — waiting for Google Cloud to provision it…`);
  // Wait up to 35s for Google Cloud to redirect or update ?project=audibly-...
  const deadline = Date.now() + 35000;
  while (Date.now() < deadline) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    if (await checkUserStoppedInPage(tabId)) throw new Error("USER_STOPPED");
    const cur = await getCurrentProjectFromTopBar(tabId);
    if (AUDIBLY_PROJECT_REGEX.test(cur.projectId) || AUDIBLY_PROJECT_REGEX.test(cur.projectName)) {
      logAssistedStep(`Project "${cur.projectName || AUDIBLY_PROJECT_NAME}" is ready!`);
      return cur.projectId;
    }
    await sleep(1200);
  }

  const finalInfo = await getCurrentProjectFromTopBar(tabId);
  return finalInfo.projectId;
}

async function verifyFreeTierBilling(tabId, runId, projectId) {
  const billingUrl = projectId
    ? `https://console.cloud.google.com/billing/linkedaccount?project=${encodeURIComponent(projectId)}`
    : "https://console.cloud.google.com/billing/linkedaccount";

  logAssistedStep("Verifying billing status for free-tier access (Audibly will NOT enable paid billing)…");
  await chrome.tabs.update(tabId, { url: billingUrl });
  await sleep(1500);
  await waitForCloudConsole(tabId, runId);

  const checkBillingState = async () => {
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const text = (document.body?.innerText || "").toLowerCase();
        if (text.includes("no billing account") || text.includes("link a billing account") || text.includes("this project has no billing account")) {
          return "unlinked";
        }
        if (
          text.includes("billing overview") ||
          text.includes("billing account") && (text.includes("disable billing") || text.includes("change billing") || text.includes("manage billing") || text.includes("cost breakdown") || text.includes("free trial"))
        ) {
          return "linked";
        }
        return "loading";
      }
    });
    return res?.[0]?.result || "loading";
  };

  let state = "loading";
  for (let i = 0; i < 12; i++) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    if (await checkUserStoppedInPage(tabId)) throw new Error("USER_STOPPED");
    state = await checkBillingState();
    if (state === "linked" || state === "unlinked") break;
    await sleep(800);
  }

  if (state === "linked") {
    logAssistedStep("Billing account verified for free monthly tier (Audibly's Free-Tier Guard blocks paid overages).");
    return true;
  }

  if (state === "unlinked") {
    await pauseForUserInput(
      tabId,
      runId,
      "Google Cloud requires a billing account linked to unlock the free TTS tier (Audibly will NOT enter payment info or upgrade to paid). Please link your billing account on this screen.",
      async () => (await checkBillingState()) === "linked",
      180000
    );
    return true;
  }

  // If page layout didn't clearly show unlinked, continue gracefully and let Enable API verify
  logAssistedStep("Billing status check inconclusive — continuing to Cloud Text-to-Speech API…");
  return true;
}

async function waitForCreatedApiKey(tabId, runId, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
    if (await checkUserStoppedInPage(tabId)) throw new Error("USER_STOPPED");

    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        // Check input values and visible text in the drawer for a Google API key (AIza...)
        const keyRegex = /\bAIza[0-9A-Za-z_-]{30,45}\b/;
        for (const inp of document.querySelectorAll("input, textarea")) {
          const m = (inp.value || "").match(keyRegex);
          if (m) return m[0];
        }
        const m2 = (document.body?.innerText || "").match(keyRegex);
        return m2 ? m2[0] : "";
      }
    });
    const key = res?.[0]?.result || "";
    if (key) return key;
    await sleep(700);
  }
  return "";
}

async function revokeCloudConsolePermission() {
  try {
    await chrome.permissions.remove({ origins: ["https://console.cloud.google.com/*"] });
  } catch {
    // Ignore if already removed
  }
}

async function stopAssistedSetup(reason = "Stopped by user. You have full control of the tab.") {
  const prevTabId = assistedState.tabId;
  assistedState.running = false;
  assistedState.runId += 1;
  assistedState.status = "stopped";
  assistedState.message = reason;
  broadcastAssistedState();
  if (prevTabId) {
    await removePageBanner(prevTabId);
  }
}

async function startAssistedSetup({
  closeTabWhenDone = true,
  setupTabId = null,
  startStep = 1,
  mode = "from_here"
} = {}) {
  if (assistedState.running) {
    return { ok: false, error: "Assisted setup is already running." };
  }

  const runSingle = mode === "single";
  const shouldRunStep = (stepNum) => (runSingle ? startStep === stepNum : startStep <= stepNum);

  // Step 4 only (Validate & Test saved key) does not need Cloud Console permissions
  if (startStep === 4) {
    const runId = ++assistedState.runId;
    assistedState = { running: true, runId, tabId: null, status: "running", message: "", aiUsed: false, logs: [] };
    logAssistedStep("Step 4: Validating your saved API key with Google Cloud Text-to-Speech…", { updateBanner: false });
    const { apiKey } = await chrome.storage.local.get("apiKey");
    if (!apiKey) {
      assistedState.running = false;
      assistedState.status = "error";
      logAssistedStep("No API key saved yet. Paste your key in Step 4 or run Step 3 first.", { isError: true, updateBanner: false });
      return { ok: false, error: assistedState.message };
    }
    const validation = await validateApiKey(apiKey);
    if (!validation.ok) {
      assistedState.running = false;
      assistedState.status = "error";
      logAssistedStep(`Validation failed: ${validation.error}`, { isError: true, updateBanner: false });
      return { ok: false, error: assistedState.message };
    }
    assistedState.running = false;
    assistedState.status = "done";
    logAssistedStep(`Step 4 complete! Verified API key (${validation.voiceCount} voices available).`, { updateBanner: false });
    return { ok: true };
  }

  const hasPerm = await chrome.permissions.contains({
    origins: ["https://console.cloud.google.com/*"]
  });
  if (!hasPerm) {
    return { ok: false, error: "Permission for console.cloud.google.com was not granted." };
  }

  const runId = ++assistedState.runId;
  assistedState = {
    running: true,
    runId,
    tabId: null,
    status: "running",
    message: "",
    aiUsed: false,
    logs: []
  };

  const scopeLabel = runSingle ? `Step ${startStep} only` : `Step ${startStep} and all following steps`;
  logAssistedStep(`Starting Assisted Setup (${scopeLabel})…`, { updateBanner: false });

  let aiSession = null;

  try {
    const initialUrl =
      startStep === 3
        ? "https://console.cloud.google.com/apis/credentials"
        : "https://console.cloud.google.com/apis/library/texttospeech.googleapis.com";

    // Open the Cloud Console tab IMMEDIATELY so UI never feels stuck waiting on local AI warm-up
    const tab = await chrome.tabs.create({ url: initialUrl, active: true });
    assistedState.tabId = tab.id;

    // Warm up Chrome Built-in AI in parallel with a 3s timeout so it can never block the flow
    const aiSessionPromise = createLocalAiSession(3000);

    logAssistedStep("Waiting for Google Cloud Console to finish loading…");
    const loadedTab = await waitForCloudConsole(tab.id, runId);
    if (!loadedTab) return { ok: false };

    aiSession = await aiSessionPromise;
    if (aiSession) {
      assistedState.aiUsed = true;
      logAssistedStep("Chrome Built-in AI (Gemini Nano) ready as smart fallback.");
    } else {
      logAssistedStep("Running in direct DOM walkthrough mode.");
    }

    let projectId = "";

    // --- STEP 1: Project Check / Naming Convention + Free-Tier Billing Verification ---
    if (shouldRunStep(1)) {
      projectId = await ensureAudiblyProject(tab.id, runId, aiSession);
      await verifyFreeTierBilling(tab.id, runId, projectId);

      if (runSingle) {
        await removePageBanner(tab.id);
        await revokeCloudConsolePermission();
        if (setupTabId) {
          try { await chrome.tabs.update(setupTabId, { active: true }); } catch { /* ignore */ }
        }
        assistedState.running = false;
        assistedState.tabId = null;
        assistedState.status = "done";
        logAssistedStep(
          `Step 1 complete! Project "${projectId || AUDIBLY_PROJECT_NAME}" is ready and free-tier billing was checked. Temporary Cloud Console permission revoked.`,
          { updateBanner: false }
        );
        return { ok: true };
      }
    } else {
      const topBarInfo = await getCurrentProjectFromTopBar(tab.id);
      projectId = topBarInfo.projectId || "";
    }

    // --- STEP 2: Enable Cloud Text-to-Speech API ---
    if (shouldRunStep(2)) {
      const ttsApiUrl = projectId
        ? `https://console.cloud.google.com/apis/library/texttospeech.googleapis.com?project=${encodeURIComponent(projectId)}`
        : "https://console.cloud.google.com/apis/library/texttospeech.googleapis.com";
      logAssistedStep("Opening Cloud Text-to-Speech API page…");
      await chrome.tabs.update(tab.id, { url: ttsApiUrl });
      await sleep(1200);
      await waitForCloudConsole(tab.id, runId);

      logAssistedStep("Checking whether Cloud Text-to-Speech API is already enabled…");

      let apiStatus = "unknown";
      const statusDeadline = Date.now() + 20000;
      while (Date.now() < statusDeadline) {
        if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
        if (await checkUserStoppedInPage(tab.id)) throw new Error("USER_STOPPED");

        const pageCheck = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const bodyText = (document.body?.innerText || "").toLowerCase();
            if (bodyText.includes("api enabled") || bodyText.includes("disable api")) {
              return "enabled";
            }
            const btns = Array.from(document.querySelectorAll("button, a, [role='button']"));
            for (const b of btns) {
              const rect = b.getBoundingClientRect();
              if (rect.width < 30 || rect.height < 18) continue;
              const t = (b.innerText || b.textContent || "").trim().toLowerCase();
              if (t === "manage") return "enabled";
              if (t === "enable") return "needs_enable";
            }
            return "loading";
          }
        });

        const stateStr = pageCheck?.[0]?.result || "loading";
        if (stateStr === "enabled" || stateStr === "needs_enable") {
          apiStatus = stateStr;
          break;
        }
        await sleep(700);
      }

      if (apiStatus === "enabled") {
        logAssistedStep("Cloud Text-to-Speech API is already enabled!");
      } else if (apiStatus === "needs_enable") {
        logAssistedStep("API not enabled yet — clicking Enable…");

        const clickedEnable = await findAndClick(
          tab.id,
          runId,
          aiSession,
          "Click the blue Enable button to enable Cloud Text-to-Speech API",
          (c) => c.text.toLowerCase() === "enable" || c.aria.toLowerCase() === "enable",
          10000
        );

        if (!clickedEnable) {
          throw new Error("Found Enable state, but could not click the Enable button.");
        }

        logAssistedStep("Clicked Enable — waiting for Google Cloud to activate the API…");
        await sleep(5000);
      } else {
        throw new Error(
          "Timed out waiting for the Cloud Text-to-Speech API status to load (you may need to select a project or link billing first). Complete that prompt on the open tab, then retry or follow the manual steps."
        );
      }

      if (runSingle) {
        await removePageBanner(tab.id);
        await revokeCloudConsolePermission();
        if (setupTabId) {
          try { await chrome.tabs.update(setupTabId, { active: true }); } catch { /* ignore */ }
        }
        assistedState.running = false;
        assistedState.tabId = null;
        assistedState.status = "done";
        logAssistedStep("Step 2 complete! Cloud Text-to-Speech API is enabled. Temporary Cloud Console permission revoked.", { updateBanner: false });
        return { ok: true };
      }
    }

    // --- STEP 3: Create & Restrict API Key ---
    if (shouldRunStep(3)) {
      const currentTab = await getTabInfo(tab.id);
      const projectMatch = currentTab?.url?.match(/[?&]project=([^&]+)/);
      const effectiveProject = projectId || (projectMatch ? projectMatch[1] : "");
      const credUrl = effectiveProject
        ? `https://console.cloud.google.com/apis/credentials?project=${encodeURIComponent(effectiveProject)}`
        : "https://console.cloud.google.com/apis/credentials";

      if (!currentTab?.url?.includes("/apis/credentials")) {
        logAssistedStep(`Opening API Credentials page${effectiveProject ? ` (project: ${effectiveProject})` : ""}…`);
        await chrome.tabs.update(tab.id, { url: credUrl });
        await sleep(1200);
        await waitForCloudConsole(tab.id, runId);
      }
      await sleep(1800);

    // Step 3: Click + Create credentials -> API key
    logAssistedStep("Looking for '+ Create credentials' button…");

    const createCredBtn = await findAndClick(
      tab.id,
      runId,
      aiSession,
      "Click the '+ Create credentials' button",
      (c) => c.text.toLowerCase().includes("create credentials"),
      15000
    );
    if (!createCredBtn) throw new Error("Could not find '+ Create credentials' button.");
    await sleep(800);

    logAssistedStep("Selecting 'API key' from dropdown…");
    const apiKeyItem = await findAndClick(
      tab.id,
      runId,
      aiSession,
      "Click the 'API key' option in the Create credentials dropdown",
      (c) => c.text.toLowerCase().startsWith("api key"),
      10000
    );
    if (!apiKeyItem) throw new Error("Could not find 'API key' menu option.");
    await sleep(1200);

    // Step 4: In Create API key drawer -> Select API restrictions
    logAssistedStep("Opening 'Select API restrictions' dropdown…");

    let dropdownOpened = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
      if (await checkUserStoppedInPage(tab.id)) throw new Error("USER_STOPPED");
      dropdownOpened = await openApiRestrictionsDropdown(tab.id);
      if (dropdownOpened) break;
      await sleep(700);
    }

    if (!dropdownOpened) {
      const fallbackClick = await findAndClick(
        tab.id,
        runId,
        aiSession,
        "Click the wide 'No APIs selected' dropdown box under Select API restrictions (NOT the '?' help icon)",
        (c) => c.width >= 120 && c.text.toLowerCase().includes("no apis selected"),
        8000
      );
      dropdownOpened = Boolean(fallbackClick);
    }

    if (!dropdownOpened) {
      throw new Error("Could not open the 'Select API restrictions' dropdown. Please select 'Cloud Text-to-Speech API', click OK, then click Create.");
    }

    logAssistedStep("Dropdown opened — typing 'Cloud Text-to-Speech API' into Filter…");
    let typedFilter = false;
    for (let attempt = 0; attempt < 6; attempt++) {
      if (!assistedState.running || assistedState.runId !== runId) throw new Error("USER_STOPPED");
      if (await checkUserStoppedInPage(tab.id)) throw new Error("USER_STOPPED");
      await sleep(500);
      typedFilter = await typeIntoFilterInput(tab.id, "Cloud Text-to-Speech API");
      if (typedFilter) break;
    }
    if (!typedFilter) {
      logAssistedStep("Filter box not found — falling back to scrolling the API list directly…");
    } else {
      await sleep(800);
    }

    logAssistedStep("Checking 'Cloud Text-to-Speech API' option…");
    let checkedTts = await checkTtsApiOptionInOverlay(tab.id);
    if (!checkedTts) {
      checkedTts = Boolean(await findAndClick(
        tab.id,
        runId,
        aiSession,
        "Check the checkbox for 'Cloud Text-to-Speech API' inside the dropdown menu",
        (c) => c.text.toLowerCase() === "cloud text-to-speech api",
        6000
      ));
    }
    await sleep(600);

    logAssistedStep("Clicking OK to confirm API restriction…");
    await findAndClick(
      tab.id,
      runId,
      aiSession,
      "Click the blue 'OK' button inside the API restrictions dropdown",
      (c) => c.text.toLowerCase() === "ok",
      6000
    );
    await sleep(800);

    let verifiedSelection = await isTtsApiSelectedInDrawer(tab.id);
    if (!verifiedSelection) {
      logAssistedStep("API restriction not confirmed yet — launching goal-aware AI recovery loop…");
      verifiedSelection = await runAiRecoveryLoop(
        tab.id,
        runId,
        aiSession,
        "Restrict this API key to ONLY 'Cloud Text-to-Speech API' (open Select API restrictions, select Cloud Text-to-Speech API, click OK)",
        () => isTtsApiSelectedInDrawer(tab.id),
        5
      );
    }
    if (!verifiedSelection) {
      await pauseForUserInput(
        tab.id,
        runId,
        "Please select 'Cloud Text-to-Speech API' under Select API restrictions and click OK.",
        () => isTtsApiSelectedInDrawer(tab.id),
        180000
      );
    }

    // Step 5: Click Create button (with scroll + AI recovery fallback)
    logAssistedStep("Verified restriction — clicking Create to generate your API key…");

    let createBtn = await findAndClick(
      tab.id,
      runId,
      aiSession,
      "Click the blue 'Create' button at the bottom of the Create API key drawer",
      (c) => c.text.toLowerCase() === "create",
      8000
    );
    if (!createBtn) {
      logAssistedStep("Scrolling drawer to reveal Create button…");
      await scrollDrawersAndPage(tab.id, "down");
      await sleep(700);
      createBtn = await findAndClick(
        tab.id,
        runId,
        aiSession,
        "Click the blue 'Create' button at the bottom of the Create API key drawer",
        (c) => c.text.toLowerCase() === "create",
        6000
      );
    }
    if (!createBtn) {
      await runAiRecoveryLoop(
        tab.id,
        runId,
        aiSession,
        "Click the 'Create' button to generate the API key",
        async () => Boolean(await waitForCreatedApiKey(tab.id, runId, 1500)),
        4
      );
    }

    // Step 6: Extract & validate the new API key (with 'Show key' fallback if dialog closed)
    logAssistedStep("Waiting for Google Cloud to display the new API key…");

    let newKey = await waitForCreatedApiKey(tab.id, runId, 20000);
    if (!newKey) {
      logAssistedStep("API key dialog not detected — checking Credentials table for 'Show key'…");
      const clickedShow = await findAndClick(
        tab.id,
        runId,
        aiSession,
        "Click 'Show key' next to the newly created API key in the API Keys table",
        (c) => c.text.toLowerCase().includes("show key") || c.aria.toLowerCase().includes("show key"),
        6000
      );
      if (clickedShow) {
        newKey = await waitForCreatedApiKey(tab.id, runId, 10000);
      }
    }
    if (!newKey) {
      throw new Error("Key was created, but Audibly couldn't read it automatically. Copy it from the open tab and paste it in Step 4.");
    }

    logAssistedStep("Found new API key — validating with texttospeech.googleapis.com…");
    const validation = await validateApiKey(newKey);
    if (!validation.ok) {
      throw new Error(`Key was created but validation failed: ${validation.error}`);
    }

    await chrome.storage.local.set({ apiKey: newKey });
    await removePageBanner(tab.id);
    if (closeTabWhenDone) {
      try { await chrome.tabs.remove(tab.id); } catch { /* ignore */ }
    }
    await revokeCloudConsolePermission();

    if (setupTabId) {
      try { await chrome.tabs.update(setupTabId, { active: true }); } catch { /* ignore */ }
    }

    assistedState.running = false;
    assistedState.tabId = null;
    assistedState.status = "done";
    logAssistedStep(
      `Done! API key created, restricted to Cloud Text-to-Speech API, verified (${validation.voiceCount} voices), and saved. Temporary Cloud Console permission revoked.`,
      { updateBanner: false }
    );
    return { ok: true };
    }
    return { ok: true };
  } catch (err) {
    if (err.message === "USER_STOPPED") {
      await stopAssistedSetup("Stopped—you now have full manual control.");
      return { ok: false, stopped: true };
    }
    assistedState.running = false;
    assistedState.status = "error";
    logAssistedStep(err.message || "Assisted setup paused.", { isError: true });
    return { ok: false, error: assistedState.message };
  } finally {
    if (aiSession && typeof aiSession.destroy === "function") {
      try { aiSession.destroy(); } catch { /* ignore */ }
    }
  }
}
