// Offscreen HTML5 audio player for Audibly (Manifest V3)
let activeAudio = null;
let progressInterval = null;

function stopActiveAudio() {
  if (progressInterval) {
    clearInterval(progressInterval);
    progressInterval = null;
  }
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
    activeAudio.removeAttribute("src");
    activeAudio.load();
    activeAudio = null;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== "offscreen") return;

  if (msg.action === "play") {
    stopActiveAudio();
    try {
      const audio = new Audio(`data:audio/mpeg;base64,${msg.audioContent}`);
      activeAudio = audio;

      audio.onended = () => {
        stopActiveAudio();
        chrome.runtime.sendMessage({
          type: "OFFSCREEN_ENDED",
          sessionId: msg.sessionId
        }).catch(() => {});
      };

      audio.onerror = () => {
        stopActiveAudio();
        chrome.runtime.sendMessage({
          type: "OFFSCREEN_ERROR",
          sessionId: msg.sessionId,
          error: "Audio playback failed."
        }).catch(() => {});
      };

      audio.play()
        .then(() => {
          progressInterval = setInterval(() => {
            if (!activeAudio || activeAudio.paused) return;
            if (!Number.isFinite(activeAudio.duration) || activeAudio.duration <= 0) return;
            chrome.runtime.sendMessage({
              type: "OFFSCREEN_PROGRESS",
              sessionId: msg.sessionId,
              currentTime: activeAudio.currentTime,
              duration: activeAudio.duration
            }).catch(() => {});
          }, 150);
          sendResponse({ ok: true });
        })
        .catch((err) => {
          stopActiveAudio();
          sendResponse({ ok: false, error: err.message });
        });
    } catch (err) {
      stopActiveAudio();
      sendResponse({ ok: false, error: err.message });
    }
    return true;
  }

  if (msg.action === "pause") {
    if (activeAudio && !activeAudio.paused) {
      activeAudio.pause();
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.action === "resume") {
    if (activeAudio && activeAudio.paused) {
      activeAudio.play()
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.action === "stop") {
    stopActiveAudio();
    sendResponse({ ok: true });
    return false;
  }
});
