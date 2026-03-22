// ==UserScript==
// @name         Netflix Auto Skip Toggle
// @namespace    https://tampermonkey.net/
// @version      0.1.4
// @description  Automatically clicks Netflix skip intro and next episode buttons with a Tampermonkey ON/OFF toggle.
// @author       Codex
// @homepageURL  https://github.com/soodal2u/netflix-auto-skip-userscript
// @supportURL   https://github.com/soodal2u/netflix-auto-skip-userscript/issues
// @downloadURL  https://raw.githubusercontent.com/soodal2u/netflix-auto-skip-userscript/main/netflix-auto-skip.user.js
// @updateURL    https://raw.githubusercontent.com/soodal2u/netflix-auto-skip-userscript/main/netflix-auto-skip.meta.js
// @match        https://www.netflix.com/*
// @match        https://netflix.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_notification
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "netflix-auto-skip-enabled";
  const CLICK_COOLDOWN_MS = 3000;
  const POLL_INTERVAL_MS = 400;
  const NEXT_EPISODE_WAKE_WINDOW_SECONDS = 45;
  const CONTROL_WAKE_COOLDOWN_MS = 1500;
  const WATCH_PATH_PREFIX = "/watch";
  const TARGETS = [
    {
      type: "skip-intro",
      selector: 'button[data-uia="player-skip-intro"]',
    },
    {
      type: "next-episode",
      selector:
        '[data-uia="next-episode-seamless-button-draining"], [data-uia="next-episode-seamless-button"]',
    },
  ];

  const recentClicks = new Map();
  let menuCommandIds = [];
  let scheduled = false;
  let observer = null;
  let pollTimer = null;
  let lastControlWakeAt = 0;
  let enabled = Boolean(GM_getValue(STORAGE_KEY, true));

  function getEnabled() {
    return enabled;
  }

  function setEnabled(enabled) {
    GM_setValue(STORAGE_KEY, enabled);
  }

  function updateEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    setEnabled(enabled);
    registerMenuCommands();
    notify(`자동 스킵이 ${enabled ? "ON" : "OFF"} 상태입니다.`);

    if (enabled) {
      startWatchers();
      scheduleScan();
      return;
    }

    stopWatchers();
  }

  function notify(message) {
    if (typeof GM_notification === "function") {
      GM_notification({
        text: message,
        title: "Netflix Auto Skip",
        timeout: 2500,
      });
      return;
    }

    console.info(`[Netflix Auto Skip] ${message}`);
  }

  function registerMenuCommands() {
    if (typeof GM_unregisterMenuCommand === "function") {
      for (const id of menuCommandIds) {
        GM_unregisterMenuCommand(id);
      }
    }

    menuCommandIds = [];

    const enabled = getEnabled();
    menuCommandIds.push(
      GM_registerMenuCommand(
        enabled ? "Netflix 자동 스킵 끄기" : "Netflix 자동 스킵 켜기",
        () => {
          updateEnabled(!getEnabled());
        }
      )
    );

    menuCommandIds.push(
      GM_registerMenuCommand(`현재 상태 확인: ${enabled ? "ON" : "OFF"}`, () => {
        notify(`현재 상태는 ${enabled ? "ON" : "OFF"} 입니다.`);
      })
    );
  }

  function isWatchPage() {
    return window.location.pathname.startsWith(WATCH_PATH_PREFIX);
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }

    const style = window.getComputedStyle(element);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      Number(style.opacity || "1") === 0
    ) {
      return false;
    }

    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function reactFiber(element) {
    if (!element || typeof element !== "object") {
      return null;
    }

    for (const [key, value] of Object.entries(element)) {
      if (key.startsWith("__reactFiber$")) {
        return value;
      }
    }

    return null;
  }

  function getActiveVideo() {
    const video = document.querySelector("video");
    return video instanceof HTMLVideoElement ? video : null;
  }

  function isNearVideoEnd() {
    const video = getActiveVideo();
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
      return false;
    }

    return video.duration - video.currentTime <= NEXT_EPISODE_WAKE_WINDOW_SECONDS;
  }

  function wakePlayerControls() {
    if (Date.now() - lastControlWakeAt < CONTROL_WAKE_COOLDOWN_MS) {
      return;
    }

    const target =
      document.querySelector(".watch-video") ||
      document.querySelector(".watch-video--player-view") ||
      getActiveVideo() ||
      document.body;

    if (!(target instanceof HTMLElement)) {
      return;
    }

    lastControlWakeAt = Date.now();

    const rect = target.getBoundingClientRect();
    const clientX = Math.max(rect.left + 24, rect.right - 32);
    const clientY = Math.max(rect.top + 24, rect.bottom - 32);
    const pointerEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX,
      clientY,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      view: window,
    };
    const mouseEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX,
      clientY,
      view: window,
    };

    if (typeof PointerEvent === "function") {
      target.dispatchEvent(new PointerEvent("pointermove", pointerEventInit));
      target.dispatchEvent(new PointerEvent("pointerover", pointerEventInit));
    }

    target.dispatchEvent(new MouseEvent("mousemove", mouseEventInit));
    target.dispatchEvent(new MouseEvent("mouseover", mouseEventInit));
  }

  function getSignature(element, actionType) {
    const key = [
      actionType,
      element.getAttribute("data-uia") || "",
      element.textContent?.trim() || "",
    ].join("|");

    return key || `${actionType}|anonymous`;
  }

  function canClick(signature) {
    const lastClickedAt = recentClicks.get(signature) || 0;
    return Date.now() - lastClickedAt > CLICK_COOLDOWN_MS;
  }

  function clickElement(element, actionType) {
    const clickable = element.closest("button, [role='button'], a") || element;
    const signature = getSignature(clickable, actionType);
    if (!canClick(signature)) {
      return false;
    }

    try {
      if (actionType === "next-episode") {
        const onClick = reactFiber(clickable)?.memoizedProps?.onClick;
        if (typeof onClick === "function") {
          onClick();
        } else {
          clickable.click();
        }
      } else {
        clickable.click();
      }

      recentClicks.set(signature, Date.now());
      console.info(`[Netflix Auto Skip] clicked ${actionType}`, clickable);
      return true;
    } catch (error) {
      console.warn(`[Netflix Auto Skip] failed to click ${actionType}`, error);
      return false;
    }
  }

  function findActions() {
    return TARGETS.map((target) => {
      const element = document.querySelector(target.selector);
      const shouldRequireVisible = target.type !== "next-episode";
      if (!element || (shouldRequireVisible && !isVisible(element))) {
        return null;
      }

      return {
        element,
        type: target.type,
      };
    }).filter(Boolean);
  }

  function scanAndAct() {
    scheduled = false;

    if (!getEnabled() || !isWatchPage()) {
      return;
    }

    const actions = findActions();
    const hasNextEpisodeAction = actions.some((action) => action.type === "next-episode");

    if (!hasNextEpisodeAction && isNearVideoEnd()) {
      wakePlayerControls();
      window.setTimeout(scheduleScan, 120);
    }

    for (const action of actions) {
      clickElement(action.element, action.type);
    }
  }

  function scheduleScan() {
    if (scheduled) {
      return;
    }

    scheduled = true;
    window.requestAnimationFrame(scanAndAct);
  }

  function stopWatchers() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }

    if (pollTimer) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startWatchers() {
    if (observer || pollTimer) {
      return;
    }

    observer = new MutationObserver(() => {
      scheduleScan();
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    pollTimer = window.setInterval(() => {
      scheduleScan();
    }, POLL_INTERVAL_MS);
  }

  registerMenuCommands();

  if (typeof GM_addValueChangeListener === "function") {
    GM_addValueChangeListener(STORAGE_KEY, (_name, _oldValue, newValue, remote) => {
      if (!remote) {
        return;
      }

      enabled = Boolean(newValue);
      registerMenuCommands();
      if (enabled) {
        startWatchers();
        scheduleScan();
      } else {
        stopWatchers();
      }
    });
  }

  if (getEnabled()) {
    startWatchers();
    scheduleScan();
  }
})();
