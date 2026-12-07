import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..", "firefox");

function loadBackgroundHelpers(storageInit = { enabledNormal: true, enabledIncognito: false }, windowsMap = {}) {
  const source = fs.readFileSync(path.join(ROOT, "background.js"), "utf8");
  const noop = () => {};
  const chromeStub = {
    extension: { inIncognitoContext: false, isAllowedIncognitoAccess: (cb) => cb(true) },
    storage: {
      local: {
        get: async (defaults) => ({ ...defaults, ...storageInit }),
        set: async () => {}
      },
      session: { get: async (d) => d, set: async () => {}, remove: async () => {} },
      onChanged: { addListener: noop }
    },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    tabs: {
      onActivated: { addListener: noop },
      onRemoved: { addListener: noop },
      onReplaced: { addListener: noop },
      onUpdated: { addListener: noop },
      onDetached: { addListener: noop },
      onAttached: { addListener: noop },
      query: async () => [],
      get: async () => null
    },
    windows: {
      onCreated: { addListener: noop },
      onRemoved: { addListener: noop },
      get: async (id) => windowsMap[id] || { id, incognito: false },
      getAll: async () => Object.values(windowsMap)
    },
    commands: { onCommand: { addListener: noop } },
    runtime: {
      onStartup: { addListener: noop },
      onInstalled: { addListener: noop }
    },
    scripting: { executeScript: async () => [] }
  };

  const context = {
    chrome: chromeStub,
    URL,
    Set,
    Promise,
    console,
    setTimeout,
    clearTimeout
  };
  vm.createContext(context);
  vm.runInContext(
    `${source}\nthis.__test = { isScriptableUrl, isBlockedTargetForPage, isWindowEnabled, isTabIncognitoEnabled };`,
    context
  );
  return context.__test;
}

test("manifest.json meets Firefox MV3 and 2026 AMO data_collection_permissions rules", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.incognito, "spanning");
  assert.equal("author" in manifest, false);
  assert.equal("minimum_chrome_version" in manifest, false);
  assert.deepEqual(manifest.background.scripts, ["background.js"]);
  assert.ok(manifest.description.length > 0 && manifest.description.length <= 132);
  assert.deepEqual(manifest.permissions, ["tabs", "scripting", "storage"]);
  assert.deepEqual(manifest.host_permissions, ["http://*/*", "https://*/*"]);

  const gecko = manifest.browser_specific_settings?.gecko;
  assert.ok(gecko && /^\{[0-9a-f-]{36}\}$/i.test(gecko.id));
  assert.equal(gecko.strict_min_version, "140.0");
  assert.deepEqual(gecko.data_collection_permissions, { required: ["none"] });
});

test("popup.html and popup.css satisfy Firefox UX and WCAG 2.2 AA semantics", () => {
  const html = fs.readFileSync(path.join(ROOT, "popup.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "popup.css"), "utf8");

  assert.match(html, /<html lang="en">/);
  assert.match(html, /<main>/);
  assert.match(html, /id="grant-host-btn"/);
  assert.match(html, /about:addons/);
  assert.doesNotMatch(html, /chrome:\/\//);
  assert.match(css, /input\[type="checkbox"\]\[role="switch"\][\s\S]*?height:\s*24px;/);
  assert.match(css, /:focus-visible/);
});

test("background.js enforces per-window spanning Normal vs Private toggles and SSRF guards", async () => {
  const { isScriptableUrl, isBlockedTargetForPage, isWindowEnabled, isTabIncognitoEnabled } =
    loadBackgroundHelpers(
      { enabledNormal: true, enabledIncognito: false },
      { 10: { id: 10, incognito: false }, 20: { id: 20, incognito: true } }
    );

  assert.equal(await isWindowEnabled(10), true);
  assert.equal(await isWindowEnabled(20), false);
  assert.equal(await isTabIncognitoEnabled({ windowId: 10, incognito: false }), true);
  assert.equal(await isTabIncognitoEnabled({ windowId: 20, incognito: true }), false);

  assert.equal(isScriptableUrl("https://example.org/"), true);
  assert.equal(isScriptableUrl("about:addons"), false);
  assert.equal(isScriptableUrl("moz-extension://abc/popup.html"), false);

  const httpsPage = new URL("https://example.org/page");
  assert.equal(isBlockedTargetForPage(new URL("https://example.org/favicon.ico"), httpsPage), false);
  assert.equal(isBlockedTargetForPage(new URL("http://example.org/favicon.ico"), httpsPage), true);
  assert.equal(isBlockedTargetForPage(new URL("https://127.0.0.1/icon.png"), httpsPage), true);
  assert.equal(isBlockedTargetForPage(new URL("https://169.254.169.254/latest"), httpsPage), true);
});
