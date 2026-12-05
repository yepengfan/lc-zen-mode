const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { chromium } = require("playwright");

const extension = resolve(__dirname, "..");

function fixture(chinese) {
  const labels = chinese ? {
    title: "示例题目", difficulty: "简单", accepted: "通过数", rate: "通过率",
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
          + '<div><div id="accepted"><span>' + labels.accepted + '</span><strong>2.1M</strong></div>'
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

      window.enter = (path, options = {}) => {
        history.pushState(null, "", path);
        setTimeout(() => {
          window.mountStatement();
          window.mountEditor(options);
        }, options.mountDelay || 0);
      };

      window.addEventListener("popstate", () => {
        if (slug()) {
          window.mountStatement();
          window.mountEditor();
        } else {
          workspace.replaceChildren();
        }
      });

      if (slug()) {
        window.mountStatement();
        window.mountEditor({ language: "Java" });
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
    const value = document.querySelector("#lc-zen-timer")?.dateTime;
    return value && Number(value.slice(2, -1)) >= seconds;
  }, seconds, { timeout: 6000 });
}

async function runHost(browser, host) {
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

  await page.goto(origin + problem("one"));
  await timerAtLeast(page, 0);
  await valueIs(page, "one: Java template");
  for (const id of ["difficulty", "accepted", "rate"]) await assertVisible(page, "#" + id, false);
  for (const id of ["outside", "prose", "submissions"]) await assertVisible(page, "#" + id, true);
  await timerAtLeast(page, 1);
  await page.locator("#language").selectOption("Python3");
  await page.locator("#code").fill("my work");
  await page.evaluate(() => history.pushState(null, "", "/problems/one/solutions/?env=practice#example"));
  await assertVisible(page, "#accepted", true);
  await page.evaluate(() => history.replaceState(null, "", "/problems/one/description/?env=practice"));
  await assertVisible(page, "#accepted", false);
  await page.evaluate(() => window.mountStatement());
  await assertVisible(page, "#rate", false);
  await timerAtLeast(page, 2);
  assert.equal(await page.locator("#code").inputValue(), "my work");
  assert.deepEqual(await page.evaluate(() => window.opens), ["one"]);

  await page.evaluate(path => window.enter(path, { mountDelay: 1200 }), problem("two"));
  assert.equal(await page.locator("#lc-zen-timer").textContent(), "00:00");
  await valueIs(page, "two: Python3 template");
  assert.deepEqual(await page.evaluate(() => window.opens), ["one", "two"]);
  assert.deepEqual(await page.evaluate(() => window.resets), [
    { problem: "one", language: "Java" },
    { problem: "two", language: "Python3" },
  ]);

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
  await page.getByRole("button", { name: host.endsWith(".cn") ? "取消" : "Cancel" }).click();
  assert.equal(await page.evaluate(() => window.resets.length), 2);

  await page.evaluate(path => window.enter(path, { promptDelay: 700 }), problem("five"));
  await page.waitForFunction(() => window.opens.includes("five"));
  await page.evaluate(() => {
    history.pushState(null, "", "/problemset/");
    document.querySelector("#workspace").replaceChildren();
  });
  await page.locator("#lc-zen-timer").waitFor({ state: "detached" });
  await assertVisible(page, "#outside", true);
  await page.locator("#confirm").waitFor();
  assert.equal(await page.evaluate(() => window.resets.length), 2);
  await page.getByRole("button", { name: host.endsWith(".cn") ? "取消" : "Cancel" }).click();

  await page.evaluate(path => window.enter(path), problem("one"));
  await valueIs(page, "one: Python3 template");
  assert.equal(await page.evaluate(() => window.opens.filter(slug => slug === "one").length), 2);
  await page.goBack();
  await page.locator("#lc-zen-timer").waitFor({ state: "detached" });
  await page.goForward();
  await valueIs(page, "one: Python3 template");
  assert.equal(await page.evaluate(() => window.opens.filter(slug => slug === "one").length), 3);

  assert.deepEqual(errors, []);
  await page.close();
  console.log(host + " passed: installation, language, reset once, timer, scoped hiding, late mount, typing, stale confirmation, SPA re-entry, browser history");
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
    for (const host of ["leetcode.com", "leetcode.cn"]) await runHost(browser, host);
  } finally {
    await browser?.close();
    await rm(profile, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
