const assert = require("node:assert/strict");
const { withExtension } = require("./harness.cjs");

function fixture(chinese) {
  const labels = chinese ? {
    title: "示例题目", difficulty: "简单", accepted: "通过次数", rate: "通过率",
    submissions: "提交数", reset: "重置代码", cancel: "取消", confirm: "确认",
    message: "您将放弃所有更改并初始化代码",
    constraints: "提示：", followUp: "进阶：", poll: "面试中遇到过这道题？",
    topics: "相关标签", companies: "相关企业", hint: "提示", similar: "相似题目",
    discussion: "评论", contributors: "贡献者", footer: "© 2026 领扣网络（上海）有限公司",
  } : {
    title: "Example problem", difficulty: "Easy", accepted: "Accepted", rate: "Acceptance Rate",
    submissions: "Submissions", reset: "Reset to default code definition", cancel: "Cancel", confirm: "Confirm",
    message: "Your current code will be discarded and reset to the default code!",
    constraints: "Constraints:", followUp: "Follow-up:", poll: "Seen this question in a real interview?",
    topics: "Topics", companies: "Companies", hint: "Hint", similar: "Similar Questions",
    discussion: "Discussion", contributors: "Contributors", footer: "Copyright © 2026 LeetCode. All rights reserved.",
  };

  return '<!doctype html><meta charset="utf-8"><title>Practice fixture</title>'
    + '<aside><span id="outside" class="text-difficulty-easy">' + labels.difficulty + '</span></aside>'
    + '<main id="workspace"></main><script>(' + function start(labels, chinese) {
      window.opens = [];
      window.resets = [];
      window.chipActions = [];
      window.paintedOverlays = [];
      window.paintedSupplement = [];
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

      window.mountTabs = () => {
        document.querySelector("#problem-tabs")?.remove();
        const tabs = document.createElement("div");
        tabs.id = "problem-tabs";
        tabs.style.display = "flex";
        for (const [name, label] of [
          ["description", chinese ? "题目描述" : "Description"],
          ...(!chinese ? [["editorial", "Editorial"]] : []),
          ["solutions", chinese ? "题解" : "Solutions"],
          ["submissions", chinese ? "提交记录" : "Submissions"],
        ]) {
          const tab = document.createElement("div");
          tab.className = "flexlayout__tab_button";
          tab.id = name + "-tab";
          tab.innerHTML = '<div class="flexlayout__tab_button_content"><div id="' + name + '_tab">' + label + '</div></div>';
          if (name !== "description") {
            const divider = document.createElement("div");
            divider.className = "flexlayout__tabset_tab_divider";
            divider.style.width = "1px";
            tabs.append(divider);
          }
          tabs.append(tab);
        }
        workspace.prepend(tabs);
      };

      window.mountSupplement = () => {
        const pane = document.querySelector("#description .overflow-y-auto");
        const details = pane.querySelector("#details");
        const rows = [
          ["poll", '<div><span>' + labels.poll + '</span> <span>1/5</span></div><button>Yes</button>'],
          ...[["topics", labels.topics], ["companies", labels.companies], ["hint-1", labels.hint + " 1"],
            ["hint-2", labels.hint + " 2"], ["similar", labels.similar], ["discussion", labels.discussion + " (2.3K)"]]
            .map(([id, label]) => [id, '<details><summary>' + label + '</summary><div>Native content</div></details>']),
          ["contributors", '<span>' + labels.contributors + '</span><span>LeetCode</span>'],
        ];
        details.insertAdjacentHTML("beforeend", rows.map(([id, html]) =>
          '<hr data-supplement><div data-supplement id="' + id + '">' + html + '</div>').join(""));
        pane.insertAdjacentHTML("beforeend", '<div data-supplement id="footer"><div>' + labels.footer + '</div></div>');
        const nodes = Array.from(pane.querySelectorAll("[data-supplement]"));
        requestAnimationFrame(() => {
          window.paintedSupplement.push(...nodes.filter(node => node.getClientRects().length).map(node => node.id || "divider"));
        });
      };

      window.mountStatement = (options = {}) => {
        window.mountTabs();
        document.querySelector("#description")?.remove();
        const statement = document.createElement("section");
        statement.id = "description";
        statement.setAttribute("role", "tabpanel");
        statement.innerHTML = '<div class="overflow-y-auto" style="display:flex;flex-direction:column;gap:16px">'
          + '<a href="/problems/' + slug() + '/">1. ' + labels.title + '</a>'
          + '<div id="header-chips" class="flex gap-1" style="display:flex;gap:4px"><div id="difficulty" class="text-difficulty-easy">'
          + labels.difficulty + '</div></div>'
          + '<div><article data-track-load="description_content"><span id="prose">' + labels.accepted + '</span>'
          + '<p id="constraints">' + labels.constraints + '</p><p id="follow-up" style="margin:0">' + labels.followUp + '</p></article></div>'
          + '<div id="details" class="flex flex-col gap-3" style="margin-top:24px"><div id="stats">'
          + '<div id="accepted"><div>' + labels.accepted + '</div><div><span>2,100,000</span><span>/3M</span></div></div>'
          + '<div class="border-r" id="stat-divider"></div>'
          + '<div id="rate"><span>' + labels.rate + '</span><strong>70%</strong></div>'
          + (options.submissions ? '<div id="submissions"><span>' + labels.submissions + '</span><strong>3M</strong></div>' : '')
          + '</div></div></div><div id="fixed-actions"><button>' + labels.discussion + '</button></div>';
        workspace.prepend(statement);
        const chips = statement.querySelector("#header-chips");
        const mountHeaderControls = () => {
          for (const [id, label] of [["topics", labels.topics], ["companies", labels.companies], ["hint", labels.hint],
            ...(chinese ? [["translation", ""]] : [])]) {
            const chip = document.createElement("div");
            chip.id = "header-" + id;
            chip.textContent = label;
            if (!label) chip.innerHTML = '<svg width="14" height="14"></svg>';
            chip.onclick = () => window.chipActions.push(id);
            chips.append(chip);
          }
        };
        if (options.headerDelay) {
          setTimeout(() => { if (chips.isConnected) mountHeaderControls(); }, options.headerDelay);
        } else {
          mountHeaderControls();
        }
        if (options.supplementDelay) {
          const pane = statement.firstElementChild;
          setTimeout(() => { if (pane.isConnected) window.mountSupplement(); }, options.supplementDelay);
        } else {
          window.mountSupplement();
        }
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
      window.problemActions = [];
      for (const action of ["run", "submit"]) {
        const button = document.createElement("button");
        button.id = action;
        button.textContent = action === "run" ? (chinese ? "运行" : "Run") : (chinese ? "提交" : "Submit");
        button.onclick = () => window.problemActions.push(action);
        document.body.prepend(button);
      }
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
          readout.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .map(value => String(value).padStart(2, "0")).join(":");
          readout.dataset.running = running;
        };
        const setRunning = value => {
          clearInterval(runningInterval);
          running = value;
          if (running) runningInterval = setInterval(() => {
            seconds += countdown ? -1 : 1;
            if (countdown && seconds === 0) setRunning(false);
            render();
          }, 1000);
          render();
        };
        const openSetup = () => {
          if (document.querySelector("#stopwatch-setup")) return;
          window.stopwatchEvents.push(["open", slug()]);
          const setup = document.createElement("div");
          setup.id = "stopwatch-setup";
          setup.setAttribute("role", "dialog");
          setup.innerHTML = '<div class="cursor-pointer"><div><svg class="fa-stopwatch"></svg></div>'
            + names.toggle + '</div><div class="cursor-pointer"><svg class="fa-timer"></svg>' + names.countdown
            + ' <input type="number" value="01"><input type="number" value="00"></div><button></button>';
          const start = setup.querySelector("button");
          start.disabled = location.search.includes("delayTimerStart=1");
          const fields = [...setup.querySelectorAll("input")];
          let configured = [1, 0];
          fields.forEach((field, index) => {
            field.oninput = () => { configured[index] = Number(field.value); };
          });
          const selectTimer = selected => {
            setup.children[0].classList.toggle("cursor-pointer", selected);
            setup.children[1].classList.toggle("cursor-pointer", !selected);
            fields.forEach(input => { input.disabled = !selected; });
            start.textContent = selected ? names.startCountdown : names.startStopwatch;
          };
          setup.firstElementChild.onclick = () => selectTimer(false);
          setup.children[1].onclick = () => selectTimer(true);
          selectTimer(countdown);
          start.onclick = () => {
            countdown = start.textContent === names.startCountdown;
            window.stopwatchEvents.push(countdown ? ["countdown", slug(), configured] : ["start", slug()]);
            seconds = countdown ? configured[0] * 3600 + configured[1] * 60 : 0;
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
          window.mountStatement(options);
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
        window.mountStatement({ submissions: true });
        window.mountEditor({ language: "Java" });
        setTimeout(window.mountStopwatch, 550);
      }
    }.toString() + ')(' + JSON.stringify(labels) + ',' + chinese + ')</script>';
}

async function assertVisible(page, selector, shouldShow) {
  await page.locator(selector).waitFor({ state: shouldShow ? "visible" : "hidden", timeout: 3000 });
  assert.equal(await page.locator(selector).count(), 1, selector);
}

async function assertHeaderCollapsed(page) {
  assert.deepEqual(await page.locator("#header-chips").evaluate(row => ({
    height: row.getBoundingClientRect().height,
    gap: row.nextElementSibling.getBoundingClientRect().top - row.previousElementSibling.getBoundingClientRect().bottom,
  })), { height: 0, gap: 16 });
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

async function checkVisibilityPopup(browser, popupUrl, page, problem, chinese) {
  const labels = ["Difficulty and tags", "Accepted count", "Acceptance rate", "Extras below the problem"];
  const parts = ["#difficulty", "#accepted", "#rate", "#topics"];
  const chips = ["topics", "companies", "hint", ...(chinese ? ["translation"] : [])];
  const popup = await browser.newPage();
  await popup.goto(popupUrl);
  await popup.waitForFunction(() => !document.querySelector("input").disabled);
  const item = name => popup.getByRole("switch", { name });
  const opens = await page.evaluate(() => window.opens);
  const stopwatch = await page.evaluate(() => window.stopwatchEvents);
  const code = await page.locator("#code").inputValue();
  const assertParts = async enabled => {
    for (const [index, selector] of parts.entries()) await assertVisible(page, selector, enabled.includes(index));
    const showHeader = enabled.includes(0);
    await assertVisible(page, "#header-chips", showHeader);
    for (const chip of chips) await assertVisible(page, "#header-" + chip, showHeader);
    if (!showHeader) await assertHeaderCollapsed(page);
  };
  try {
    assert.equal(await popup.getByRole("switch").count(), 9);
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
    for (const chip of chips) await page.locator("#header-" + chip).click();
    assert.deepEqual(await page.evaluate(() => window.chipActions), chips);
    await item(labels[3]).check();
    await assertParts([0, 2, 3]);
    await item(labels[0]).uncheck();
    await assertParts([2, 3]);
    await item(labels[0]).check();
    const solutions = item("Solutions");
    const submissions = item("Submissions");
    const assertTabs = async (showSolutions, showSubmissions) => {
      if (!chinese) await assertVisible(page, "#editorial-tab", showSolutions);
      await assertVisible(page, "#solutions-tab", showSolutions);
      await assertVisible(page, "#submissions-tab", showSubmissions);
      await assertVisible(page, "#description-tab", true);
      assert.equal(await page.locator("#problem-tabs > .flexlayout__tabset_tab_divider:visible").count(),
        Number(showSolutions) * (chinese ? 1 : 2) + Number(showSubmissions));
      await page.locator("#run").click();
      await page.locator("#submit").click();
    };
    assert.equal(await solutions.isChecked(), false);
    assert.equal(await submissions.isChecked(), false);
    await assertTabs(false, false);
    await solutions.check();
    await assertTabs(true, false);
    await solutions.uncheck();
    await submissions.check();
    await assertTabs(false, true);
    await solutions.check();
    await assertTabs(true, true);
    assert.deepEqual(await page.evaluate(() => window.problemActions), ["run", "submit", "run", "submit", "run", "submit", "run", "submit"]);
    for (const id of ["poll", "companies", "hint-1", "similar", "discussion", "contributors", "footer"]) {
      await assertVisible(page, "#" + id, true);
    }
    const hint = page.locator("#hint-2 details");
    await hint.locator("summary").click();
    assert.equal(await hint.evaluate(details => details.open), true);
    await item(labels[3]).uncheck();
    await assertParts([0, 2]);
    await item(labels[3]).check();
    await assertParts([0, 2, 3]);
    assert.equal(await hint.evaluate(details => details.open), true);
    await assertVisible(page, "#hint-2 details div", true);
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
    assert.equal(await item(labels[3]).isChecked(), true);
    assert.equal(await solutions.isChecked(), true);
    assert.equal(await submissions.isChecked(), true);

    await page.reload();
    await assertParts([0, 2, 3]);
    await assertTabs(true, true);
    await page.evaluate(path => window.enter(path, { mountDelay: 500, supplementDelay: 150 }), problem("popup-next"));
    await page.locator("#description a[href='/problems/popup-next/']").waitFor();
    await assertParts([0, 2, 3]);
    await assertTabs(true, true);
    await solutions.uncheck();
    await submissions.uncheck();
    await assertTabs(false, false);
    await page.evaluate(() => window.mountTabs());
    await assertTabs(false, false);
    await item(labels[0]).uncheck();
    await item(labels[2]).uncheck();
    await item(labels[3]).uncheck();
    await assertParts([]);
    await assertVisible(page, "#details", false);
  } finally {
    await popup.close();
  }
}

async function checkCountdownPopup(browser, popupUrl, page, origin, problem) {
  const popup = await browser.newPage();
  const autoStart = popup.getByRole("switch", { name: "Auto-start timer" });
  const mode = name => popup.getByRole("radio", { name });
  const savedMode = () => popup.locator("#timerMode input:checked").inputValue();
  const minutes = popup.getByLabel("Countdown minutes");
  const readout = page.locator("#native-readout");
  const waitForPreference = async (key, value) => popup.waitForFunction(async ({ key, value }) =>
    (await chrome.storage.local.get(key))[key] === value, { key, value });
  try {
    await popup.goto(popupUrl);
    await popup.locator("#autoStartTimer:enabled").waitFor();
    assert.equal(await autoStart.isChecked(), true);
    assert.deepEqual(await popup.evaluate(() => chrome.storage.local.get("autoStartTimer")), {});
    assert.equal(await savedMode(), "stopwatch");
    assert.equal(await minutes.isVisible(), false);
    await mode("Countdown").check();
    await minutes.waitFor();
    assert.equal(await minutes.inputValue(), "25");
    await minutes.fill("75");
    await waitForPreference("timerMode", "countdown");
    await waitForPreference("countdownMinutes", 75);

    await popup.reload();
    await popup.locator("#autoStartTimer:enabled").waitFor();
    assert.equal(await autoStart.isChecked(), true);
    assert.equal(await savedMode(), "countdown");
    assert.equal(await minutes.inputValue(), "75");

    await page.goto(origin + problem("countdown"));
    await page.waitForFunction(() => window.stopwatchEvents.some(([action]) => action === "countdown"));
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [
      ["open", "countdown"], ["countdown", "countdown", [1, 15]],
    ]);
    await page.waitForFunction(() => /^01:14:5[6-9]$/.test(document.querySelector("#native-readout")?.textContent));
    await readout.click();
    const paused = await readout.textContent();

    await minutes.fill("0");
    await minutes.blur();
    assert.equal(await minutes.inputValue(), "75");
    await minutes.fill("6");
    await waitForPreference("countdownMinutes", 6);
    await popup.reload();
    await popup.locator("#autoStartTimer:enabled").waitFor();
    assert.equal(await savedMode(), "countdown");
    assert.equal(await minutes.inputValue(), "6");

    await page.evaluate(() => {
      history.replaceState(null, "", "/problems/countdown/solutions/");
      window.mountTabs();
    });
    assert.equal(await readout.getAttribute("data-running"), "false");
    assert.equal(await readout.textContent(), paused);
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [
      ["open", "countdown"], ["countdown", "countdown", [1, 15]],
    ]);
    await page.evaluate(path => window.enter(path), problem("next-countdown"));
    await page.waitForFunction(() => window.stopwatchEvents.some(([action, slug]) => action === "countdown" && slug === "next-countdown"));
    assert.deepEqual((await page.evaluate(() => window.stopwatchEvents)).slice(-3), [
      ["reset", "next-countdown"], ["open", "next-countdown"], ["countdown", "next-countdown", [0, 6]],
    ]);
    await page.waitForFunction(() => /^00:05:5[6-9]$/.test(document.querySelector("#native-readout")?.textContent));
    await mode("Stopwatch").check();
    await waitForPreference("timerMode", "stopwatch");
    await page.waitForFunction(() => /^00:05:5[0-8]$/.test(document.querySelector("#native-readout")?.textContent));
    assert.deepEqual((await page.evaluate(() => window.stopwatchEvents)).at(-1), ["countdown", "next-countdown", [0, 6]]);
    await page.evaluate(path => window.enter(path), problem("next-stopwatch"));
    await page.waitForFunction(() => window.stopwatchEvents.some(([action, slug]) => action === "start" && slug === "next-stopwatch"));
    await timerAtLeast(page, 1);
    assert.deepEqual(await page.evaluate(() => window.paintedOverlays), []);

    await autoStart.uncheck();
    await waitForPreference("autoStartTimer", false);
    await timerAtLeast(page, 2);
    assert.deepEqual((await page.evaluate(() => window.stopwatchEvents)).at(-1), ["start", "next-stopwatch"]);

    await page.goto(origin + problem("off-stopwatch"));
    const toggle = page.locator("#stopwatch-toggle");
    await toggle.waitFor();
    // The native controls have mounted. Give the automatic settle retry time to run.
    await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), []);
    await toggle.click();
    await page.locator("#stopwatch-setup button").click();
    await timerAtLeast(page, 1);
    await readout.click();
    const manualElapsed = await readout.textContent();

    // The mode is out of the way while the timer is started by hand.
    assert.equal(await popup.locator("#timer").isVisible(), false);
    await autoStart.check();
    await mode("Countdown").check();
    await autoStart.uncheck();
    await waitForPreference("timerMode", "countdown");
    await waitForPreference("autoStartTimer", false);
    await popup.reload();
    await popup.locator("#autoStartTimer:enabled").waitFor();
    assert.equal(await autoStart.isChecked(), false);
    assert.equal(await popup.locator("#timer").isVisible(), false);
    assert.equal(await savedMode(), "countdown");
    assert.equal(await minutes.inputValue(), "6");

    await page.evaluate(path => window.enter(path, { mountDelay: 500 }), problem("off-countdown"));
    await valueIs(page, "off-countdown: Python3 template");
    await page.waitForTimeout(500);
    const manualEvents = [["open", "off-stopwatch"], ["start", "off-stopwatch"]];
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), manualEvents);
    assert.equal(await readout.getAttribute("data-running"), "false");
    assert.equal(await readout.textContent(), manualElapsed);

    await autoStart.check();
    await waitForPreference("autoStartTimer", true);
    await page.evaluate(() => window.mountTabs());
    await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), manualEvents);
    assert.equal(await readout.textContent(), manualElapsed);
    // A refresh continues the attempt that began with auto-start off. The next visit uses the new setting.
    await page.reload();
    await page.locator("#stopwatch-toggle").waitFor();
    await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), []);
    await page.goto("about:blank");
    await page.goto(origin + problem("off-countdown"));
    await page.waitForFunction(() => window.stopwatchEvents.length === 2);
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [
      ["open", "off-countdown"], ["countdown", "off-countdown", [0, 6]],
    ]);

    await page.goto(origin + problem("pending-countdown") + "?delayTimerStart=1");
    const nativeStart = page.locator("#stopwatch-setup button");
    await nativeStart.waitFor({ state: "attached" });
    await autoStart.uncheck();
    await waitForPreference("autoStartTimer", false);
    const menu = page.locator("#stopwatch-setup");
    await page.waitForFunction(() => document.querySelector("#stopwatch-setup")?.matches(":not([data-lc-zen-automatic])"));
    await nativeStart.evaluate(button => { button.disabled = false; });
    assert.equal(await menu.evaluate(dialog => getComputedStyle(dialog).opacity), "1");
    await nativeStart.click();
    assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [
      ["open", "pending-countdown"], ["countdown", "pending-countdown", [0, 6]],
    ]);
  } finally {
    await popup.evaluate(() => chrome.storage.local.remove(["autoStartTimer", "timerMode", "countdownMinutes"]));
    await popup.close();
  }
}

