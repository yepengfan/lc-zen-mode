const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { chromium } = require("playwright");
const manifest = require("../manifest.json");

const extension = resolve(__dirname, "..");

function fixture(chinese) {
  const labels = chinese ? {
    title: "示例题目", difficulty: "简单", accepted: "通过次数", rate: "通过率",
    submissions: "提交数", reset: "重置代码", cancel: "取消", confirm: "确认",
    message: "您将放弃所有更改并初始化代码",
  } : {
    title: "Example problem", difficulty: "Easy", accepted: "Accepted", rate: "Acceptance Rate",
    submissions: "Submissions", reset: "Reset to default code definition", cancel: "Cancel", confirm: "Confirm",
    message: "Your current code will be discarded and reset to the default code!",
  };

  return '<!doctype html><meta charset="utf-8"><title>Practice fixture</title>'
    + '<aside><span id="outside" class="text-difficulty-easy">' + labels.difficulty + '</span></aside>'
    + '<main id="workspace"></main><script>(' + function start(labels, chinese) {
      window.opens = [];
      window.resets = [];
      window.paintedOverlays = [];
      const watchOverlay = (element, name) => {
        const sample = () => {
          if (!element.isConnected) return;
          if (Number(getComputedStyle(element).opacity) > 0) {
            window.paintedOverlays.push(name);
            return;
          }
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      };
      const workspace = document.querySelector("#workspace");
      const slug = () => location.pathname.split("/")[2];

      window.mountStatement = () => {
        document.querySelector("#description")?.remove();
        const statement = document.createElement("section");
        statement.id = "description";
        statement.setAttribute("role", "tabpanel");
        statement.innerHTML = '<a href="/problems/' + slug() + '/">1. ' + labels.title + '</a>'
          + '<p><span id="difficulty" class="text-difficulty-easy">' + labels.difficulty + '</span></p>'
          + '<article data-track-load="description_content"><span id="prose">' + labels.accepted + '</span></article>'
          + '<div><div id="accepted"><div>' + labels.accepted + '</div><div><span>2,100,000</span><span>/3M</span></div></div>'
          + '<div id="submissions"><span>' + labels.submissions + '</span><strong>3M</strong></div>'
          + '<div id="rate"><span>' + labels.rate + '</span><strong>70%</strong></div></div>';
        workspace.prepend(statement);
      };

      window.addReset = (delay = 80) => {
        const code = document.querySelector("#code");
        const toolbar = document.querySelector("#toolbar");
        const language = document.querySelector("#language");
        const button = document.createElement("button");
        button.id = "reset";
        if (chinese) {
          button.innerHTML = '<svg data-icon="arrow-rotate-left" width="12" height="12"></svg>';
        } else {
          button.setAttribute("aria-label", labels.reset);
        }
        button.addEventListener("click", () => {
          const problem = toolbar.dataset.problem;
          window.opens.push(problem);
          setTimeout(() => {
            const prompt = document.createElement("div");
            if (!chinese) prompt.setAttribute("role", "alertdialog");
            prompt.innerHTML = '<p>' + labels.message + '</p><button>' + labels.cancel
              + '</button><button id="confirm">' + labels.confirm + '</button>';
            prompt.firstElementChild.nextElementSibling.onclick = () => prompt.remove();
            prompt.querySelector("#confirm").onclick = () => {
              code.value = problem + ": " + language.value + " template";
              window.resets.push({ problem, language: language.value });
              prompt.remove();
            };
            document.body.append(prompt);
            watchOverlay(prompt, "reset:" + problem);
          }, delay);
        });
        toolbar.append(button);
      };

      window.mountEditor = (options = {}) => {
        document.querySelector("#editor")?.remove();
        const panel = document.createElement("section");
        panel.id = "editor";
        panel.innerHTML = '<div id="toolbar"><select id="language"><option>Python3</option>'
          + '<option>Java</option></select></div><div class="monaco-editor">'
          + '<textarea id="code">saved draft</textarea></div>';
        workspace.append(panel);
        panel.querySelector("#toolbar").dataset.problem = slug();
        panel.querySelector("#language").value = options.language || "Python3";
        if (options.reset !== false) window.addReset(options.promptDelay);
      };

      window.stopwatchEvents = [];
      let runningInterval;
      window.mountStopwatch = () => {
        if (document.querySelector("#native-stopwatch")) return;
        clearInterval(runningInterval);
        const native = document.createElement("div");
        native.id = "native-stopwatch";
        native.setAttribute("aria-haspopup", "dialog");
        native.setAttribute("aria-controls", "stopwatch-setup");
        const names = chinese ? {
          toggle: "计时", countdown: "倒计时", more: "更多操作", reset: "重置", start: "开始",
          pause: "暂停", startStopwatch: "开始计时", startCountdown: "开始倒计时",
        } : {
          toggle: "Stopwatch", countdown: "Timer", more: "More actions", reset: "Reset", start: "Start",
          pause: "Pause", startStopwatch: "Start Stopwatch", startCountdown: "Start Timer",
        };
        native.innerHTML = '<div id="stopwatch-toggle" role="button" aria-label="' + names.toggle
          + '"><svg class="fa-stopwatch" width="12" height="12"></svg></div>'
          + '<div id="stopwatch-controls" inert hidden><div id="native-readout" role="button"></div>'
          + '<button id="native-reset" aria-label="' + names.reset + '"><svg class="fa-arrows-rotate"></svg></button>'
          + '<button id="native-more" aria-label="' + names.more + '"><svg class="fa-ellipsis-vertical"></svg></button></div>';
        workspace.prepend(native);

        const readout = native.querySelector("#native-readout");
        const collapsed = native.querySelector("#stopwatch-toggle");
        const expanded = native.querySelector("#stopwatch-controls");
        let running = false;
        let seconds = 0;
        let countdown = location.search.includes("countdown=1");
        const render = () => {
          readout.setAttribute("aria-label", running ? names.pause : names.start);
          readout.textContent = "00:" + String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
          readout.dataset.running = running;
        };
        const setRunning = value => {
          clearInterval(runningInterval);
          running = value;
          if (running) runningInterval = setInterval(() => { seconds++; render(); }, 1000);
          render();
        };
        const openSetup = () => {
          if (document.querySelector("#stopwatch-setup")) return;
          window.stopwatchEvents.push(["open", slug()]);
          const setup = document.createElement("div");
          setup.id = "stopwatch-setup";
          setup.setAttribute("role", "dialog");
          setup.innerHTML = '<div class="cursor-pointer"><div><svg class="fa-stopwatch"></svg></div>'
            + names.toggle + '</div><button></button>';
          const start = setup.querySelector("button");
          start.textContent = countdown ? names.startCountdown : names.startStopwatch;
          setup.firstElementChild.onclick = () => {
            countdown = false;
            start.textContent = names.startStopwatch;
          };
          start.onclick = () => {
            window.stopwatchEvents.push([countdown ? "countdown" : "start", slug()]);
            seconds = countdown ? 60 : 0;
            native.inert = false;
            collapsed.hidden = true;
            expanded.hidden = expanded.inert = false;
          setTimeout(() => setup.remove(), 100);
            setRunning(true);
          };
          native.inert = true;
          document.body.append(setup);
        watchOverlay(setup, "stopwatch:" + slug());
        };
        collapsed.onclick = native.querySelector("#native-more").onclick = openSetup;
        readout.onclick = () => setRunning(!running);
        native.querySelector("#native-reset").onclick = () => {
          window.stopwatchEvents.push(["reset", slug()]);
          seconds = 0;
          setRunning(false);
        };
        render();
      };

      window.enter = (path, options = {}) => {
        history.pushState(null, "", path);
        setTimeout(() => {
          window.mountStatement();
          window.mountEditor(options);
          window.mountStopwatch();
        }, options.mountDelay || 0);
      };

      window.addEventListener("popstate", () => {
        if (slug()) {
          window.mountStatement();
          window.mountEditor();
          window.mountStopwatch();
        } else {
          clearInterval(runningInterval);
          workspace.replaceChildren();
        }
      });

      if (slug()) {
        window.mountStatement();
        window.mountEditor({ language: "Java" });
        setTimeout(window.mountStopwatch, 550);
      }
    }.toString() + ')(' + JSON.stringify(labels) + ',' + chinese + ')</script>';
}

async function assertVisible(page, selector, shouldShow) {
  await page.locator(selector).waitFor({ state: shouldShow ? "visible" : "hidden", timeout: 3000 });
  assert.equal(await page.locator(selector).count(), 1, selector);
}

async function valueIs(page, expected) {
  await page.waitForFunction(value => document.querySelector("#code")?.value === value, expected, { timeout: 6000 });
}

async function timerAtLeast(page, seconds) {
  await page.waitForFunction(seconds => {
    const readout = document.querySelector("#native-readout[data-running='true']");
    return readout && Number(readout.textContent.slice(-2)) >= seconds;
  }, seconds, { timeout: 6000 });
}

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

async function checkVisibilityPopup(browser, popupUrl, page, problem) {
  const labels = ["Show difficulty", "Show accepted count", "Show acceptance rate"];
  const parts = ["#difficulty", "#accepted", "#rate"];
  const popup = await browser.newPage();
  await popup.goto(popupUrl);
  await popup.waitForFunction(() => !document.querySelector("input").disabled);
  const item = name => popup.getByRole("switch", { name });
  const opens = await page.evaluate(() => window.opens);
  const stopwatch = await page.evaluate(() => window.stopwatchEvents);
  const code = await page.locator("#code").inputValue();
  const assertParts = async enabled => {
    for (const [index, selector] of parts.entries()) await assertVisible(page, selector, enabled.includes(index));
  };
  try {
    assert.equal(await popup.getByRole("switch").count(), 3);
    for (const [index, label] of labels.entries()) {
      assert.equal(await item(label).isChecked(), false);
      await item(label).focus();
      await popup.keyboard.press("Space");
      await assertParts([index]);
      assert.equal(await item(label).evaluate(element => element === document.activeElement), true);
      await item(label).uncheck();
      await assertParts([]);
    }
    await item(labels[0]).check();
    await item(labels[2]).check();
    await assertParts([0, 2]);
    assert.equal(await page.locator("#code").inputValue(), code);
    assert.deepEqual(await page.evaluate(() => window.opens), opens);
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), stopwatch);

    await popup.goto("about:blank");
    await popup.goto(popupUrl);
    await item(labels[0]).waitFor();
    await popup.waitForFunction(() => !document.querySelector("input").disabled);
    assert.equal(await item(labels[0]).isChecked(), true);
    assert.equal(await item(labels[1]).isChecked(), false);
    assert.equal(await item(labels[2]).isChecked(), true);

    await page.reload();
    await assertParts([0, 2]);
    await page.evaluate(path => window.enter(path, { mountDelay: 500 }), problem("popup-next"));
    await page.locator("#description a[href='/problems/popup-next/']").waitFor();
    await assertParts([0, 2]);
    await item(labels[0]).uncheck();
    await item(labels[2]).uncheck();
    await assertParts([]);
  } finally {
    await popup.close();
  }
}

