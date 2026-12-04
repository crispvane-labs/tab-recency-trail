const STORAGE_KEY = "mruByWindow";
const BADGED_KEY = "badgedByWindow";
const SETTINGS_NORMAL_KEY = "enabledNormal";
const SETTINGS_INCOGNITO_KEY = "enabledIncognito";
const MAX_HISTORY = 5;

const MAX_FAVICON_BYTES = 262144; // 256 KB
const MAX_DATA_URL_LENGTH = 350000;
const FETCH_TIMEOUT_MS = 3000;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/svg+xml"
]);

const SAFE_DATA_IMAGE_RE =
  /^data:(image\/(?:png|jpeg|gif|webp|x-icon|vnd\.microsoft\.icon|svg\+xml));base64,[A-Za-z0-9+/=\s]+$/i;

// Single recency indicator for the previously accessed tab (index 1): cyan
const PREVIOUS_TAB_STYLE = { dot: "#0ea5e9", ring: "#0ea5e9" };

// Serialize async storage updates and prevent unhandled promise rejections
let eventQueue = Promise.resolve();
function enqueue(task) {
  const run = () => Promise.resolve().then(task).catch(() => {});
  eventQueue = eventQueue.then(run, run);
  return eventQueue;
}

function isIncognitoContext() {
  return Boolean(chrome.extension && chrome.extension.inIncognitoContext);
}

function getContextSettingKey() {
  return isIncognitoContext() ? SETTINGS_INCOGNITO_KEY : SETTINGS_NORMAL_KEY;
}

async function isCurrentContextEnabled() {
  const key = getContextSettingKey();
  const result = await chrome.storage.local.get({ [key]: true });
  return result[key] !== false;
}

async function setActionBadge(enabled) {
  if (!chrome.action || typeof chrome.action.setBadgeText !== "function") return;
  try {
    await chrome.action.setBadgeText({ text: enabled ? "" : "OFF" });
    if (!enabled && typeof chrome.action.setBadgeBackgroundColor === "function") {
      await chrome.action.setBadgeBackgroundColor({ color: "#64748b" });
    }
  } catch {
    // Ignore badge update errors
  }
}

function isScriptableUrl(url) {
  if (!url || typeof url !== "string") return false;
  return url.startsWith("http://") || url.startsWith("https://");
}

function parseIpv4Octets(hostname) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return null;
  const octets = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4])];
  if (octets.some((n) => n < 0 || n > 255)) return null;
  return octets;
}

function extractMappedIpv4(hostname) {
  if (!hostname.startsWith("::ffff:")) return null;
  const rest = hostname.slice(7);
  const dotted = parseIpv4Octets(rest);
  if (dotted) return dotted;
  const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(rest);
  if (!hexMatch) return null;
  const hi = parseInt(hexMatch[1], 16);
  const lo = parseInt(hexMatch[2], 16);
  return [(hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff];
}

function isBlockedTargetForPage(targetUrl, parsedPageUrl) {
  if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
    return true;
  }

  // Block HTTPS -> HTTP mixed-content downgrade
  if (parsedPageUrl && parsedPageUrl.protocol === "https:" && targetUrl.protocol === "http:") {
    return true;
  }

  const host = targetUrl.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!host) return true;

  const octets = parseIpv4Octets(host) || extractMappedIpv4(host);
  const firstHextetMatch = /^([0-9a-f]{1,4}):/.exec(host);
  const firstHextet = firstHextetMatch ? parseInt(firstHextetMatch[1], 16) : null;

  // Unconditionally block unspecified, link-local, multicast/reserved, cloud metadata, and IPv6 link-local/multicast addresses
  if (
    host === "metadata.google.internal" ||
    host === "::" ||
    host === "0:0:0:0:0:0:0:0" ||
    (octets && (octets[0] === 0 || octets[0] >= 224 || (octets[0] === 169 && octets[1] === 254))) ||
    (firstHextet !== null && ((firstHextet & 0xffc0) === 0xfe80 || (firstHextet & 0xff00) === 0xff00))
  ) {
    return true;
  }

  const isLoopback =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "::1" ||
    host === "0:0:0:0:0:0:0:1" ||
    (octets && octets[0] === 127);

  const isPrivateNetwork =
    host.endsWith(".local") ||
    (octets &&
      (octets[0] === 10 ||
        (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
        (octets[0] === 192 && octets[1] === 168) ||
        (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127))) ||
    (firstHextet !== null && (firstHextet & 0xfe00) === 0xfc00);

  if (isLoopback || isPrivateNetwork) {
    return !(parsedPageUrl && targetUrl.origin === parsedPageUrl.origin);
  }

  return false;
}

async function cancelResponseBody(response) {
  if (response && response.body && typeof response.body.cancel === "function") {
    await response.body.cancel().catch(() => {});
  }
}

