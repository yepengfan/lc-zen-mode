// Popup unit tests: popup.html runs alone against an in-memory chrome.storage with a controlled clock.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const root = resolve(__dirname, "..");
const popupUrl = pathToFileURL(resolve(root, "popup.html")).href;
const toggleIds = [
  "showDifficulty", "showAcceptedCount", "showAcceptanceRate", "showSupplement",
  "showSolutions", "showSubmissions", "showNavigation", "startWithStarterCode", "autoStartTimer",
];

function practiceDefaults() {
  const source = readFileSync(resolve(root, "practice.js"), "utf8");
  const literal = source.match(/const defaults = (\{[^}]*\});/);
  assert.ok(literal, "practice.js must declare its defaults");
  return Function(`"use strict"; return (${literal[1]});`)();
}

function fakeStorage(initial) {
  const store = { ...initial };
  window.storageCalls = [];
  window.failNextWrite = false;
  window.holdWrites = false;
  const held = [];
  window.releaseWrites = () => held.splice(0).forEach(release => release());
  const write = (name, args, apply) => {
    window.storageCalls.push([name, args]);
    const run = () => {
      if (window.failNextWrite) {
        window.failNextWrite = false;
        throw new Error("Write failed");
      }
      apply();
    };
    if (!window.holdWrites) return Promise.resolve().then(run);
    return new Promise(done => held.push(done)).then(run);
  };
  window.store = store;
  window.chrome = { storage: { local: {
    get: async keys => Object.fromEntries(keys.filter(key => key in store).map(key => [key, store[key]])),
    set: values => write("set", values, () => Object.assign(store, values)),
    remove: keys => write("remove", keys, () => keys.forEach(key => delete store[key])),
  } } };
}

async function openPopup(browser, initial = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  await page.addInitScript(fakeStorage, initial);
  await page.goto(popupUrl);
  await page.waitForFunction(() => !document.querySelector("input").disabled);
  // Stop natural time so only clock.runFor advances the Done timer.
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000);
  return { page, errors, close: () => context.close() };
}

const state = page => page.evaluate(() => {
  const reset = document.querySelector("#reset");
  return {
    text: reset.textContent, disabled: reset.disabled, title: reset.title,
    toggles: Object.fromEntries(Array.from(document.querySelectorAll("[role='switch']"), toggle => [toggle.id, toggle.checked])),
    timerMode: document.querySelector("#timerMode").value,
    countdownMinutes: document.querySelector("#countdownMinutes").value,
    status: document.querySelector("[role='status']").hidden ? "" : document.querySelector("[role='status']").textContent,
  };
});
// The clock is fake, so wait for a message task rather than a timer to let pending writes finish.
const settle = page => page.evaluate(() => new Promise(done => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => done();
  channel.port2.postMessage(0);
}));
const store = page => page.evaluate(() => ({ ...window.store }));