async function runHost(browser, host, popupUrl) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const origin = "https://" + host;
  const problem = slug => "/problems/" + slug + "/description/";
  await page.route(origin + "/**", route => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: fixture(host.endsWith(".cn")),
  }));

  await page.goto(origin + "/problemset/");
  assert.equal(await page.locator("#lc-zen-timer").count(), 0);
  await assertVisible(page, "#outside", true);

  await page.goto(origin + problem("one") + "?countdown=1");
  await timerAtLeast(page, 0);
  assert.equal(await page.locator("#lc-zen-timer").count(), 0);
  assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [["open", "one"], ["start", "one"]]);
  await valueIs(page, "one: Java template");
  for (const id of ["difficulty", "accepted", "rate"]) await assertVisible(page, "#" + id, false);
  // The lone server-rendered badge keeps its row height until other badges mount.
  assert.ok(await page.locator("#difficulty").evaluate(badge => badge.getBoundingClientRect().height > 0));
  for (const id of ["outside", "prose", "submissions"]) await assertVisible(page, "#" + id, true);
  await timerAtLeast(page, 1);
  const readout = page.locator("#native-readout");
  await readout.click();
  const paused = await readout.textContent();
  await page.locator("#language").selectOption("Python3");
  await page.locator("#code").fill("my work");
  await page.evaluate(() => history.pushState(null, "", "/problems/one/solutions/?env=practice#example"));
  await assertVisible(page, "#accepted", true);
  await page.evaluate(() => history.replaceState(null, "", "/problems/one/description/?env=practice"));
  await assertVisible(page, "#accepted", false);
  await page.evaluate(() => window.mountStatement());
  await assertVisible(page, "#rate", false);
  assert.equal(await readout.getAttribute("data-running"), "false");
  assert.equal(await readout.textContent(), paused);
  assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [["open", "one"], ["start", "one"]]);
  assert.equal(await page.locator("#code").inputValue(), "my work");
  assert.deepEqual(await page.evaluate(() => window.opens), ["one"]);

  await readout.click();
  await page.evaluate(path => window.enter(path, { mountDelay: 1200 }), problem("two"));
  await assertVisible(page, "#difficulty", false);
  assert.equal(await readout.getAttribute("data-running"), "true");
  assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [["open", "one"], ["start", "one"]]);
  await valueIs(page, "two: Python3 template");
  await timerAtLeast(page, 0);
  assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [
    ["open", "one"], ["start", "one"], ["reset", "two"], ["open", "two"], ["start", "two"],
  ]);
  assert.deepEqual(await page.evaluate(() => window.opens), ["one", "two"]);
  assert.deepEqual(await page.evaluate(() => window.resets), [
    { problem: "one", language: "Java" },
    { problem: "two", language: "Python3" },
  ]);
  assert.deepEqual(await page.evaluate(() => window.paintedOverlays), []);

  await page.evaluate(path => window.enter(path, { reset: false }), problem("three"));
  await page.waitForSelector("#toolbar[data-problem='three']");
  await page.locator("#code").press("End");
  await page.keyboard.type(" typed early");
  await page.evaluate(() => window.addReset());
  await timerAtLeast(page, 1);
  assert.equal(await page.locator("#code").inputValue(), "saved draft typed early");
  assert.deepEqual(await page.evaluate(() => window.opens), ["one", "two"]);

  await page.evaluate(path => window.enter(path, { promptDelay: 700 }), problem("four"));
  await page.waitForFunction(() => window.opens.includes("four"));
  await page.locator("#code").press("End");
  await page.keyboard.insertText(" edited during confirmation");
  await page.locator("#confirm").waitFor();
  assert.equal(await page.locator("#code").inputValue(), "saved draft edited during confirmation");
  assert.equal(await page.locator("#confirm").locator("..").evaluate(prompt =>
    getComputedStyle(prompt).opacity), "1");
  await page.getByRole("button", { name: host.endsWith(".cn") ? "取消" : "Cancel" }).click();
  assert.equal(await page.evaluate(() => window.resets.length), 2);

  await page.evaluate(path => window.enter(path, { promptDelay: 700 }), problem("five"));
  await page.waitForFunction(() => window.opens.includes("five"));
  await page.evaluate(() => {
    history.pushState(null, "", "/problemset/");
    document.querySelector("#workspace").replaceChildren();
  });
  await page.locator("#native-stopwatch").waitFor({ state: "detached" });
  await assertVisible(page, "#outside", true);
  await page.locator("#confirm").waitFor();
  assert.equal(await page.evaluate(() => window.resets.length), 2);
  await page.getByRole("button", { name: host.endsWith(".cn") ? "取消" : "Cancel" }).click();

  await page.evaluate(path => window.enter(path), problem("one"));
  await valueIs(page, "one: Python3 template");
  assert.equal(await page.evaluate(() => window.opens.filter(slug => slug === "one").length), 2);
  await page.goBack();
  await page.locator("#native-stopwatch").waitFor({ state: "detached" });
  await page.goForward();
  await valueIs(page, "one: Python3 template");
  assert.equal(await page.evaluate(() => window.opens.filter(slug => slug === "one").length), 3);
  await timerAtLeast(page, 0);

  await checkVisibilityPopup(browser, popupUrl, page, problem);
  await page.locator("#native-more").click();
  assert.equal(await page.locator("#stopwatch-setup").evaluate(dialog => getComputedStyle(dialog).opacity), "1");
  assert.deepEqual(errors, []);
  await page.close();
  console.log(host + " passed: native stopwatch, manual pause, late mount, SPA re-entry, browser history, scoped hiding, popup visibility and persistence, editor reset and input protection");
}

async function main() {
  const profile = await mkdtemp(join(tmpdir(), "lc-zen-mode-"));
  let browser;
  try {
    browser = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
    });
    const session = await browser.newCDPSession(browser.pages()[0]);
    console.log((await session.send("Browser.getVersion")).product);
    const popupUrl = await popupURL(browser);
    for (const host of ["leetcode.com", "leetcode.cn"]) await runHost(browser, host, popupUrl);
  } finally {
    await browser?.close();
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
