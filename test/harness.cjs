const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const extension = resolve(process.env.LC_ZEN_EXTENSION_DIR ?? resolve(__dirname, ".."));
const manifest = require(resolve(extension, "manifest.json"));
const loadExtension = ["--disable-extensions-except=" + extension, "--load-extension=" + extension];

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
      args: [...loadExtension, ...args, ...more],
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

// Playwright makes every tab it starts believe that it is on screen. Here only the front tab of a window
// is, like in Chrome itself, so this starts Chrome directly and attaches without Playwright's defaults.
async function withBackgroundTabs(run) {
  const profile = await mkdtemp(join(tmpdir(), "lc-zen-mode-"));
  const chrome = spawn(chromium.executablePath(), ["--headless=new", "--user-data-dir=" + profile, "--remote-debugging-port=0",
    // Playwright leaves the sandbox out too. CI runners do not allow it.
    "--no-sandbox", "--no-first-run", "--use-mock-keychain", "--password-store=basic", ...loadExtension, "about:blank"], { stdio: "ignore" });
  const exited = once(chrome, "exit");
  let browser;
  try {
    let port;
    for (const deadline = Date.now() + 20000; !port; await delay(50)) {
      assert.ok(Date.now() < deadline && chrome.exitCode === null, "Chrome must start");
      port = (await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "")).split("\n")[0];
    }
    browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, { noDefaults: true });
    const [context] = browser.contexts();
    await run(context, await popupURL(context));
  } finally {
    await browser?.close();
    chrome.kill();
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

// Chrome can take a while to release the lock of a tab that just closed. Needs a page on the same site.
async function lockReleased(page, slug) {
  await page.waitForFunction(async slug => !(await navigator.locks.query()).held
    .some(({ name }) => name.startsWith(`lc-zen-attempt/${slug}/`)), slug, { polling: 50, timeout: 15000 });
}

// Every way the extension could show itself on a contest page, recorded from the first moment of every page.
async function watchContest(page) {
  await page.addInitScript(() => {
    window.contestTrace = [];
    window.contestDialogs = 0;
    const contest = () => location.pathname.startsWith("/contest/");
    const marked = element => element.getAttributeNames().some(name => name.includes("lc-zen")) || /lc-zen/.test(element.getAttribute("style"));
    new MutationObserver(records => {
      for (const { target, attributeName } of contest() ? records : []) {
        if (attributeName.includes("lc-zen") && target.hasAttribute(attributeName)) window.contestTrace.push(attributeName);
      }
    }).observe(document, { subtree: true, attributes: true });
    for (const type of ["click", "mousedown", "input"]) {
      addEventListener(type, event => { if (contest() && !event.isTrusted) window.contestTrace.push(type); }, true);
    }
    const frame = () => {
      if (contest()) {
        for (const element of document.querySelectorAll("*")) if (marked(element)) window.contestTrace.push(element.outerHTML.slice(0, 120));
        window.contestDialogs += [...document.querySelectorAll("[role='dialog'], [role='alertdialog']")]
          .filter(dialog => getComputedStyle(dialog).opacity !== "0").length;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

// What a page looks like and holds, to compare it with the same page without the extension.
const pageState = page => page.evaluate(async () => {
  const probe = "probe/" + crypto.randomUUID();
  const locks = await navigator.locks.request(probe, async () => {
    const { held, pending } = await navigator.locks.query();
    const { clientId } = held.find(({ name }) => name === probe);
    return [...held, ...pending].filter(lock => lock.clientId === clientId && lock.name !== probe).map(({ name }) => name);
  });
  const elements = [...document.querySelectorAll("*")];
  return {
    address: location.pathname, html: document.documentElement.outerHTML, locks, events: window.events,
    boxes: elements.map(element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      const { display, visibility, opacity } = getComputedStyle(element);
      return [element.tagName, x, y, width, height, display, visibility, opacity].join();
    }),
    code: document.querySelector("#code")?.value, focus: document.activeElement?.id, trace: window.contestTrace, dialogs: window.contestDialogs,
  };
});

module.exports = { lockReleased, pageState, watchContest, withBackgroundTabs, withExtension };
