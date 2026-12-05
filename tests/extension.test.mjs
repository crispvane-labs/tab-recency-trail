import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");

function loadBackgroundHelpers() {
  const source = fs.readFileSync(path.join(ROOT, "background.js"), "utf8");
  const noop = () => {};
  const chromeStub = {
    extension: { inIncognitoContext: false, isAllowedIncognitoAccess: (cb) => cb(false) },
    storage: {
      local: { get: async (d) => d, set: async () => {} },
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
      onRemoved: { addListener: noop },
      onFocusChanged: { addListener: noop },
      getAll: async () => []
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
    `${source}\nthis.__test = { isScriptableUrl, isBlockedTargetForPage, parseIpv4Octets };`,
    context
  );
  return context.__test;
}

test("manifest.json meets MV3, split-incognito, and CWS summary constraints", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.incognito, "split");
  assert.equal("author" in manifest, false);
  assert.ok(manifest.description.length > 0 && manifest.description.length <= 132);
  assert.deepEqual(manifest.permissions, ["tabs", "scripting", "storage"]);
  assert.ok(manifest.commands["toggle-previous-tab"]);
});

test("popup.html and popup.css satisfy WCAG 2.2 AA target-size and focus semantics", () => {
  const html = fs.readFileSync(path.join(ROOT, "popup.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "popup.css"), "utf8");

  assert.match(html, /<html lang="en">/);
  assert.match(html, /<main>/);
  assert.match(html, /<label for="toggle-normal">/);
  assert.match(html, /<label for="toggle-incognito">/);
  assert.match(html, /id="toggle-normal"[^>]*role="switch"/);
  assert.match(html, /id="toggle-incognito"[^>]*role="switch"/);

  assert.match(css, /input\[type="checkbox"\]\[role="switch"\][\s\S]*?height:\s*24px;/);
  assert.match(css, /:focus-visible/);
});

test("background.js URL and SSRF guards block private/loopback/metadata/downgrade targets", () => {
  const { isScriptableUrl, isBlockedTargetForPage } = loadBackgroundHelpers();

  assert.equal(isScriptableUrl("https://example.com/"), true);
  assert.equal(isScriptableUrl("http://example.com/"), true);
  assert.equal(isScriptableUrl("chrome://extensions/"), false);
  assert.equal(isScriptableUrl("file:///etc/passwd"), false);

  const httpsPage = new URL("https://example.com/app");
  assert.equal(isBlockedTargetForPage(new URL("https://example.com/favicon.ico"), httpsPage), false);
  assert.equal(isBlockedTargetForPage(new URL("http://example.com/favicon.ico"), httpsPage), true);
  assert.equal(isBlockedTargetForPage(new URL("https://127.0.0.1/icon.png"), httpsPage), true);
  assert.equal(isBlockedTargetForPage(new URL("https://localhost/icon.png"), httpsPage), true);
  assert.equal(isBlockedTargetForPage(new URL("https://169.254.169.254/latest"), httpsPage), true);
  assert.equal(isBlockedTargetForPage(new URL("https://metadata.google.internal/"), httpsPage), true);
});