async function checkStarterCodePopup(browser, popupUrl, page, origin, problem) {
  const popup = await browser.newPage();
  const starter = popup.getByRole("switch", { name: "Start with starter code" });
  const openPopup = async () => {
    await popup.goto(popupUrl);
    await popup.waitForFunction(() => !document.querySelector("#startWithStarterCode").disabled);
  };
  const waitForSaved = value => popup.waitForFunction(async value =>
    (await chrome.storage.local.get("startWithStarterCode")).startWithStarterCode === value, value);
  const enter = (slug, options) => page.evaluate(({ path, options }) => window.enter(path, options),
    { path: problem(slug), options });
  const code = page.locator("#code");
  try {
    await openPopup();
    assert.equal(await starter.isChecked(), true);
    assert.deepEqual(await popup.evaluate(() => chrome.storage.local.get("startWithStarterCode")), {});
    const originalPreferences = await popup.evaluate(() => chrome.storage.local.get());

    await page.goto(origin + problem("starter-settings"));
    await valueIs(page, "starter-settings: Java template");
    await enter("pending", { reset: false });
    await page.waitForSelector("#toolbar[data-problem='pending']");
    await page.waitForFunction(() => window.stopwatchEvents.some(([action, slug]) =>
      action === "start" && slug === "pending"));
    await starter.uncheck();
    await waitForSaved(false);
    await page.evaluate(() => window.addReset());
    await valueIs(page, "pending: Python3 template");
    await openPopup();
    assert.equal(await starter.isChecked(), false);
    assert.deepEqual(await popup.evaluate(() => chrome.storage.local.get()), {
      ...originalPreferences, startWithStarterCode: false,
    });

    await page.goto(origin + problem("draft"));
    await timerAtLeast(page, 1);
    assert.equal(await code.inputValue(), "saved draft");
    assert.deepEqual(await page.evaluate(() => window.opens), []);
    await code.fill("current edits");
    await page.evaluate(() => history.pushState(null, "", "/problems/draft/submissions/"));
    assert.equal(await code.inputValue(), "current edits");
    await enter("other");
    await page.waitForSelector("#toolbar[data-problem='other']");
    await enter("draft");
    await page.waitForSelector("#toolbar[data-problem='draft']");
    await timerAtLeast(page, 1);
    assert.equal(await code.inputValue(), "saved draft");
    assert.deepEqual(await page.evaluate(() => window.opens), []);
    await page.goto("about:blank");
    await page.goto(origin + problem("draft"));
    await timerAtLeast(page, 1);
    assert.equal(await code.inputValue(), "saved draft");
    assert.deepEqual(await page.evaluate(() => window.opens), []);

    await enter("deferred", { reset: false });
    await page.waitForSelector("#toolbar[data-problem='deferred']");
    await starter.check();
    await waitForSaved(true);
    await page.evaluate(() => window.addReset());
    await timerAtLeast(page, 1);
    assert.equal(await code.inputValue(), "saved draft");
    assert.deepEqual(await page.evaluate(() => window.opens), []);
    await enter("draft", { language: "Java" });
    await valueIs(page, "draft: Java template");
    assert.deepEqual(await page.evaluate(() => window.opens), ["draft"]);
  } finally {
    await popup.evaluate(() => chrome.storage.local.remove("startWithStarterCode"));
    await popup.close();
  }
}

