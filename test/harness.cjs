const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { chromium } = require("playwright");

const extension = resolve(process.env.LC_ZEN_EXTENSION_DIR ?? resolve(__dirname, ".."));
const manifest = require(resolve(extension, "manifest.json"));

async function popupURL(browser) {
  const page = await browser.newPage();
  try {
    await page.goto("chrome://extensions/");
    const item = page.locator("extensions-item").filter({ hasText: manifest.name });
    await item.waitFor();
    const id = await item.getAttribute("id");
    assert.match(id, /^[a-p]{32}$/);
    return `chrome-extension://${id}/${manifest.action.default_popup}`;
  } finally {
    await page.close();
  }
}

// Runs the packaged extension in a temporary profile of its own. The run can restart the browser, which
// restores its tabs like Chrome does.
async function withExtension(run, { args = [], ...options } = {}) {
  const profile = await mkdtemp(join(tmpdir(), "lc-zen-mode-"));
  let browser;
  const launch = async (...more) => {
    browser = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      ...options,
      args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension, ...args, ...more],
    });
    return browser;
  };
  const restart = async () => {
    await browser.close();
    return launch("--restore-last-session");
  };
  try {
    await launch();
    const session = await browser.newCDPSession(browser.pages()[0]);
    console.log((await session.send("Browser.getVersion")).product);
    await run(browser, await popupURL(browser), restart);
  } finally {
    await browser?.close();
    await rm(profile, { recursive: true, force: true });
  }
}

module.exports = { withExtension };
