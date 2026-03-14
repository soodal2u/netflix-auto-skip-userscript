// ==UserScript==
// @name         Netflix Auto Skip Toggle
// @namespace    https://tampermonkey.net/
// @version      0.1.2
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
  const WATCH_PATH_PREFIX = "/watch";
  const TARGETS = [
    {
      type: "skip-intro",
      selector: 'button[data-uia="player-skip-intro"]',
    },
    {
      type: "next-episode",
      selector: 'button[data-uia="next-episode-seamless-button"]',
    },
  ];

  const recentClicks = new Map();
  let menuCommandIds = [];
  let scheduled = false;
  let observer = null;
  let pollTimer = null;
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

    recentClicks.set(signature, Date.now());
    clickable.click();
    console.info(`[Netflix Auto Skip] clicked ${actionType}`, clickable);
    return true;
  }

  function findActions() {
    return TARGETS.map((target) => {
      const element = document.querySelector(target.selector);
      if (!element || !isVisible(element)) {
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

    for (const action of findActions()) {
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
