const SETTINGS_NORMAL_KEY = "enabledNormal";
const SETTINGS_INCOGNITO_KEY = "enabledIncognito";

const state = {
  enabledNormal: true,
  enabledIncognito: true,
  incognitoAllowed: false
};

function renderState(elements) {
  const {
    toggleNormal,
    toggleIncognito,
    statusNormal,
    statusIncognito,
    incognitoNotice
  } = elements;

  toggleNormal.checked = Boolean(state.enabledNormal);
  statusNormal.textContent = state.enabledNormal ? "Active" : "Paused";
  statusNormal.classList.toggle("paused", !state.enabledNormal);

  if (!state.incognitoAllowed) {
    toggleIncognito.disabled = true;
    toggleIncognito.checked = false;
    statusIncognito.textContent = "Blocked by Chrome";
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

async function initPopup() {
  const elements = {
    contextPill: document.getElementById("context-pill"),
    toggleNormal: document.getElementById("toggle-normal"),
    toggleIncognito: document.getElementById("toggle-incognito"),
    statusNormal: document.getElementById("status-normal"),
    statusIncognito: document.getElementById("status-incognito"),
    incognitoNotice: document.getElementById("incognito-notice"),
    openSettingsBtn: document.getElementById("open-settings-btn")
  };

  if (Object.values(elements).some((el) => !el)) {
    return;
  }

  const inIncognito = Boolean(chrome.extension && chrome.extension.inIncognitoContext);
  elements.contextPill.textContent = inIncognito ? "Incognito" : "Browser";
  elements.contextPill.classList.toggle("incognito", inIncognito);

  let stored = {
    [SETTINGS_NORMAL_KEY]: true,
    [SETTINGS_INCOGNITO_KEY]: true
  };
  try {
    stored = await chrome.storage.local.get(stored);
  } catch {
    // Keep safe defaults if storage read fails
  }

  const incognitoAllowed = await getAllowedIncognitoAccess();

  state.enabledNormal = stored[SETTINGS_NORMAL_KEY] !== false;
  state.enabledIncognito = stored[SETTINGS_INCOGNITO_KEY] !== false;
  state.incognitoAllowed = incognitoAllowed;
  renderState(elements);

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

  elements.openSettingsBtn.addEventListener("click", () => {
    if (!chrome.runtime || !chrome.runtime.id || !chrome.tabs || typeof chrome.tabs.create !== "function") {
      return;
    }
    try {
      const result = chrome.tabs.create({
        url: `chrome://extensions/?id=${chrome.runtime.id}`
      });
      if (result && typeof result.catch === "function") {
        result.catch(() => {});
      }
    } catch {
      // Ignore navigation failures on restricted contexts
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
