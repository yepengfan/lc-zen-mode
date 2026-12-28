// Popup unit tests: popup.html runs alone against an in-memory chrome.storage with a controlled clock.
// The last test loads it as a real extension page, where Chrome adds its own body font.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");
const { withExtension } = require("./harness.cjs");

const root = resolve(__dirname, "..");
const standaloneUrl = pathToFileURL(resolve(root, "popup.html")).href;
const toggleIds = [
  "showDifficulty", "showAcceptedCount", "showAcceptanceRate", "showSupplement",
  "showSubmissions", "showSolutions", "showNavigation", "startWithStarterCode", "autoStartTimer",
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

async function openPopup(browser, initial = {}, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.clock.install();
  await page.addInitScript(fakeStorage, initial);
  await page.goto(standaloneUrl);
  await page.waitForFunction(() => !document.querySelector("input").disabled);
  // Stop natural time so only clock.runFor advances the Done timer.
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000);
  return { page, errors, close: () => context.close() };
}

const state = page => page.evaluate(() => {
  const reset = document.querySelector("#reset");
  return {
    text: reset.textContent, disabled: reset.getAttribute("aria-disabled") === "true", title: reset.title,
    toggles: Object.fromEntries(Array.from(document.querySelectorAll("[role='switch']"), toggle => [toggle.id, toggle.checked])),
    timerMode: document.querySelector("#timerMode input:checked").value,
    countdownMinutes: document.querySelector("#countdownMinutes").value,
    status: document.querySelector("#status").textContent,
    announcement: document.querySelector("#announcement").textContent,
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
      const popup = await page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("input"))
        .filter(control => control.type !== "radio" || control.defaultChecked)
        .map(control => control.type === "radio" ? [control.name, control.value]
          : [control.id, control.type === "checkbox" ? control.defaultChecked : Number(control.defaultValue)])));
      assert.deepEqual(popup, defaults);
      assert.deepEqual(Object.keys(defaults).filter(key => typeof defaults[key] === "boolean").sort(), [...toggleIds].sort());
    } finally {
      await close();
    }
  },

  async "switches are grouped by when they take effect, with the notes read out"(browser) {
    const { page, close } = await openPopup(browser);
    try {
      const groups = await page.locator("section").evaluateAll(sections => sections.map(section => [
        section.querySelector("h2").textContent, section.querySelector(".note")?.textContent ?? "",
        Array.from(section.querySelectorAll("label.row"), row => row.textContent.trim()),
      ]));
      assert.deepEqual(groups, [
        ["Show on the page", "", ["Difficulty and tags", "Accepted count", "Acceptance rate", "Extras below the problem", "Submissions"]],
        ["Show before you solve it", "If off, these appear once you solve it or time is up.", ["Solutions", "Navigation and AI"]],
        ["When you open a problem", "Changes apply to the next problem you open.", ["Start with starter code", "Auto-start timer"]],
      ]);
      const described = await page.locator("[aria-describedby]").evaluateAll(controls => controls.map(control =>
        [control.id, document.getElementById(control.getAttribute("aria-describedby")).textContent]));
      assert.deepEqual(described, [
        ["showSolutions", groups[1][1]], ["showNavigation", groups[1][1]],
        ["startWithStarterCode", groups[2][1]], ["autoStartTimer", groups[2][1]], ["timerMode", groups[2][1]],
        ["countdownMinutes", ""],
      ]);
    } finally {
      await close();
    }
  },

  async "the timer row follows Auto-start timer and Countdown"(browser) {
    const { page, close } = await openPopup(browser);
    try {
      const autoStart = page.getByRole("switch", { name: "Auto-start timer" });
      const minutes = page.getByLabel("Countdown minutes");
      assert.equal(await minutes.isVisible(), false);
      // Arrow keys move the choice, as in any radio group.
      await page.getByRole("radio", { name: "Stopwatch" }).focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await minutes.isVisible(), true);
      const [mode, field] = await Promise.all([page.locator("#timerMode"), minutes].map(item => item.boundingBox()));
      assert.equal(mode.y + mode.height / 2, field.y + field.height / 2, "the minutes sit beside the mode");
      await autoStart.uncheck();
      assert.equal(await page.locator("#timer").isVisible(), false);
      await autoStart.check();
      assert.equal(await minutes.isVisible(), true);
      await page.getByRole("radio", { name: "Stopwatch" }).check();
      assert.equal(await minutes.isVisible(), false);
      await settle(page);
      assert.deepEqual(await store(page), { autoStartTimer: true, timerMode: "stopwatch" });
    } finally {
      await close();
    }
  },

  async "invalid minutes keep the last saved value, say so, and fit Chrome's 600px popup"(browser) {
    const { page, close } = await openPopup(browser, { timerMode: "countdown", countdownMinutes: 45 });
    try {
      const minutes = page.getByLabel("Countdown minutes");
      const size = () => page.evaluate(() => {
        const { width, height } = document.body.getBoundingClientRect();
        return { width, height, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      for (const invalid of ["0", "601", "1.5", ""]) {
        await minutes.fill(invalid);
        assert.equal(await minutes.getAttribute("aria-invalid"), "true");
        await minutes.blur();
        const { countdownMinutes, status } = await state(page);
        assert.deepEqual([countdownMinutes, status], ["45", "Enter 1 to 600 minutes. Kept at 45."]);
        assert.equal(await minutes.getAttribute("aria-invalid"), null);
      }
      const { width, height } = await size();
      assert.equal(width, 320);
      assert.ok(height <= 600, `The popup is ${height}px tall with the error line`);
      await settle(page);
      assert.deepEqual(await page.evaluate(() => window.storageCalls), []);
      await minutes.fill("30");
      assert.equal((await state(page)).status, "");
      await settle(page);
      assert.deepEqual(await store(page), { timerMode: "countdown", countdownMinutes: 30 });
    } finally {
      await close();
    }
  },

  async "a failed save restores the switch, mode, or minutes and reports the error"(browser) {
    const initial = { showSolutions: true, timerMode: "countdown", countdownMinutes: 45 };
    const { page, close } = await openPopup(browser, initial);
    try {
      const before = await state(page);
      for (const change of [
        () => page.getByRole("switch", { name: "Solutions" }).click(),
        () => page.getByRole("switch", { name: "Auto-start timer" }).click(),
        () => page.locator("#timerMode label").first().click(),
        () => page.getByLabel("Countdown minutes").fill("50"),
      ]) {
        await page.evaluate(() => { window.failNextWrite = true; });
        await change();
        await settle(page);
        assert.deepEqual(await state(page), { ...before, status: "Could not save this choice. Try again." });
        assert.equal(await page.getByLabel("Countdown minutes").isVisible(), true);
        assert.deepEqual(await store(page), initial);
      }
    } finally {
      await close();
    }
  },

  async "Reset keeps keyboard focus and is announced"(browser) {
    const { page, close } = await openPopup(browser, { showNavigation: true });
    try {
      const focused = () => page.evaluate(() => document.activeElement.id);
      await page.keyboard.press("Tab");
      assert.equal(await focused(), "reset");
      await page.keyboard.press("Enter");
      assert.equal((await state(page)).announcement, "All switches restored to their defaults.");
      assert.equal(await focused(), "reset");
      await page.clock.runFor(1500);
      const after = await state(page);
      assert.deepEqual([after.text, after.disabled, after.announcement], ["Reset", true, ""]);
      assert.equal(await focused(), "reset");
      await settle(page);
      const calls = await page.evaluate(() => window.storageCalls.length);
      await page.keyboard.press("Enter");
      await settle(page);
      assert.equal(await page.evaluate(() => window.storageCalls.length), calls, "an unavailable Reset does nothing");
    } finally {
      await close();
    }
  },

  async "keyboard focus is visible in light and dark mode"(browser) {
    for (const colorScheme of ["light", "dark"]) {
      const { page, close } = await openPopup(browser, { timerMode: "countdown" }, { colorScheme });
      try {
        const seen = [];
        for (let stop = 0; stop < 12; stop++) {
          await page.keyboard.press("Tab");
          seen.push(await page.evaluate(() => {
            const control = document.activeElement;
            const ringed = control.type === "radio" ? control.parentElement : control;
            const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(ringed);
            const luminance = color => color.match(/\d+/g).slice(0, 3).map(part => part / 255)
              .map(part => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
              .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
            const group = control.closest("section") ?? document.body;
            const [dark, light] = [outlineColor, getComputedStyle(group).backgroundColor].map(luminance).sort((a, b) => a - b);
            return { id: control.id || control.value, ring: `${outlineStyle} ${outlineWidth}`, visible: (light + 0.05) / (dark + 0.05) >= 3 };
          }));
        }
        assert.deepEqual(seen.map(({ id }) => id), ["reset", ...toggleIds, "countdown", "countdownMinutes"]);
        assert.ok(seen.every(({ ring, visible }) => ring === "solid 2px" && visible), `${colorScheme}: ${JSON.stringify(seen)}`);
      } finally {
        await close();
      }
    }
  },

  async "on and off stay distinguishable in high contrast"(browser) {
    for (const colorScheme of ["light", "dark"]) {
      const { page, close } = await openPopup(browser, {}, { colorScheme, forcedColors: "active" });
      try {
        const fill = selector => page.locator(selector).evaluate(element => getComputedStyle(element).backgroundColor);
        assert.notEqual(await fill("#autoStartTimer"), await fill("#showSolutions"));
        assert.notEqual(await fill("#timerMode label:has(:checked)"), await fill("#timerMode label:not(:has(:checked))"));
      } finally {
        await close();
      }
    }
  },

  async "Reset is unavailable when the popup opens at defaults"(browser) {
    for (const initial of [{}, { showDifficulty: false, startWithStarterCode: true, timerMode: "countdown", countdownMinutes: 9 }]) {
      const { page, close } = await openPopup(browser, initial);
      try {
        const current = await state(page);
        assert.equal(current.text, "Reset");
        assert.equal(current.disabled, true);
        assert.equal(current.title, "All switches are at their defaults");
      } finally {
        await close();
      }
    }
  },

  async "a changed toggle enables Reset and changing it back disables it"(browser) {
    const { page, close } = await openPopup(browser);
    try {
      await page.getByRole("switch", { name: "Acceptance rate" }).check();
      assert.deepEqual(await state(page).then(({ disabled, title }) => ({ disabled, title })),
        { disabled: false, title: "Restore every switch. Timer mode and minutes stay." });
      await page.getByRole("switch", { name: "Acceptance rate" }).uncheck();
      assert.equal((await state(page)).disabled, true);
      await page.getByRole("switch", { name: "Auto-start timer" }).uncheck();
      assert.equal((await state(page)).disabled, false);
      // Timer mode and duration are not toggles, so they never enable Reset.
      await page.getByRole("switch", { name: "Auto-start timer" }).check();
      await page.getByRole("radio", { name: "Countdown" }).check();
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
      assert.deepEqual([after.text, after.disabled, after.title], ["Reset", true, "All switches are at their defaults"]);
      assert.deepEqual(errors, []);
    } finally {
      await close();
    }
  },

  async "a toggle changed during Done enables Reset once Done ends"(browser) {
    const { page, close } = await openPopup(browser, { showSolutions: true });
    try {
      await page.locator("#reset").click();
      await page.getByRole("switch", { name: "Submissions" }).check();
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
      await page.getByRole("switch", { name: "Difficulty and tags" }).check();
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
      assert.equal(failed.status, "Could not reset the switches. Try again.");
      assert.deepEqual(await store(page), initial);

      await page.locator("#reset").click();
      assert.equal((await state(page)).status, "");
      await settle(page);
      assert.deepEqual(await store(page), { timerMode: "countdown" });
    } finally {
      await close();
    }
  },
};

// Everything Chrome's extension page defaults could change: the type and the box of every element.
const rendering = page => page.evaluate(() => Array.from(document.querySelectorAll("body, body *"), element => {
  const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color, backgroundColor, margin, padding } = getComputedStyle(element);
  const { x, y, width, height } = element.getBoundingClientRect();
  return {
    element: element.id || `${element.localName} ${element.textContent.trim().slice(0, 30)}`,
    fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color, backgroundColor, margin, padding,
    box: [x, y, width, height],
  };
}));

async function checkExtensionPage(browser, popupUrl) {
  const extensionPage = await browser.newPage();
  const alone = await browser.newPage();
  await alone.addInitScript(fakeStorage, {});
  const pages = [extensionPage, alone];
  await Promise.all(pages.map(page => page.setViewportSize({ width: 320, height: 600 })));
  await extensionPage.goto(popupUrl);
  await alone.goto(standaloneUrl);
  const states = {
    default: async () => {},
    countdown: page => page.getByRole("radio", { name: "Countdown" }).check(),
    "minutes error": async page => {
      await page.getByLabel("Countdown minutes").fill("0");
      await page.getByLabel("Countdown minutes").blur();
    },
    "auto-start off": page => page.getByRole("switch", { name: "Auto-start timer" }).uncheck(),
  };
  for (const page of pages) await page.locator("html[data-ready]").waitFor();
  for (const [name, enter] of Object.entries(states)) {
    for (const page of pages) await enter(page);
    for (const colorScheme of ["light", "dark"]) {
      for (const page of pages) await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const [actual, design] = await Promise.all(pages.map(rendering));
      assert.deepEqual(actual, design, `${name}, ${colorScheme}: the extension page differs from popup.css`);
      const label = actual.find(({ element }) => element === "label Submissions");
      assert.deepEqual([label.fontSize, label.lineHeight, label.fontFamily], ["13px", "18px", "system-ui, sans-serif"]);
      const { box: [, , width, height] } = actual[0];
      assert.equal(width, 320);
      assert.ok(height <= 600, `${name}: the extension page is ${height}px tall`);
    }
  }
}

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
  await withExtension(checkExtensionPage);
  console.log("ok - Chrome's extension page defaults leave the design unchanged");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