async function getSessionState() {
  const result = await chrome.storage.session.get([STORAGE_KEY, BADGED_KEY]);
  return {
    mruMap: result[STORAGE_KEY] || {},
    badgedMap: result[BADGED_KEY] || {}
  };
}

async function saveSessionState(mruMap, badgedMap) {
  await chrome.storage.session.set({
    [STORAGE_KEY]: mruMap,
    [BADGED_KEY]: badgedMap
  });
}

function uint8ArrayToBase64(bytes) {
  const CHUNK_SIZE = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(""));
}

async function readResponseBytesLimited(response, maxBytes) {
  const rawLength = response.headers.get("content-length");
  if (rawLength !== null) {
    const contentLength = Number(rawLength);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      await cancelResponseBody(response);
      return null;
    }
  }

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const chunks = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    } catch {
      await reader.cancel().catch(() => {});
      return null;
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return combined;
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > maxBytes) return null;
  return new Uint8Array(buffer);
}

async function fetchFaviconAsDataUrl(favIconUrl, pageUrl = null) {
  if (!favIconUrl || typeof favIconUrl !== "string") return null;

  if (favIconUrl.startsWith("data:")) {
    if (favIconUrl.length <= MAX_DATA_URL_LENGTH && SAFE_DATA_IMAGE_RE.test(favIconUrl)) {
      return favIconUrl;
    }
    return null;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(favIconUrl);
  } catch {
    return null;
  }

  let parsedPageUrl = null;
  if (pageUrl && typeof pageUrl === "string") {
    try {
      parsedPageUrl = new URL(pageUrl);
    } catch {
      parsedPageUrl = null;
    }
  }

  if (isBlockedTargetForPage(parsedUrl, parsedPageUrl)) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(parsedUrl.href, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "force-cache",
      redirect: "follow",
      signal: controller.signal
    });

    if (!response.ok) {
      await cancelResponseBody(response);
      return null;
    }

    if (response.url) {
      let finalUrl;
      try {
        finalUrl = new URL(response.url);
      } catch {
        await cancelResponseBody(response);
        return null;
      }
      if (isBlockedTargetForPage(finalUrl, parsedPageUrl)) {
        await cancelResponseBody(response);
        return null;
      }
    }

    const rawType = response.headers.get("content-type") || "";
    const contentType = rawType.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(contentType)) {
      await cancelResponseBody(response);
      return null;
    }

    const bytes = await readResponseBytesLimited(response, MAX_FAVICON_BYTES);
    if (!bytes || bytes.byteLength === 0) return null;

    return `data:${contentType};base64,${uint8ArrayToBase64(bytes)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function applyTabBadge(tabId, style) {
  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return false; // Tab may have closed
  }
  if (!isScriptableUrl(tab.url)) return false;

  const faviconDataUrl = style ? await fetchFaviconAsDataUrl(tab.favIconUrl, tab.url) : null;

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: updatePageFavicon,
      args: [style, faviconDataUrl]
    });
    return true;
  } catch {
    // Ignore restricted pages or tabs mid-navigation
    return false;
  }
}

// Injected into the target tab's page context
function updatePageFavicon(style, faviconDataUrl) {
  if (!document.head || !document.documentElement) return;

  const ICON_SELECTOR = 'link[rel~="icon"]';
  window.__cyanCueSeq = (window.__cyanCueSeq || 0) + 1;
  const seq = window.__cyanCueSeq;

  if (!style) {
    delete document.documentElement.dataset.cyanCueBadged;
    const links = document.querySelectorAll(ICON_SELECTOR);
    links.forEach((link) => {
      if (link.dataset.cyanCueCreated === "true") {
        if (location.origin && location.origin !== "null") {
          link.setAttribute("href", `${location.origin}/favicon.ico`);
          link.removeAttribute("type");
        } else {
          link.remove();
        }
      } else if (link.dataset.cyanCueOrig !== undefined) {
        if (link.dataset.cyanCueOrigMissing === "true") {
          link.removeAttribute("href");
        } else {
          link.setAttribute("href", link.dataset.cyanCueOrig);
        }
        delete link.dataset.cyanCueOrig;
        delete link.dataset.cyanCueOrigMissing;
        if (link.dataset.cyanCueOrigType !== undefined) {
          if (link.dataset.cyanCueOrigType) {
            link.type = link.dataset.cyanCueOrigType;
          } else {
            link.removeAttribute("type");
          }
          delete link.dataset.cyanCueOrigType;
        }
      }
    });
    return;
  }

  if (document.documentElement.dataset.cyanCueBadged === "true") return;

  const renderBadge = (img) => {
    if (window.__cyanCueSeq !== seq) return;

    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (img) {
      ctx.drawImage(img, 3, 3, size - 6, size - 6);
    } else {
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer colored ring around the favicon
    ctx.strokeStyle = style.ring;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(1.5, 1.5, size - 3, size - 3, 6);
    } else {
      ctx.rect(1.5, 1.5, size - 3, size - 3);
    }
    ctx.stroke();

    // High-contrast corner dot (bottom-right)
    const dotX = size - 7;
    const dotY = size - 7;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(dotX, dotY, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = style.dot;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.8, 0, Math.PI * 2);
    ctx.fill();

    let badgedDataUrl;
    try {
      badgedDataUrl = canvas.toDataURL("image/png");
    } catch {
      return;
    }

    if (window.__cyanCueSeq !== seq) return;
    document.documentElement.dataset.cyanCueBadged = "true";

    let links = Array.from(document.querySelectorAll(ICON_SELECTOR));

    if (links.length === 0) {
      const link = document.createElement("link");
      link.rel = "icon";
      link.dataset.cyanCueCreated = "true";
      document.head.appendChild(link);
      links = [link];
    }

    links.forEach((link) => {
      if (link.dataset.cyanCueOrig === undefined && link.dataset.cyanCueCreated !== "true") {
        const origHref = link.getAttribute("href");
        if (origHref === null) {
          link.dataset.cyanCueOrig = "";
          link.dataset.cyanCueOrigMissing = "true";
        } else {
          link.dataset.cyanCueOrig = origHref;
        }
        link.dataset.cyanCueOrigType = link.getAttribute("type") || "";
      }
      link.type = "image/png";
      link.setAttribute("href", badgedDataUrl);
    });
  };

  if (faviconDataUrl) {
    const img = new Image();
    img.onload = () => renderBadge(img);
    img.onerror = () => renderBadge(null);
    img.src = faviconDataUrl;
  } else {
    renderBadge(null);
  }
}

async function refreshWindowBadges(windowId, mruList, badgedMap, forceRebadgeTabId = null) {
  const nextBadgedTabId = mruList.length > 1 ? mruList[1] : null;
  const prevBadgedTabId = badgedMap[windowId] ?? null;

  const clearTargets = new Set();
  if (mruList.length > 0) {
    clearTargets.add(mruList[0]);
  }
  for (let i = 2; i < mruList.length; i++) {
    clearTargets.add(mruList[i]);
  }
  if (prevBadgedTabId !== null && prevBadgedTabId !== undefined && prevBadgedTabId !== nextBadgedTabId) {
    clearTargets.add(prevBadgedTabId);
  }

  await Promise.allSettled(
    Array.from(clearTargets).map((id) => applyTabBadge(id, null))
  );

  if (nextBadgedTabId === null) {
    delete badgedMap[windowId];
    return;
  }

  if (nextBadgedTabId !== prevBadgedTabId || nextBadgedTabId === forceRebadgeTabId) {
    const applied = await applyTabBadge(nextBadgedTabId, PREVIOUS_TAB_STYLE);
    if (applied) {
      badgedMap[windowId] = nextBadgedTabId;
    } else {
      delete badgedMap[windowId];
    }
  }
}

async function seedActiveTabsInternal() {
  const tabs = await chrome.tabs.query({ active: true });
  const { mruMap, badgedMap } = await getSessionState();

  let updated = false;
  for (const tab of tabs) {
    if (tab.id !== undefined && tab.windowId !== undefined) {
      if (!mruMap[tab.windowId] || mruMap[tab.windowId].length === 0) {
        mruMap[tab.windowId] = [tab.id];
        updated = true;
      }
    }
  }

  if (updated) {
    await saveSessionState(mruMap, badgedMap);
  }
}

async function deactivateCurrentContext() {
  const { mruMap, badgedMap } = await getSessionState();
  const clearTargets = new Set();

  for (const tabId of Object.values(badgedMap)) {
    if (tabId !== null && tabId !== undefined) {
      clearTargets.add(tabId);
    }
  }
  for (const list of Object.values(mruMap)) {
    if (Array.isArray(list) && list.length > 1) {
      clearTargets.add(list[1]);
    }
  }

  await Promise.allSettled(
    Array.from(clearTargets).map((id) => applyTabBadge(id, null))
  );

  await saveSessionState({}, {});
  await setActionBadge(false);
}

function initializeCurrentContext() {
  return enqueue(async () => {
    if (await isCurrentContextEnabled()) {
      await setActionBadge(true);
      await seedActiveTabsInternal();
    } else {
      await deactivateCurrentContext();
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  initializeCurrentContext();
});

chrome.runtime.onStartup.addListener(() => {
  initializeCurrentContext();
});

if (chrome.windows && chrome.windows.onCreated) {
  chrome.windows.onCreated.addListener(() => {
    initializeCurrentContext();
  });
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  const key = getContextSettingKey();
  if (!Object.prototype.hasOwnProperty.call(changes, key)) return;

  const nextEnabled = changes[key].newValue !== false;
  enqueue(async () => {
    if (nextEnabled) {
      await setActionBadge(true);
      await seedActiveTabsInternal();
    } else {
      await deactivateCurrentContext();
    }
  });
});

chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  enqueue(async () => {
    if (!(await isCurrentContextEnabled())) return;

    const { mruMap, badgedMap } = await getSessionState();
    const list = (mruMap[windowId] || []).filter((id) => id !== tabId);
    list.unshift(tabId);
    const trimmed = list.slice(0, MAX_HISTORY);

    mruMap[windowId] = trimmed;
    await refreshWindowBadges(windowId, trimmed, badgedMap);
    await saveSessionState(mruMap, badgedMap);
  });
});

chrome.tabs.onRemoved.addListener((tabId, { windowId }) => {
  enqueue(async () => {
    if (!(await isCurrentContextEnabled())) return;

    const { mruMap, badgedMap } = await getSessionState();
    if (!mruMap[windowId]) return;

    mruMap[windowId] = mruMap[windowId].filter((id) => id !== tabId);
    if (badgedMap[windowId] === tabId) {
      delete badgedMap[windowId];
    }

    await refreshWindowBadges(windowId, mruMap[windowId], badgedMap);
    await saveSessionState(mruMap, badgedMap);
  });
});

chrome.tabs.onDetached.addListener((tabId, { oldWindowId }) => {
  enqueue(async () => {
    if (!(await isCurrentContextEnabled())) return;

    const { mruMap, badgedMap } = await getSessionState();
    if (!mruMap[oldWindowId]) return;

    mruMap[oldWindowId] = mruMap[oldWindowId].filter((id) => id !== tabId);

    await refreshWindowBadges(oldWindowId, mruMap[oldWindowId], badgedMap);
    await saveSessionState(mruMap, badgedMap);
  });
});

async function rebadgePreviousTab(windowId, tabId, badgedMap) {
  const applied = await applyTabBadge(tabId, PREVIOUS_TAB_STYLE);
  if (applied) {
    badgedMap[windowId] = tabId;
  } else {
    delete badgedMap[windowId];
  }
}

chrome.tabs.onReplaced.addListener((addedTabId, removedTabId) => {
  enqueue(async () => {
    if (!(await isCurrentContextEnabled())) return;

    const { mruMap, badgedMap } = await getSessionState();
    let changed = false;

    for (const winId of Object.keys(mruMap)) {
      const idx = mruMap[winId].indexOf(removedTabId);
      if (idx !== -1) {
        mruMap[winId][idx] = addedTabId;
        changed = true;
        if (badgedMap[winId] === removedTabId) {
          badgedMap[winId] = addedTabId;
        }
        if (idx === 1) {
          await rebadgePreviousTab(winId, addedTabId, badgedMap);
        }
      }
    }

    if (changed) {
      await saveSessionState(mruMap, badgedMap);
    }
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab || tab.windowId === undefined) return;
  enqueue(async () => {
    if (!(await isCurrentContextEnabled())) return;

    const { mruMap, badgedMap } = await getSessionState();
    const list = mruMap[tab.windowId] || [];
    if (list.indexOf(tabId) === 1) {
      await rebadgePreviousTab(tab.windowId, tabId, badgedMap);
      await saveSessionState(mruMap, badgedMap);
    }
  });
});

chrome.windows.onRemoved.addListener((windowId) => {
  enqueue(async () => {
    const { mruMap, badgedMap } = await getSessionState();
    if (mruMap[windowId] === undefined && badgedMap[windowId] === undefined) return;
    delete mruMap[windowId];
    delete badgedMap[windowId];
    await saveSessionState(mruMap, badgedMap);
  });
});

chrome.commands.onCommand.addListener((command) => {
  if (command !== "toggle-previous-tab") return;
  enqueue(async () => {
    if (!(await isCurrentContextEnabled())) return;

    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab) return;

    const { mruMap, badgedMap } = await getSessionState();
    const list = mruMap[activeTab.windowId] || [];
    const deadIds = new Set();

    for (let i = 1; i < list.length; i++) {
      const candidateId = list[i];
      try {
        await chrome.tabs.update(candidateId, { active: true });
        break;
      } catch {
        deadIds.add(candidateId);
        if (badgedMap[activeTab.windowId] === candidateId) {
          delete badgedMap[activeTab.windowId];
        }
      }
    }

    if (deadIds.size > 0) {
      mruMap[activeTab.windowId] = list.filter((id) => !deadIds.has(id));
      await saveSessionState(mruMap, badgedMap);
    }
  });
});
