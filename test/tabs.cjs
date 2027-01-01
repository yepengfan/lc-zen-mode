// Several tabs open at once: which attempt a second tab joins, and which attempt LeetCode's one clock belongs to.
const assert = require("node:assert/strict");
const { problemPage } = require("./attempt-page.cjs");
const { lockReleased, pageState, watchContest, withBackgroundTabs } = require("./harness.cjs");

// Longer than every delay in the content scripts, including the wait for a page that is just closing.
const settled = 1600;

async function runHost(browser, host, popupUrl) {
  const origin = "https://" + host;
  const url = slug => `${origin}/problems/${slug}/description/`;
  const errors = [];
  await browser.route(origin + "/**", route => route.fulfill(route.request().resourceType() === "document"
    ? { contentType: "text/html; charset=utf-8", body: problemPage(host.endsWith(".cn")) }
    : { contentType: "application/json", body: "{}" }));
  const popup = await browser.newPage();
  await popup.goto(popupUrl);
  // A page of the site without a problem, to see its locks.
  const watcher = await browser.newPage();
  await watcher.goto(origin + "/problemset/");
  const settings = values => popup.evaluate(values => chrome.storage.local.set(values), values);
  const countdown = { timerMode: "countdown", countdownMinutes: 1 };

  async function open(slug) {
    const page = await browser.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(url(slug));
    return page;
  }
  // Lets the popup page open empty tabs and loads a problem in each at once. Requests of a tab that Chrome
  // opens with an address would not reach the mock pages.
  async function openWith(create, slugs) {
    const pages = [];
    for (const slug of slugs) {
      const opened = browser.waitForEvent("page");
      await popup.evaluate(create);
      pages.push(await opened);
      pages.at(-1).slug = slug;
    }
    await Promise.all(pages.map(page => page.goto(url(page.slug))));
    return pages;
  }
  const inBackground = (...slugs) => openWith(() => chrome.tabs.create({ url: "about:blank", active: false }), slugs);
  const inWindows = (...slugs) => openWith(() => chrome.windows.create({ url: "about:blank" }), slugs);
  // Hidden pages draw no frames, so check on a timer.
  const until = (page, check, argument) => page.waitForFunction(check, argument, { polling: 50, timeout: 8000 });
  const started = (page, slug, mode = "stopwatch") => until(page, ([slug, mode]) =>
    window.events.some(([action, type, , at]) => action === "start" && type === mode && at === slug)
      && document.querySelector("#code").value === slug + " template", [slug, mode]);
  const state = page => page.evaluate(() => ({
    code: document.querySelector("#code").value,
    events: window.events.map(([action]) => action),
    solved: Boolean(document.querySelector("#solutions_tab").getClientRects().length),
    navigation: Boolean(document.querySelector("#problem-nav").getClientRects().length),
    ask: getComputedStyle(document.querySelector("#ask")).visibility === "visible",
  }));
  const seconds = page => page.locator("#readout").evaluate(readout =>
    readout.textContent.split(":").reduce((sum, part) => sum * 60 + Number(part), 0));
  const joined = async (page, code, message) => {
    await page.waitForTimeout(settled);
    assert.deepEqual(await state(page), { code, events: [], solved: false, navigation: false, ask: false }, message);
  };
  const locked = async (page, message) => {
    await page.waitForTimeout(settled);
    const { solved, navigation, ask } = await state(page);
    assert.deepEqual({ solved, navigation, ask }, { solved: false, navigation: false, ask: false }, message);
  };
  const unlocked = (page, message) => until(page, () => document.querySelector("#solutions_tab").getClientRects().length
    && document.querySelector("#problem-nav").getClientRects().length).catch(() => assert.fail(message));
  // Leaves two seconds of the countdown, for every tab.
  const nearlyDone = page => page.evaluate(() => {
    const clock = { ...JSON.parse(localStorage.getItem("clock")), since: Math.floor(Date.now() / 1000) - 58 };
    localStorage.setItem("clock", JSON.stringify(clock));
    dispatchEvent(new StorageEvent("storage", { key: "clock", newValue: JSON.stringify(clock) }));
  });
  const atZero = page => until(page, () => document.querySelector("#readout").textContent === "00:00:00");
  async function startByHand(page) {
    await page.bringToFront();
    await page.locator("#clock-reset").click();
    await page.locator("#clock-more").click();
    await page.locator("#clock-dialog [data-mode='timer']").click();
    await page.locator("#clock-dialog > button").click();
    await until(page, () => /^(?:Pause|暂停)$/.test(document.querySelector("#readout").getAttribute("aria-label")));
  }

  const checks = {
    async "a second tab joins an unfinished attempt, and both keep the code and the clock"() {
      const first = await open("joined");
      await started(first, "joined");
      await first.locator("#code").fill("my work");
      await until(first, () => document.querySelector("#readout").textContent >= "00:00:02");
      const before = await seconds(first);
      const second = await open("joined");
      await joined(second, "my work", "the second tab continues the attempt");
      assert.ok(await seconds(second) >= before, "the clock goes on");
      await first.bringToFront();
      await first.reload();
      await joined(first, "my work", "the first tab after a refresh");
      await second.bringToFront();
      await second.reload();
      await joined(second, "my work", "the second tab after a refresh");

      // It stays the same attempt for as long as one of its tabs is open.
      await first.close();
      const third = await open("joined");
      await joined(third, "my work", "a third tab after the first was closed");
      // Another problem in one tab leaves the other alone, and going back joins it again.
      await third.evaluate(() => window.enter("elsewhere"));
      await started(third, "elsewhere");
      await third.evaluate(() => window.enter("joined"));
      await third.waitForTimeout(settled);
      assert.equal(await third.locator("#code").inputValue(), "my work");
      assert.equal(await third.evaluate(() => window.events.some(([action, at]) => action === "code-reset" && at === "joined")), false);

      // The last tab is gone, so the problem starts over.
      await second.close();
      await third.close();
      await lockReleased(watcher, "joined");
      const next = await open("joined");
      await started(next, "joined");
      // Opened again in the only tab that has it, by its address, it starts over too.
      await next.locator("#code").fill("my work");
      await next.goto(url("joined"));
      await started(next, "joined");
      await next.close();
    },

    async "a solved attempt is not joined"() {
      const first = await open("finished");
      await started(first, "finished");
      await first.locator("#code").fill("my solution");
      await first.evaluate(() => window.submit("701", "accepted"));
      await unlocked(first, "an accepted submission unlocks");
      const second = await open("finished");
      await started(second, "finished");
      await locked(second, "a new attempt starts locked");
      await first.close();
      await second.close();
    },

    async "tabs opened at the same moment share one attempt"() {
      // Two windows, so that both are on screen.
      const pages = await inWindows("together", "together");
      for (const page of pages) assert.equal(await page.evaluate(() => document.visibilityState), "visible");
      await popup.waitForTimeout(settled + 1500);
      const events = await Promise.all(pages.map(async page => (await state(page)).events));
      // The check before left a clock running, which is reset once.
      assert.deepEqual(events.flat().sort(), ["clock-reset", "code-reset", "start"], "one tab sets the attempt up");
      for (const page of pages) await page.close();
    },

    async "tabs opened in the background wait until they are shown"() {
      const [one, two, other] = await inBackground("later", "later", "another");
      await popup.waitForTimeout(settled);
      for (const page of [one, two, other]) assert.deepEqual((await state(page)).events, []);
      await two.bringToFront();
      await started(two, "later");
      await two.locator("#code").fill("my work");
      await one.bringToFront();
      await one.waitForTimeout(settled);
      assert.deepEqual((await state(one)).events, [], "the tab shown second must not reset the code");
      await one.reload();
      await joined(one, "my work", "the tab shown second");
      await other.bringToFront();
      await started(other, "another");

      // Left before its code was in place, a tab gives way to one that gets further.
      await other.evaluate(() => localStorage.setItem("fixture.setupDelay", "1200"));
      const slow = await open("slow");
      await slow.waitForTimeout(400);
      await slow.evaluate(() => localStorage.removeItem("fixture.setupDelay"));
      const quick = await open("slow");
      await started(quick, "slow");
      await quick.locator("#code").fill("my work");
      await slow.bringToFront();
      await slow.waitForTimeout(settled);
      assert.deepEqual((await state(slow)).events, [], "the tab left early must not reset the code");
      // On its own again, a tab left early finishes its setup when it is shown.
      await other.evaluate(() => localStorage.setItem("fixture.setupDelay", "1200"));
      const early = await open("early");
      await early.waitForTimeout(400);
      await other.bringToFront();
      await other.evaluate(() => localStorage.removeItem("fixture.setupDelay"));
      await other.waitForTimeout(settled);
      assert.deepEqual((await state(early)).events, []);
      await early.bringToFront();
      await started(early, "early");
      for (const page of [one, two, other, slow, quick, early]) await page.close();
    },

    async "only a tab that is still there is joined"() {
      for (const how of ["closed", "crashed", "unloaded", "frozen"]) {
        const first = await open(how);
        await started(first, how);
        await first.locator("#code").fill("my work");
        const session = await browser.newCDPSession(first);
        if (how === "closed") await first.close();
        if (how === "crashed") {
          const crashed = first.waitForEvent("crash");
          session.send("Page.crash").catch(() => {});
          await crashed;
        }
        await popup.bringToFront();
        if (how === "frozen") await session.send("Page.setWebLifecycleState", { state: "frozen" });
        if (how === "unloaded") {
          // The tab opened last is the last one in the window.
          assert.equal(await popup.evaluate(async () =>
            (await chrome.tabs.discard((await chrome.tabs.query({ currentWindow: true })).at(-1).id))?.discarded), true);
        }
        if (how === "frozen") await popup.waitForTimeout(300);
        else await lockReleased(watcher, how);
        const second = await open(how);
        if (how === "frozen") await joined(second, "my work", "a tab put to sleep still counts");
        else await started(second, how);
        await second.close();
        if (how === "frozen") await first.close();
      }
    },

    async "a countdown unlocks only the problem that started it last"() {
      await settings(countdown);
      const first = await open("before");
      await started(first, "before", "timer");
      await first.locator("#code").fill("my work");
      await nearlyDone(first);
      const second = await open("after");
      await started(second, "after", "timer");
      assert.ok(await seconds(second) > 50, "the problem opened last starts the clock over");
      assert.ok(await seconds(first) > 50, "the clock is shared");

      // Going back to the first tab, or refreshing it, leaves the clock with the second.
      await first.bringToFront();
      await first.reload();
      await joined(first, "my work", "the first tab after losing the clock");
      await nearlyDone(second);
      await atZero(second);
      await unlocked(second, "its own countdown unlocks the second tab");
      await atZero(first);
      await locked(first, "the countdown of another tab");
      await first.reload();
      await locked(first, "the countdown of another tab after a refresh");
      assert.equal(await first.locator("#code").inputValue(), "my work");
      await first.evaluate(() => window.submit("702", "accepted"));
      await unlocked(first, "an accepted submission still unlocks the first tab");
      await first.close();
      await second.close();
    },

    async "a countdown unlocks every tab of its attempt and no other problem"() {
      await settings(countdown);
      const other = await open("bystander");
      await started(other, "bystander", "timer");
      const first = await open("shared");
      await started(first, "shared", "timer");
      const second = await open("shared");
      await joined(second, "shared template", "the second tab");
      await nearlyDone(first);
      await unlocked(first, "the tab that started the countdown");
      await unlocked(second, "the tab that joined it");
      await locked(other, "another problem");
      for (const page of [other, first, second]) await page.close();
    },

    async "a contest tab and a problem tab leave each other alone"() {
      await settings(countdown);
      const contest = await browser.newPage();
      contest.on("pageerror", error => errors.push(error.message));
      await watchContest(contest);
      await contest.goto(origin + "/contest/weekly-contest-480/problems/both/");
      await contest.locator("#code").fill("contest work");
      const before = await pageState(contest);
      const same = async message => assert.deepEqual(await pageState(contest), before, message);
      // The same problem outside the contest, and another one.
      for (const slug of ["both", "other"]) {
        const problem = await open(slug);
        await started(problem, slug, "timer");
        await same(slug + " was opened in another tab");
        await problem.locator("#code").fill("my work");
        await nearlyDone(problem);
        await unlocked(problem, "its countdown unlocks the problem");
        await contest.bringToFront();
        await contest.waitForTimeout(settled);
        await same("the countdown of another tab ended");
        await problem.close();
      }

      const problem = await open("unsolved");
      await started(problem, "unsolved", "timer");
      await problem.locator("#code").fill("my work");
      const { events } = await state(problem);
      await contest.bringToFront();
      await contest.evaluate(() => window.submit("703", "accepted"));
      await contest.reload();
      await contest.goto(origin + "/contest/weekly-contest-480/problems/next/");
      await contest.waitForTimeout(settled);
      assert.deepEqual((await pageState(contest)).trace, []);
      await problem.bringToFront();
      await locked(problem, "a submission in a contest tab");
      const after = await state(problem);
      assert.deepEqual([after.code, after.events], ["my work", events], "the contest tab leaves the code and the clock alone");
      assert.ok(await seconds(problem) > 40, "the countdown goes on");
      await contest.close();
      await problem.close();
    },

    async "a tab that goes on to a contest gives up its locks"() {
      const first = await open("held");
      await started(first, "held");
      const second = await open("held");
      // It is still finding out whether the first tab stays.
      await until(second, async () => (await navigator.locks.query()).held.some(({ name }) => name === "lc-zen-attempt/held/"));
      await second.evaluate(() => window.openContest("/contest/"));
      await second.waitForTimeout(100);
      assert.deepEqual((await pageState(second)).locks, []);
      await first.close();
      await second.close();
    },

    async "a countdown started by hand belongs to the tab it was started in"() {
      await settings({ ...countdown, autoStartTimer: false });
      const pages = [await open("left"), await open("right")];
      for (const page of pages) {
        await page.bringToFront();
        await until(page, () => window.events.length && document.querySelector("#code").value.endsWith(" template"));
      }
      const [left, right] = pages;
      await startByHand(right);
      await startByHand(left);
      await nearlyDone(left);
      await unlocked(left, "the tab it was started in last");
      await locked(right, "the other tab");
      for (const page of pages) await page.close();
    },
  };

  for (const [name, check] of Object.entries(checks)) {
    try {
      await check();
    } catch (error) {
      throw new Error(`${host}: ${name}`, { cause: error });
    }
    await popup.evaluate(() => chrome.storage.local.clear());
    console.log(`${host} ok - ${name}`);
  }
  assert.deepEqual(errors, []);
}

Promise.all(["leetcode.com", "leetcode.cn"].map(host =>
  withBackgroundTabs((browser, popupUrl) => runHost(browser, host, popupUrl)))).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
