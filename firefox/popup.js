const SETTINGS_NORMAL_KEY = "enabledNormal";
const SETTINGS_INCOGNITO_KEY = "enabledIncognito";
const HOST_ORIGINS = ["http://*/*", "https://*/*"];

const state = {
  enabledNormal: true,
  enabledIncognito: true,
  incognitoAllowed: false,
  hostAccessGranted: true
};

function renderState(elements) {
  const {
    toggleNormal,
    toggleIncognito,
    statusNormal,
    statusIncognito,
    incognitoNotice,
    hostPermNotice
  } = elements;

  if (hostPermNotice) {
    hostPermNotice.hidden = Boolean(state.hostAccessGranted);
  }

  toggleNormal.checked = Boolean(state.enabledNormal);
  statusNormal.textContent = state.enabledNormal ? "Active" : "Paused";
  statusNormal.classList.toggle("paused", !state.enabledNormal);

  if (!state.incognitoAllowed) {
    toggleIncognito.disabled = true;
    toggleIncognito.checked = false;
    statusIncognito.textContent = "Blocked by Firefox";
    statusIncognito.classList.add("blocked");
    statusIncognito.classList.remove("paused");
    incognitoNotice.hidden = false;
  } else {
    toggleIncognito.disabled = false;
    toggleIncognito.checked = Boolean(state.enabledIncognito);
    statusIncognito.textContent = state.enabledIncognito ? "Active" : "Paused";
    statusIncognito.classList.remove("blocked");
    statusIncognito.classList.toggle("paused", !state.enabledIncognito);
    incognitoNotice.hidden = true;
  }
}

function getAllowedIncognitoAccess() {
  return new Promise((resolve) => {
    if (!chrome.extension || typeof chrome.extension.isAllowedIncognitoAccess !== "function") {
      resolve(false);
      return;
    }
    try {
      chrome.extension.isAllowedIncognitoAccess((allowed) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve(false);
          return;
        }
        resolve(Boolean(allowed));
      });
    } catch {
      resolve(false);
    }
  });
}

async function checkHostAccess() {
  if (!chrome.permissions || typeof chrome.permissions.contains !== "function") {
    return true;
  }
  try {
    return Boolean(await chrome.permissions.contains({ origins: HOST_ORIGINS }));
  } catch {
    return true;
  }
}

async function isCurrentWindowPrivate() {
  if (chrome.windows && typeof chrome.windows.getCurrent === "function") {
    try {
      const win = await chrome.windows.getCurrent();
      if (win && typeof win.incognito === "boolean") {
        return win.incognito;
      }
    } catch {
      // Fallback below
    }
  }
  return Boolean(chrome.extension && chrome.extension.inIncognitoContext);
}

async function initPopup() {
  const elements = {
    contextPill: document.getElementById("context-pill"),
    toggleNormal: document.getElementById("toggle-normal"),
    toggleIncognito: document.getElementById("toggle-incognito"),
    statusNormal: document.getElementById("status-normal"),
    statusIncognito: document.getElementById("status-incognito"),
    incognitoNotice: document.getElementById("incognito-notice"),
    hostPermNotice: document.getElementById("host-perm-notice"),
    grantHostBtn: document.getElementById("grant-host-btn")
  };

  if (
    !elements.contextPill ||
    !elements.toggleNormal ||
    !elements.toggleIncognito ||
    !elements.statusNormal ||
    !elements.statusIncognito ||
    !elements.incognitoNotice
  ) {
    return;
  }

  const inPrivate = await isCurrentWindowPrivate();
  elements.contextPill.textContent = inPrivate ? "Private" : "Browser";
  elements.contextPill.classList.toggle("incognito", inPrivate);

  let stored = {
    [SETTINGS_NORMAL_KEY]: true,
    [SETTINGS_INCOGNITO_KEY]: true
  };
  try {
    stored = await chrome.storage.local.get(stored);
  } catch {
    // Keep safe defaults if storage read fails
  }

  const [incognitoAllowed, hostAccessGranted] = await Promise.all([
    getAllowedIncognitoAccess(),
    checkHostAccess()
  ]);

  state.enabledNormal = stored[SETTINGS_NORMAL_KEY] !== false;
  state.enabledIncognito = stored[SETTINGS_INCOGNITO_KEY] !== false;
  state.incognitoAllowed = incognitoAllowed;
  state.hostAccessGranted = hostAccessGranted;
  renderState(elements);

  if (elements.grantHostBtn) {
    elements.grantHostBtn.addEventListener("click", async () => {
      if (!chrome.permissions || typeof chrome.permissions.request !== "function") return;
      try {
        const granted = await chrome.permissions.request({ origins: HOST_ORIGINS });
        state.hostAccessGranted = Boolean(granted);
        renderState(elements);
      } catch {
        // Ignore permission prompt cancellation
      }
    });
  }

  elements.toggleNormal.addEventListener("change", async () => {
    const enabled = elements.toggleNormal.checked;
    state.enabledNormal = enabled;
    renderState(elements);
    try {
      await chrome.storage.local.set({ [SETTINGS_NORMAL_KEY]: enabled });
    } catch {
      // Ignore transient storage write errors
    }
  });

  elements.toggleIncognito.addEventListener("change", async () => {
    if (!state.incognitoAllowed) return;
    const enabled = elements.toggleIncognito.checked;
    state.enabledIncognito = enabled;
    renderState(elements);
    try {
      await chrome.storage.local.set({ [SETTINGS_INCOGNITO_KEY]: enabled });
    } catch {
      // Ignore transient storage write errors
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    let changed = false;
    if (Object.prototype.hasOwnProperty.call(changes, SETTINGS_NORMAL_KEY)) {
      state.enabledNormal = changes[SETTINGS_NORMAL_KEY].newValue !== false;
      changed = true;
    }
    if (Object.prototype.hasOwnProperty.call(changes, SETTINGS_INCOGNITO_KEY)) {
      state.enabledIncognito = changes[SETTINGS_INCOGNITO_KEY].newValue !== false;
      changed = true;
    }
    if (changed) {
      renderState(elements);
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initPopup);
} else {
  initPopup();
}