const tests = {
  async "popup and content script agree on every default"(browser) {
    const { page, close } = await openPopup(browser);
    try {
      const defaults = practiceDefaults();
      const popup = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("input, select"),
        control => [control.id, control.type === "checkbox" ? control.defaultChecked
          : control.type === "number" ? Number(control.defaultValue) : control.options[0].value])));
      assert.deepEqual(popup, defaults);
      assert.deepEqual(Object.keys(defaults).filter(key => typeof defaults[key] === "boolean"), toggleIds);
    } finally {
      await close();
    }
  },

  async "the navigation switch sits under Show Submissions and the tallest state fits Chrome's 600px popup"(browser) {
    const { page, close } = await openPopup(browser, { timerMode: "countdown" });
    try {
      const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Tabs and top bar" }) });
      assert.deepEqual((await section.locator("label").allTextContents()).map(label => label.trim()),
        ["Show Solutions", "Show Submissions", "Show navigation and AI"]);
      const rows = await page.locator("label:visible").evaluateAll(labels => labels.map(label => label.getBoundingClientRect().height));
      assert.deepEqual(rows, Array(11).fill(34));
      const height = () => page.evaluate(() => document.body.getBoundingClientRect().height);
      assert.ok(await height() <= 600);
      const minutes = page.getByLabel("Countdown minutes");
      await minutes.fill("0");
      await minutes.blur();
      assert.equal((await state(page)).status, "Choose between 1 and 600 minutes.");
      assert.ok(await height() <= 600, `The popup is ${await height()}px tall with the error line`);
    } finally {
      await close();
    }
  },

  async "Reset is disabled when the popup opens at defaults"(browser) {
    for (const initial of [{}, { showDifficulty: false, startWithStarterCode: true, timerMode: "countdown", countdownMinutes: 9 }]) {
      const { page, close } = await openPopup(browser, initial);
      try {
        const current = await state(page);
        assert.equal(current.text, "Reset");
        assert.equal(current.disabled, true);
        assert.equal(current.title, "All toggles are at their defaults");
      } finally {
        await close();
      }
    }
  },

  async "a changed toggle enables Reset and changing it back disables it"(browser) {
    const { page, close } = await openPopup(browser);
    try {
      await page.getByRole("switch", { name: "Show acceptance rate" }).check();
      assert.deepEqual(await state(page).then(({ disabled, title }) => ({ disabled, title })),
        { disabled: false, title: "Reset all toggles to their defaults" });
      await page.getByRole("switch", { name: "Show acceptance rate" }).uncheck();
      assert.equal((await state(page)).disabled, true);
      await page.getByRole("switch", { name: "Auto-start timer" }).uncheck();
      assert.equal((await state(page)).disabled, false);
      // Timer mode and duration are not toggles, so they never enable Reset.
      await page.getByRole("switch", { name: "Auto-start timer" }).check();
      await page.getByLabel("Start each visit with").selectOption("countdown");
      await page.getByLabel("Countdown minutes").fill("40");
      assert.equal((await state(page)).disabled, true);
    } finally {
      await close();
    }
  },

  async "one click resets every toggle, shows Done for 1.5 s, then disables"(browser) {
    const initial = {
      ...Object.fromEntries(toggleIds.map(id => [id, !["startWithStarterCode", "autoStartTimer"].includes(id)])),
      timerMode: "countdown", countdownMinutes: 45,
    };
    const { page, errors, close } = await openPopup(browser, initial);
    try {
      assert.equal((await state(page)).disabled, false);
      await page.locator("#reset").click();
      const done = await state(page);
      assert.equal(done.text, "Done");
      assert.equal(done.disabled, false);
      assert.deepEqual(done.toggles, {
        showDifficulty: false, showAcceptedCount: false, showAcceptanceRate: false, showSupplement: false,
        showSolutions: false, showSubmissions: false, showNavigation: false, startWithStarterCode: true, autoStartTimer: true,
      });
      assert.equal(done.timerMode, "countdown");
      assert.equal(done.countdownMinutes, "45");
      await settle(page);
      assert.deepEqual(await page.evaluate(() => window.storageCalls), [["remove", toggleIds]]);
      assert.deepEqual(await store(page), { timerMode: "countdown", countdownMinutes: 45 });

      // A click or Enter during Done does nothing.
      await page.locator("#reset").press("Enter");
      await settle(page);
      assert.equal((await page.evaluate(() => window.storageCalls)).length, 1);

      await page.clock.runFor(1499);
      assert.equal((await state(page)).text, "Done");
      await page.clock.runFor(1);
      const after = await state(page);
      assert.deepEqual([after.text, after.disabled, after.title], ["Reset", true, "All toggles are at their defaults"]);
      assert.deepEqual(errors, []);
    } finally {
      await close();
    }
  },

  async "a toggle changed during Done enables Reset once Done ends"(browser) {
    const { page, close } = await openPopup(browser, { showSolutions: true });
    try {
      await page.locator("#reset").click();
      await page.getByRole("switch", { name: "Show Submissions" }).check();
      assert.equal((await state(page)).text, "Done");
      await page.clock.runFor(1500);
      assert.deepEqual(await state(page).then(({ text, disabled }) => [text, disabled]), ["Reset", false]);
      await settle(page);
      assert.deepEqual(await store(page), { showSubmissions: true });
    } finally {
      await close();
    }
  },

  async "Reset is written after a pending toggle change"(browser) {
    const { page, close } = await openPopup(browser);
    try {
      await page.evaluate(() => { window.holdWrites = true; });
      await page.getByRole("switch", { name: "Show difficulty" }).check();
      await page.locator("#reset").click();
      await page.evaluate(() => window.releaseWrites());
      await settle(page);
      await page.evaluate(() => window.releaseWrites());
      await settle(page);
      assert.deepEqual(await page.evaluate(() => window.storageCalls), [
        ["set", { showDifficulty: true }], ["remove", toggleIds],
      ]);
      assert.deepEqual(await store(page), {});
    } finally {
      await close();
    }
  },

  async "a failed Reset restores the saved toggles and reports the error"(browser) {
    const initial = { showDifficulty: true, autoStartTimer: false, timerMode: "countdown" };
    const { page, close } = await openPopup(browser, initial);
    try {
      await page.evaluate(() => { window.failNextWrite = true; });
      await page.locator("#reset").click();
      await settle(page);
      const failed = await state(page);
      assert.equal(failed.text, "Reset");
      assert.equal(failed.disabled, false);
      assert.equal(failed.toggles.showDifficulty, true);
      assert.equal(failed.toggles.autoStartTimer, false);
      assert.equal(failed.timerMode, "countdown");
      assert.equal(failed.status, "Could not reset the toggles. Try again.");
      assert.deepEqual(await store(page), initial);

      await page.locator("#reset").click();
      assert.equal(await page.locator("[role='status']").isHidden(), true);
      await settle(page);
      assert.deepEqual(await store(page), { timerMode: "countdown" });
    } finally {
      await close();
    }
  },
};

async function main() {
  const browser = await chromium.launch({ channel: "chromium" });
  try {
    for (const [name, test] of Object.entries(tests)) {
      await test(browser);
      console.log("ok - " + name);
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