async function checkResetPopup(browser, popupUrl, page, origin, problem) {
  const popup = await browser.newPage();
  const reset = popup.locator("#reset");
  const item = name => popup.getByRole("switch", { name });
  const mode = name => popup.getByRole("radio", { name });
  const savedMode = () => popup.locator("#timerMode input:checked").inputValue();
  const minutes = popup.getByLabel("Countdown minutes");
  const storage = () => popup.evaluate(() => chrome.storage.local.get());
  const waitForStorage = expected => popup.waitForFunction(async expected =>
    JSON.stringify(await chrome.storage.local.get()) === JSON.stringify(expected), expected);
  const openPopup = async () => {
    await popup.goto(popupUrl);
    await popup.waitForFunction(() => !document.querySelector("input").disabled);
  };
  const assertResetDisabled = async disabled => {
    assert.equal(await reset.textContent(), "Reset");
    assert.equal(await reset.getAttribute("aria-disabled"), String(disabled));
    assert.equal(await reset.getAttribute("title"),
      disabled ? "All switches are at their defaults" : "Restore every switch. Timer mode and minutes stay.");
  };
  const changed = ["Difficulty and tags", "Extras below the problem", "Solutions", "Submissions"];
  const defaultOn = ["Start with starter code", "Auto-start timer"];
  const assertDefaults = async () => {
    assert.equal(await popup.getByRole("switch", { checked: true }).count(), 2);
    for (const name of defaultOn) assert.equal(await item(name).isChecked(), true);
  };
  try {
    await openPopup();
    await page.goto(origin + problem("reset"));
    await valueIs(page, "reset: Java template");
    // Every toggle starts at its default, so there is nothing to reset.
    assert.deepEqual(await storage(), Object.fromEntries(
      ["showDifficulty", "showAcceptedCount", "showAcceptanceRate", "showSupplement", "showSolutions", "showSubmissions"]
        .map(key => [key, false])));
    await assertDefaults();
    await assertResetDisabled(true);

    await mode("Countdown").check();
    await minutes.fill("7");
    await item("Difficulty and tags").check();
    await assertResetDisabled(false);
    await item("Difficulty and tags").uncheck();
    await assertResetDisabled(true);

    for (const name of changed) await item(name).check();
    for (const name of defaultOn) await item(name).uncheck();
    await assertResetDisabled(false);
    await waitForStorage({
      showDifficulty: true, showAcceptedCount: false, showAcceptanceRate: false, showSupplement: true,
      showSolutions: true, showSubmissions: true, autoStartTimer: false, timerMode: "countdown",
      countdownMinutes: 7, startWithStarterCode: false,
    });
    for (const selector of ["#difficulty", "#topics", "#solutions-tab", "#submissions-tab"]) {
      await assertVisible(page, selector, true);
    }

    const clicked = Date.now();
    await reset.click();
    assert.equal(await reset.textContent(), "Done");
    assert.equal(await reset.isEnabled(), true);
    await assertDefaults();
    assert.equal(await savedMode(), "countdown");
    assert.equal(await minutes.inputValue(), "7");
    // Reset removes the toggle keys and leaves the timer mode and duration alone.
    await waitForStorage({ timerMode: "countdown", countdownMinutes: 7 });
    for (const selector of ["#difficulty", "#topics", "#solutions-tab", "#submissions-tab"]) {
      await assertVisible(page, selector, false);
    }
    await assertHeaderCollapsed(page);
    await popup.waitForFunction(() => document.querySelector("#reset").textContent === "Reset");
    assert.ok(Date.now() - clicked >= 1500, "Done must show for 1.5 s");
    await assertResetDisabled(true);

    // The next visit uses the restored starter code and auto-start defaults with the kept countdown.
    await page.evaluate(path => window.enter(path, { language: "Java" }), problem("after-reset"));
    await valueIs(page, "after-reset: Java template");
    await page.waitForFunction(() => window.stopwatchEvents.some(([action, slug]) => action === "countdown" && slug === "after-reset"));
    assert.deepEqual((await page.evaluate(() => window.stopwatchEvents)).at(-1), ["countdown", "after-reset", [0, 7]]);

    await openPopup();
    await assertDefaults();
    await assertResetDisabled(true);
    assert.equal(await savedMode(), "countdown");
    assert.equal(await minutes.inputValue(), "7");
    await item("Solutions").check();
    await assertResetDisabled(false);
    await assertVisible(page, "#solutions-tab", true);
    await reset.focus();
    await popup.keyboard.press("Enter");
    assert.equal(await reset.textContent(), "Done");
    await assertVisible(page, "#solutions-tab", false);
    await waitForStorage({ timerMode: "countdown", countdownMinutes: 7 });
    await popup.waitForFunction(() => document.querySelector("#reset").getAttribute("aria-disabled") === "true");
    await assertDefaults();
  } finally {
    await popup.evaluate(() => chrome.storage.local.clear());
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
  await assertHeaderCollapsed(page);
  for (const id of ["outside", "prose", "submissions"]) await assertVisible(page, "#" + id, true);
  for (const id of ["constraints", "follow-up", "fixed-actions"]) await assertVisible(page, "#" + id, true);
  assert.equal(await page.locator("[data-supplement]:visible").count(), 0);
  assert.deepEqual(await page.evaluate(() => window.paintedSupplement), []);
  await timerAtLeast(page, 1);
  const readout = page.locator("#native-readout");
  await readout.click();
  const paused = await readout.textContent();
  await page.locator("#language").selectOption("Python3");
  await page.locator("#code").fill("my work");
  await page.evaluate(() => history.pushState(null, "", "/problems/one/solutions/?env=practice#example"));
  // Description can stay on screen beside another tab whose address the page then has.
  await assertVisible(page, "#accepted", false);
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
  await page.evaluate(path => window.enter(path, { mountDelay: 1200, headerDelay: 150, supplementDelay: 150 }), problem("two"));
  await assertVisible(page, "#difficulty", false);
  assert.equal(await readout.getAttribute("data-running"), "true");
  assert.deepEqual(await page.evaluate(() => window.stopwatchEvents), [["open", "one"], ["start", "one"]]);
  await valueIs(page, "two: Python3 template");
  await assertVisible(page, "#header-hint", false);
  await assertHeaderCollapsed(page);
  await assertVisible(page, "#hint-2", false);
  await assertVisible(page, "#details", false);
  await assertVisible(page, "#fixed-actions", true);
  assert.equal(await page.locator("#description .overflow-y-auto").evaluate(pane =>
    pane.getBoundingClientRect().bottom - pane.querySelector("[data-track-load]").getBoundingClientRect().bottom), 0);
  assert.deepEqual(await page.evaluate(() => window.paintedSupplement), []);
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
  await page.locator("#code").press("ControlOrMeta+a");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type(" typed early");
  await page.evaluate(() => window.addReset());
  await timerAtLeast(page, 1);
  assert.equal(await page.locator("#code").inputValue(), "saved draft typed early");
  assert.deepEqual(await page.evaluate(() => window.opens), ["one", "two"]);

  await page.evaluate(path => window.enter(path, { promptDelay: 700 }), problem("four"));
  await page.waitForFunction(() => window.opens.includes("four"));
  await page.locator("#code").press("ControlOrMeta+a");
  await page.keyboard.press("ArrowRight");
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
  await page.locator("#code").waitFor();
  await page.waitForTimeout(800);
  // Returning continues the attempt, so neither the code nor the clock is touched again.
  assert.equal(await page.evaluate(() => window.opens.filter(slug => slug === "one").length), 2);
  assert.equal(await page.evaluate(() => window.stopwatchEvents.filter(([action, slug]) => action === "start" && slug === "one").length), 2);

  await checkVisibilityPopup(browser, popupUrl, page, problem, host.endsWith(".cn"));
  await page.locator("#native-more").click();
  assert.equal(await page.locator("#stopwatch-setup").evaluate(dialog => getComputedStyle(dialog).opacity), "1");
  await checkCountdownPopup(browser, popupUrl, page, origin, problem);
  await checkStarterCodePopup(browser, popupUrl, page, origin, problem);
  await checkResetPopup(browser, popupUrl, page, origin, problem);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(host + " passed: native stopwatch and countdown, SPA re-entry, tab visibility, Run and Submit, popup persistence and reset, editor reset and input protection");
}

async function main() {
  await withExtension(async (browser, popupUrl) => {
    for (const host of ["leetcode.com", "leetcode.cn"]) await runHost(browser, host, popupUrl);
  });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
