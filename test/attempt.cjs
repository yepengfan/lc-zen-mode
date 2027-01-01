// Attempts end to end: what a refresh continues, what unlocks solutions, navigation, and AI, and the AI panel's space.
const assert = require("node:assert/strict");
const { problemPage } = require("./attempt-page.cjs");
const { lockReleased, pageState, watchContest, withExtension } = require("./harness.cjs");

const settled = 800; // Longer than every delay in the content scripts, for checks that nothing happens.
const buttonOf = name => `.flexlayout__tab_button:has(#${name}_tab)`;

async function runHost(browser, host, popupUrl) {
  const chinese = host.endsWith(".cn");
  const origin = "https://" + host;
  const url = slug => `${origin}/problems/${slug}/description/`;
  const errors = [];
  // The extension does not run on this site, so it shows the same pages without it.
  const plain = "https://example.com";
  for (const site of [origin, plain]) {
    await browser.route(site + "/**", route => route.fulfill(route.request().resourceType() === "document"
      ? { contentType: "text/html; charset=utf-8", body: /\/(?:problems|contest)\//.test(route.request().url()) ? problemPage(chinese) : "<!doctype html>List" }
      : { contentType: "application/json", body: "{}" }));
  }
  const popup = await browser.newPage();
  await popup.goto(popupUrl);
  const settings = values => popup.evaluate(values => chrome.storage.local.set(values), values);

  async function open(slug) {
    const page = await browser.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(url(slug));
    return page;
  }
  const code = page => page.locator("#code");
  const seconds = page => page.locator("#readout").evaluate(readout =>
    readout.textContent.split(":").reduce((sum, part) => sum * 60 + Number(part), 0));
  const events = page => page.evaluate(() => window.events);
  const started = (page, slug, mode = "stopwatch", minutes = 1) => page.waitForFunction(([slug, mode, minutes]) =>
    window.events.some(event => JSON.stringify(event) === JSON.stringify(["start", mode, minutes, slug]))
      && document.querySelector("#code")?.value === slug + " template", [slug, mode, minutes], { timeout: 8000 });
  const visible = (page, selector, expected, message) =>
    page.locator(selector).first().waitFor({ state: expected ? "visible" : "hidden", timeout: 3000 })
      .catch(() => assert.fail(`${selector} should be ${expected ? "visible" : "hidden"}: ${message}`));
  const topBar = ["#problem-nav", "#logo-divider", "#ask"];
  // Every selector that fades in when an attempt is solved, with how often it did.
  const watchFades = page => page.evaluate(() => {
    window.fades = [];
    const sample = () => {
      for (const animation of document.getAnimations()) {
        if (animation.seen) continue;
        animation.seen = true;
        window.fades.push(animation.effect.target.id || animation.effect.target.className || animation.effect.target.dataset.key);
      }
      requestAnimationFrame(sample);
    };
    sample();
  });
  const fades = page => page.evaluate(() => window.fades);
  // The names of selectors that were on screen in any frame, from the first one of every page.
  const watchFrames = (page, watched) => page.addInitScript(watched => {
    window.seen = new Set();
    const sample = () => {
      for (const [name, selector] of Object.entries(watched)) {
        for (const element of document.querySelectorAll(selector)) {
          if (element.getClientRects().length && getComputedStyle(element).visibility === "visible") window.seen.add(`${name} ${element.id}`);
        }
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, watched);
  const seen = page => page.evaluate(() => [...window.seen]);
  const solutionTabs = [...(chinese ? [] : ["editorial"]), "solutions"].map(buttonOf);
  async function assertSolved(page, solved, message) {
    for (const selector of [...topBar, ...solutionTabs]) await visible(page, selector, solved, message);
    // Submissions follow only their own switch, and the rest of the top bar always stays.
    await visible(page, buttonOf("submissions"), false, message);
    for (const selector of ["nav a", "#run", "#submit", "#note", "#clock"]) await visible(page, selector, true, message);
  }
  async function finishCountdown(page) {
    // Skip most of the minute. The page restores its saved clock when it loads.
    await page.addInitScript(() => {
      if (localStorage.getItem("fixture.skip") !== "1") return;
      localStorage.removeItem("fixture.skip");
      localStorage.setItem("clock", JSON.stringify({ ...JSON.parse(localStorage.getItem("clock")), since: undefined, elapsed: 58 }));
    });
    await page.evaluate(() => localStorage.setItem("fixture.skip", "1"));
    await page.reload();
  }

  const contestProblem = "/contest/weekly-contest-480/problems/";
  const everySwitchOn = { showDifficulty: true, showAcceptedCount: true, showAcceptanceRate: true, showSupplement: true,
    showSolutions: true, showSubmissions: true, showNavigation: true };
  const savedByExtension = page => page.evaluate(() => [localStorage.getItem("lc-zen-clock"), sessionStorage.getItem("lc-zen-attempt")]);
  // Does the same on both sites and compares. The site without the extension needs no time to settle.
  async function sameOnBoth(pages, message) {
    await pages[0].waitForTimeout(settled);
    const [page, expected] = await Promise.all(pages.map(pageState));
    assert.deepEqual(page.trace, [], `${message}: no trace of the extension`);
    assert.deepEqual(page, expected, `${message}: the same as without the extension`);
    assert.deepEqual(page.locks, [], `${message}: no lock`);
  }

  const checks = {
    async "contest pages are the same as without the extension"() {
      for (const values of [{}, { ...everySwitchOn, timerMode: "countdown" }]) {
        await settings(values);
        // A virtual contest has the same addresses as the contest it repeats.
        await Promise.all(["/contest/", "/contest/weekly-contest-480/", "/contest/biweekly-contest-199/", "/contest/weekly-contest-480/ranking/",
          "/contest/globalranking/", contestProblem + "direct/", contestProblem + "listed/submissions/",
          "/contest/biweekly-contest-199/problems/described/description/"].map(async address => {
          const pages = [await browser.newPage(), await browser.newPage()];
          const both = act => Promise.all(pages.map(act));
          await both(watchContest);
          await Promise.all(pages.map((page, index) => page.goto([origin, plain][index] + address)));
          const saved = await savedByExtension(pages[0]);
          await sameOnBoth(pages, address);
          if (address.includes("/problems/")) {
            await both(page => code(page).fill("contest work"));
            await both(page => page.evaluate(() => window.submit("801", "accepted")));
            await sameOnBoth(pages, address + " after an accepted submission");
            assert.equal(await code(pages[0]).inputValue(), "contest work");
          }
          await both(page => page.reload());
          await sameOnBoth(pages, address + " after a refresh");
          assert.deepEqual(await savedByExtension(pages[0]), saved, address + ": nothing saved");
          await both(page => page.close());
        }));
      }
      await popup.evaluate(() => chrome.storage.local.clear());
    },

    async "a contest entered from a problem in the page is left alone, and the problem continues afterwards"() {
      const pages = [await browser.newPage(), await browser.newPage()];
      const [page] = pages;
      const both = act => Promise.all(pages.map(act));
      await both(watchContest);
      await Promise.all(pages.map((page, index) => page.goto([origin, plain][index] + "/problems/before/description/")));
      await started(page, "before");
      await both(page => code(page).fill("my work"));
      await both(page => page.locator("#ask").evaluate(ask => ask.click()));
      await page.locator("[data-lc-zen-grow]").waitFor();
      await page.waitForFunction(() => document.querySelector("#readout").textContent >= "00:00:01");
      const before = await seconds(page);
      const saved = await savedByExtension(page);
      // LeetCode changes the address first. The problem stays on screen until it has loaded the contest.
      await both(page => page.evaluate(() => localStorage.setItem("fixture.swapDelay", "300")));
      for (const address of ["/contest/", contestProblem + "entered/"]) {
        await both(page => page.evaluate(address => {
          window.events.length = 0;
          window.openContest(address);
        }, address));
        assert.equal(await page.evaluate(() => document.querySelectorAll("[data-lc-zen-hidden], [data-lc-zen-ai], [data-lc-zen-grow], html[data-lc-zen-problem]").length), 0);
        await page.waitForFunction(() => !document.querySelector("#clock"));
        // Styles the extension leaves without effect go with the problem.
        await both(page => page.evaluate(() => { window.contestTrace.length = 0; }));
        await sameOnBoth(pages, address + " entered in the page");
        await settings({ showSolutions: true, showSubmissions: true, showNavigation: true, autoStartTimer: false });
        await settings({ showSolutions: false, showSubmissions: false, showNavigation: false, autoStartTimer: true });
        await sameOnBoth(pages, address + " after the switches changed");
      }
      await both(page => code(page).fill("contest work"));
      await both(page => page.evaluate(() => window.submit("802", "accepted")));
      await sameOnBoth(pages, "a contest problem after an accepted submission");
      assert.deepEqual(await savedByExtension(page), saved, "nothing saved");

      // Back to the problem, which continues unsolved, and forward to the contest again.
      await page.evaluate(() => { window.events.length = 0; });
      await page.evaluate(() => history.go(-2));
      await page.locator("#clock").waitFor();
      await page.waitForTimeout(settled);
      assert.equal(await code(page).inputValue(), "my work");
      assert.ok(await seconds(page) >= before);
      assert.deepEqual(await events(page), [], "neither the code nor the clock is touched");
      await assertSolved(page, false, "the problem after a contest");
      await pages[1].evaluate(() => history.go(-2));
      await pages[1].locator("#clock").waitFor();
      await both(page => page.evaluate(() => { window.events.length = 0; history.go(2); }));
      await both(page => page.waitForFunction(() => location.pathname.startsWith("/contest/") && !document.querySelector("#clock")));
      await both(page => page.evaluate(() => { window.contestTrace.length = 0; }));
      await sameOnBoth(pages, "a contest problem after Forward");
      assert.equal(await code(page).inputValue(), "contest work");

      // Another problem from there starts a new attempt as usual.
      await page.evaluate(() => window.enter("after"));
      await started(page, "after");
      await assertSolved(page, false, "a new problem after a contest");
      await page.evaluate(() => { for (const name of ["fixture.swapDelay", "layout"]) localStorage.removeItem(name); });
      await both(page => page.close());
    },

    async "a contest entered while a problem is being set up shows none of it"() {
      await settings({ timerMode: "countdown", countdownMinutes: 5 });
      const page = await browser.newPage();
      await watchContest(page);
      await page.goto(origin + "/contest/");
      await page.evaluate(() => {
        localStorage.setItem("fixture.swapDelay", "600");
        new MutationObserver((records, observer) => {
          if (!document.querySelector("#clock-dialog")) return;
          observer.disconnect();
          window.openContest("/contest/");
        }).observe(document.body, { childList: true });
        window.enter("left");
      });
      await page.waitForFunction(() => location.pathname === "/contest/" && document.querySelector("#clock"));
      await page.waitForFunction(() => !document.querySelector("#clock"));
      assert.equal(await page.evaluate(() => window.contestDialogs), 0, "the clock's menu must not appear");
      await page.waitForTimeout(settled);
      assert.equal(await page.locator("[role='dialog']").count(), 0);
      assert.equal((await events(page)).some(([action]) => action === "start"), false, "the clock must not start");
      await page.goBack();
      await started(page, "left", "timer", 5);
      await page.evaluate(() => localStorage.removeItem("fixture.swapDelay"));
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },

    async "a refresh continues the attempt, and another problem or a new visit starts one"() {
      const page = await open("one");
      await started(page, "one");
      await code(page).fill("my work");
      await page.waitForFunction(() => document.querySelector("#readout").textContent >= "00:00:02");
      const before = await seconds(page);
      await page.reload();
      await page.waitForTimeout(settled);
      assert.equal(await code(page).inputValue(), "my work");
      assert.ok(await seconds(page) >= before);
      assert.deepEqual(await events(page), [], "a refresh must not touch the code or the clock");
      assert.match(await page.locator("#readout").getAttribute("aria-label"), /^(?:Pause|暂停)$/);

      // A paused clock stays paused, also after a second refresh.
      await page.locator("#readout").click();
      const paused = await page.locator("#readout").textContent();
      for (let refresh = 0; refresh < 2; refresh += 1) {
        await page.reload();
        await page.waitForTimeout(settled);
        assert.equal(await page.locator("#readout").textContent(), paused);
        assert.match(await page.locator("#readout").getAttribute("aria-label"), /^(?:Resume|继续)$/);
        assert.equal(await code(page).inputValue(), "my work");
        assert.deepEqual(await events(page), []);
      }

      // Another problem and back, within the page and through full page loads.
      await page.evaluate(() => window.enter("two"));
      await started(page, "two");
      await code(page).fill("other work");
      await page.evaluate(() => window.enter("one"));
      await started(page, "one");
      await code(page).fill("my work");
      await page.goto(url("two"));
      await started(page, "two");
      await page.goBack();
      await started(page, "one");

      // Opened again from the problem list, also after that page was refreshed.
      await code(page).fill("my work");
      await page.goto(origin + "/problemset/");
      await page.reload();
      await page.goto(url("one"));
      await started(page, "one");

      // The same address in a new tab.
      await code(page).fill("my work");
      await page.close();
      const reopened = await browser.newPage();
      await reopened.goto(origin + "/problemset/");
      await lockReleased(reopened, "one");
      await reopened.goto(url("one"));
      await started(reopened, "one");
      await reopened.close();
    },

    async "a refresh before setup completes finishes the setup"() {
      const page = await open("early");
      await started(page, "early");
      await page.evaluate(() => localStorage.setItem("fixture.setupDelay", "1500"));
      await page.evaluate(() => localStorage.setItem("draft.slow", "old draft"));
      await page.goto(url("slow"));
      await page.waitForTimeout(300);
      assert.deepEqual(await events(page), []);
      await page.reload();
      await started(page, "slow");
      assert.equal((await events(page)).filter(([action]) => action === "code-reset").length, 1);

      // Typing before the starter code arrives keeps that text, and the refresh still starts the clock.
      await page.goto(url("typed"));
      await code(page).press("End");
      await page.keyboard.type(" kept");
      const typed = await code(page).inputValue();
      await page.reload();
      await page.waitForFunction(() => window.events.some(([action]) => action === "start"));
      assert.equal(await code(page).inputValue(), typed);
      assert.equal((await events(page)).some(([action]) => action === "code-reset"), false);
      await page.evaluate(() => localStorage.removeItem("fixture.setupDelay"));
      await page.close();
    },

    async "timer and starter code settings changed during an attempt wait for the next one"() {
      await settings({ autoStartTimer: false, startWithStarterCode: false });
      const page = await open("manual");
      await page.waitForTimeout(settled);
      await settings({ autoStartTimer: true, startWithStarterCode: true, timerMode: "countdown", countdownMinutes: 3 });
      await page.reload();
      await page.waitForTimeout(settled);
      assert.deepEqual(await events(page), []);
      assert.equal(await code(page).inputValue(), "old draft");
      await page.evaluate(() => window.enter("next"));
      await started(page, "next", "timer", 3);
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },

    async "only a submission accepted in this attempt unlocks"() {
      const page = await open("solve");
      await started(page, "solve");
      await assertSolved(page, false, "at the start");
      const stillHidden = async message => {
        await page.waitForTimeout(settled);
        await assertSolved(page, false, message);
      };
      await page.evaluate(() => window.run());
      await stillHidden("after Run");
      await page.evaluate(() => window.openSubmission("90", "accepted"));
      await stillHidden("after opening an old Accepted submission");
      await page.evaluate(() => window.openSubmission("91", "accepted", true));
      await stillHidden("after an old submission was checked again");
      await page.evaluate(() => window.submit("101", "wrong"));
      await stillHidden("after a wrong answer");
      await page.evaluate(() => window.openSubmission("90", "accepted"));
      await stillHidden("after opening an old Accepted submission following a wrong answer");
      await page.reload();
      await stillHidden("after a refresh on an old Accepted submission");

      await watchFades(page);
      const submitLeft = await page.locator("#submit").evaluate(button => button.getBoundingClientRect().left);
      // Record where the result tab is, and whether solution tabs are missing, in every frame that shows the result.
      await page.evaluate(() => {
        window.frames = [];
        const sample = () => {
          const tab = document.querySelector(".flexlayout__tab_button:has(#submission-detail_tab)");
          if (tab) window.frames.push([tab.getBoundingClientRect().left, Boolean(document.querySelector("[data-e2e-locator='submission-result']"))
            === Boolean(document.querySelector("#solutions_tab").getClientRects().length)]);
          requestAnimationFrame(sample);
        };
        document.querySelector("#description_tab").dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        document.dispatchEvent(new MouseEvent("mouseup"));
        window.closeSubmission();
        sample();
      });
      await page.evaluate(() => window.submit("102", "accepted"));
      await assertSolved(page, true, "after an Accepted submission");
      await page.waitForTimeout(400);
      const frames = await page.evaluate(() => window.frames);
      assert.equal(new Set(frames.map(([left]) => left)).size, 1, "the result tab must not move when solution tabs return");
      assert.ok(frames.every(([, together]) => together), "solution tabs return in the frame that shows Accepted");
      assert.equal(await page.locator("#submit").evaluate(button => button.getBoundingClientRect().left), submitLeft, "Submit must not move");
      const faded = await fades(page);
      assert.equal(faded.length, chinese ? 3 : 4, `navigation, AI, and each solution tab fade once: ${faded}`);
      assert.match(page.url(), /\/submissions\/102\/$/);
      assert.match(await page.locator(buttonOf("submission-detail")).getAttribute("class"), /--selected/, "unlocking must not switch tabs");
      await page.reload();
      await watchFades(page);
      await assertSolved(page, true, "after a refresh of a solved attempt");
      await page.waitForTimeout(300);
      assert.deepEqual(await fades(page), [], "a refresh must not fade");
      await page.evaluate(() => window.submit("103", "wrong"));
      await page.waitForTimeout(settled);
      await assertSolved(page, true, "after a later wrong answer");
      await page.evaluate(() => window.enter("unsolved"));
      await assertSolved(page, false, "on the next problem");

      // A refresh while the submission is judged still recognizes its result.
      await started(page, "unsolved");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await watchFades(page);
      await page.evaluate(() => window.submit("105", "accepted"));
      await assertSolved(page, true, "with reduced motion");
      await page.waitForTimeout(300);
      assert.deepEqual(await fades(page), [], "reduced motion must not fade");
      await page.evaluate(() => window.enter("judging"));
      await started(page, "judging");
      await page.evaluate(() => { window.submit("104", "accepted"); });
      await page.waitForURL(/\/submissions\/104\/$/);
      await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("lc-zen-attempt")).submissions.includes("104"));
      await page.reload();
      await assertSolved(page, true, "after a refresh during judging");
      await page.close();
    },

    async "a countdown that reaches zero unlocks"() {
      await settings({ timerMode: "countdown", countdownMinutes: 1 });
      const page = await open("timed");
      await started(page, "timed", "timer");
      await code(page).fill("almost");
      await finishCountdown(page);
      await assertSolved(page, false, "while the countdown runs");
      await page.locator("#clock-dialog[data-notice]").waitFor();
      await assertSolved(page, true, "at zero");
      assert.equal(await code(page).inputValue(), "almost");
      await page.reload();
      await page.waitForTimeout(settled);
      await assertSolved(page, true, "after a refresh at zero");
      assert.equal(await page.locator("#readout").textContent(), "00:00:00");
      assert.deepEqual(await events(page), []);
      assert.equal(await code(page).inputValue(), "almost");

      // The finished clock and its notice must not leak into the next problem.
      await page.evaluate(() => window.enter("after-zero"));
      await started(page, "after-zero", "timer");
      await assertSolved(page, false, "on the problem after a finished countdown");
      assert.ok(await seconds(page) > 50);
      assert.equal(await page.locator("#clock-dialog").count(), 0);

      // With auto-start off, an old finished clock on screen is not this attempt's countdown.
      await finishCountdown(page);
      await page.locator("#clock-dialog[data-notice]").waitFor();
      await settings({ autoStartTimer: false });
      await page.evaluate(() => window.enter("stale-clock"));
      await page.waitForFunction(() => document.querySelector("#code").value === "stale-clock template");
      await page.waitForTimeout(settled);
      assert.equal(await page.locator("#readout").textContent(), "00:00:00");
      await assertSolved(page, false, "with an old finished clock");

      // Neither is one still running from the problem before, also after a refresh or a pause.
      await page.locator("#clock-reset").click();
      const startCountdown = async () => {
        // The page keeps showing its notice for a moment after it was closed.
        await page.waitForTimeout(400);
        await page.locator("#clock-more").click();
        await page.locator("#clock-dialog [data-mode='timer']").click();
        await page.locator("#clock-dialog > button").click();
        await page.waitForFunction(() => /^(?:Pause|暂停)$/.test(document.querySelector("#readout").getAttribute("aria-label")));
      };
      await startCountdown();
      await page.evaluate(() => window.enter("leftover-clock"));
      await page.waitForFunction(() => document.querySelector("#code").value === "leftover-clock template");
      await page.waitForTimeout(settled);
      await page.locator("#readout").click();
      await page.locator("#readout").click();
      await finishCountdown(page);
      await page.locator("#clock-dialog[data-notice]").waitFor();
      await page.waitForTimeout(settled);
      await assertSolved(page, false, "with a countdown left running from another problem");

      // One started by hand in this attempt is.
      await page.locator("#clock-dialog button").click();
      await page.locator("#clock-reset").click();
      await startCountdown();
      await finishCountdown(page);
      await page.locator("#clock-dialog[data-notice]").waitFor();
      await assertSolved(page, true, "at zero of a countdown started by hand");
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },

    async "the navigation switch works live, independently, and with Reset"() {
      const page = await open("switch");
      await started(page, "switch");
      await popup.reload();
      const navigation = popup.getByRole("switch", { name: "Navigation and AI" });
      await popup.waitForFunction(() => !document.querySelector("#showNavigation").disabled);
      assert.equal(await navigation.isChecked(), false);
      await watchFades(page);
      await navigation.check();
      for (const selector of topBar) await visible(page, selector, true, "with the switch on");
      for (const selector of solutionTabs) await visible(page, selector, false, "with only navigation on");
      await page.waitForTimeout(300);
      assert.deepEqual(await fades(page), [], "a switch must not fade");
      await popup.getByRole("switch", { name: "Solutions" }).check();
      for (const selector of solutionTabs) await visible(page, selector, true, "with Show Solutions on");
      await navigation.uncheck();
      for (const selector of topBar) await visible(page, selector, false, "with the switch off");
      for (const selector of solutionTabs) await visible(page, selector, true, "with only Show Solutions on");
      await navigation.check();
      await page.reload();
      for (const selector of topBar) await visible(page, selector, true, "after a refresh");
      await popup.locator("#reset").click();
      assert.equal(await navigation.isChecked(), false);
      await assertSolved(page, false, "after Reset");
      assert.deepEqual(await popup.evaluate(() => chrome.storage.local.get()), {});
      await page.close();
    },

    async "problem navigation of a study plan is hidden"() {
      const page = await browser.newPage();
      await watchFrames(page, { navigation: "#problem-nav, #plan, [data-e2e-locator='nav-next']" });
      await page.goto(url("plan") + "?envType=study-plan-v2&envId=top-interview-150");
      await started(page, "plan");
      assert.deepEqual(await seen(page), [], "it must not flash");
      await assertSolved(page, false, "in a study plan");
      await settings({ showNavigation: true });
      await visible(page, "#plan", true, "with the switch on");
      await settings({ showNavigation: false });
      await visible(page, "#plan", false, "with the switch off");
      await page.evaluate(() => window.submit("301", "accepted"));
      await visible(page, "#plan", true, "once solved");
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },

    async "a hidden tab opened by its address shows Description"() {
      const spoilers = "#editorial-content, #solutions-content, #solution-post-content, #submissions-content";
      const names = [...(chinese ? [] : ["editorial"]), "solutions", "submissions"];
      const opened = async path => {
        const page = await browser.newPage();
        await watchFrames(page, { content: spoilers });
        await page.goto(`${origin}/problems/link/${path}`);
        return page;
      };
      const assertDescription = async (page, message) => {
        await visible(page, "#description-content", true, message);
        await page.waitForURL(url("link"));
        await visible(page, buttonOf("description") + ".flexlayout__tab_button--selected", true, message);
        await visible(page, "#editor", true, message);
        await page.waitForTimeout(settled);
        assert.deepEqual(await seen(page), [], `no flash: ${message}`);
      };
      for (const path of [...names, "solutions/12/a-post"]) {
        const page = await opened(path + "/");
        await assertDescription(page, path);
        await page.reload();
        await assertDescription(page, path + " after a refresh");
        await page.close();
      }

      // A page that does not respond to clicks yet, and a post that LeetCode opens over the code.
      let page = await opened("description/");
      await page.evaluate(() => localStorage.setItem("fixture.respondsAfter", "900"));
      await page.goto(`${origin}/problems/link/solutions/`);
      await assertDescription(page, "while the page loads");
      await page.evaluate(() => {
        localStorage.removeItem("fixture.respondsAfter");
        localStorage.setItem("fixture.ownTab", "1");
      });
      await page.goto(`${origin}/problems/link/solutions/12/a-post/`);
      await page.locator("#solution-post_tab").waitFor({ state: "attached" });
      await assertDescription(page, "a post in its own tab");
      await visible(page, buttonOf("solution-post"), false, "a post in its own tab");
      await page.evaluate(() => localStorage.removeItem("fixture.ownTab"));
      await page.close();

      // With its own switch on, a link works normally, until the switch is turned off.
      for (const name of names) {
        const key = name === "submissions" ? "showSubmissions" : "showSolutions";
        await settings({ showSolutions: false, showSubmissions: false, [key]: true });
        page = await opened(name + "/");
        await visible(page, `#${name}-content`, true, "with the switch on");
        await page.waitForTimeout(settled);
        assert.match(page.url(), new RegExp(`/${name}/$`));
        // The other switch does not matter.
        const other = key === "showSolutions" ? "showSubmissions" : "showSolutions";
        await settings({ [other]: true });
        await settings({ [other]: false });
        await page.waitForTimeout(settled);
        await visible(page, `#${name}-content`, true, "after the other switch changed");
        await settings({ [key]: false });
        await visible(page, "#description-content", true, "switched off while reading " + name);
        await visible(page, `#${name}-content`, false, "switched off while reading " + name);
        await page.waitForURL(url("link"));
        await page.close();
      }

      // Without a neighbor in its pane the content stays hidden, and nothing keeps selecting tabs.
      page = await opened("description/");
      await page.evaluate(() => {
        window.setLayout({ children: [{ weight: 30, tabs: ["description"], selected: 0 }, { weight: 30, tabs: ["solutions", "submissions"], selected: 0 }, { weight: 40, tabs: ["code", "testcase", "result"], selected: 0 }] });
        window.presses = 0;
        document.addEventListener("mousedown", () => { window.presses += 1; }, true);
      });
      await page.waitForTimeout(1200);
      await visible(page, "#solutions-content", false, "alone in its pane");
      assert.equal(await page.evaluate(() => window.presses), 0);
      await page.evaluate(() => window.setLayout(window.defaultLayout));

      // Once solved, the tabs and their addresses work.
      await page.evaluate(() => window.submit("302", "accepted"));
      await assertSolved(page, true, "after a redirect");
      await page.evaluate(() => window.closeSubmission());
      await page.goto(`${origin}/problems/unsolved-link/description/`);
      await page.evaluate(() => window.submit("303", "accepted"));
      await assertSolved(page, true, "before reading solutions");
      await page.evaluate(() => { history.replaceState(null, "", "/problems/unsolved-link/solutions/"); });
      await page.reload();
      await visible(page, "#solutions-content", true, "solved");
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },

    async "the result of a submission stays on screen"() {
      const page = await open("result");
      await started(page, "result");
      const assertResult = async (id, message) => {
        await visible(page, "#submission-detail-content", true, message);
        await page.waitForTimeout(settled);
        await visible(page, "#submission-detail-content", true, message);
        assert.match(page.url(), new RegExp(`/submissions/${id}/$`), message);
      };
      await page.evaluate(() => window.run());
      await visible(page, "#result-content", true, "after Run");
      await page.waitForTimeout(settled);
      await visible(page, "#result-content", true, "after Run");
      await page.evaluate(() => window.submit("401", "wrong"));
      await assertResult("401", "after Submit");
      for (const values of [{ showSubmissions: true }, { showSubmissions: false }, { showSolutions: true }, { showSolutions: false }]) {
        await settings(values);
        await assertResult("401", "after a switch changed: " + JSON.stringify(values));
      }
      // After a refresh the result is beside the code, and the hidden list gives way to the statement.
      await page.reload();
      await assertResult("401", "after a refresh");
      await visible(page, "#description-content", true, "after a refresh");
      await visible(page, "#submissions-content", false, "after a refresh");

      // The same while it is judged, and the result still counts.
      await page.evaluate(() => { window.submit("402", "accepted"); });
      await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("lc-zen-attempt")).submissions.includes("402"));
      await page.reload();
      await assertResult("402", "after a refresh during judging");
      await assertSolved(page, true, "after a refresh during judging");
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },

    async "hiding an open AI panel leaves no gap and keeps the saved layout and chat"() {
      const page = await open("panel");
      await started(page, "panel");
      const frame = { width: 1200, height: 600 };
      const panes = () => page.evaluate(() => {
        const { x, y } = document.querySelector("#qd-content").getBoundingClientRect();
        return [...document.querySelectorAll(".flexlayout__layout > *")].filter(pane => pane.getClientRects().length).map(pane => {
          const box = pane.getBoundingClientRect();
          return { key: pane.dataset.key, left: box.x - x, top: box.y - y, width: box.width, height: box.height };
        });
      });
      const layout = () => page.evaluate(() => localStorage.getItem("layout"));
      async function assertCovered(expected, message, size = frame) {
        await visible(page, "#ai-agent-content", false, message);
        // Panes and dividers must tile the visible frame exactly, and each pane's content must fill it.
        await page.waitForFunction(([expected, size]) => {
          const { x, y } = document.querySelector("#qd-content").getBoundingClientRect();
          const boxes = [...document.querySelectorAll(".flexlayout__layout > *")].filter(pane => pane.getClientRects().length)
            .map(pane => ({ key: pane.dataset.key, box: pane.getBoundingClientRect() }));
          const outer = boxes.filter(({ key }) => !key.startsWith("content:"));
          const covered = outer.reduce((sum, { box }) => sum + box.width * box.height, 0);
          const inside = outer.every(({ box }) => box.left - x > -1 && box.top - y > -1
            && box.right - x < size.width + 1 && box.bottom - y < size.height + 1);
          const filled = boxes.filter(({ key }) => key.startsWith("tabset:")).every(({ box: tabset }) =>
            boxes.some(({ key, box }) => key.startsWith("content:") && Math.abs(box.left - tabset.left) < 1 && Math.abs(box.top - tabset.top - 36) < 1
              && Math.abs(box.width - tabset.width) < 1 && Math.abs(box.bottom - tabset.bottom) < 1));
          const names = outer.filter(({ key }) => key.startsWith("tabset:")).length;
          return names === expected && inside && filled && Math.abs(covered - size.width * size.height) < 1500;
        }, [expected, size], { timeout: 3000 }).catch(async () => assert.fail(`${message}: ${JSON.stringify(await panes())}`));
        await visible(page, "#ai-agent_tab", false, message);
      }
      const show = value => settings({ showNavigation: value });

      // Opened in its usual place on the right, then hidden, dragged, resized, and refreshed.
      await show(true);
      await page.locator("#ask").click();
      await page.locator("#chat").fill("my question");
      assert.equal((await panes()).filter(({ key }) => key.startsWith("tabset:")).length, 4, "the panel opens as its own pane");
      const saved = await layout();
      await show(false);
      await assertCovered(3, "panel on the right");
      const [description, editor] = ["tabset:description", "tabset:code"].map(key => pane => pane.key.startsWith(key));
      const halves = await panes();
      assert.ok(Math.abs(halves.find(description).width - halves.find(editor).width) < 1, "equal panes stay equal");
      assert.equal(await layout(), saved);

      const divider = halves.find(({ key, height }) => key.startsWith("splitter:") && height === frame.height);
      const { x, y } = await page.locator("#qd-content").boundingBox();
      await page.mouse.move(x + divider.left + 4, y + 300);
      await page.mouse.down();
      await page.mouse.move(x + divider.left - 146, y + 300, { steps: 4 });
      await page.mouse.up();
      await assertCovered(3, "after dragging the divider");
      const dragged = await panes();
      assert.ok(Math.abs(halves.find(description).width - dragged.find(description).width - 150) < 2, "the divider follows the pointer");
      assert.equal(JSON.parse(await layout()).children[2].weight, JSON.parse(saved).children[2].weight);

      await page.evaluate(() => { document.querySelector("#qd-content").style.width = "900px"; });
      await assertCovered(3, "in a narrower window", { width: 900, height: 600 });
      const beforeRefresh = await layout();
      await page.reload();
      await assertCovered(3, "after a refresh");
      assert.equal(await layout(), beforeRefresh);
      await page.evaluate(() => window.submit("201", "accepted"));
      await page.locator("#ai-agent-content").waitFor({ state: "visible" });
      assert.equal((await panes()).filter(({ key }) => key.startsWith("tabset:")).length, 4, "the panel returns once solved");

      await page.evaluate(() => window.enter("placements"));
      await started(page, "placements");
      const left = { weight: 40, tabs: ["description", "solutions", "submissions"], selected: 0 };
      const right = [{ weight: 60, tabs: ["code"], selected: 0 }, { weight: 30, tabs: ["testcase", "result"], selected: 0 }];
      const ai = { weight: 30, tabs: ["ai-agent"], selected: 0 };
      for (const [message, children, expected] of [
        ["on the left", [ai, left, { weight: 50, children: right }], 3],
        ["in the middle", [left, ai, { weight: 50, children: right }], 3],
        ["below the code", [left, { weight: 50, children: [...right, ai] }], 3],
        ["above the code", [left, { weight: 50, children: [ai, ...right] }], 3],
        ["between the code and the tests", [left, { weight: 50, children: [right[0], ai, right[1]] }], 3],
        ["beside the description in its own row", [{ weight: 40, children: [left, ai] }, { weight: 50, children: right }], 3],
      ]) {
        await show(true);
        await page.evaluate(children => window.setLayout({ children }), structuredClone(children));
        await page.locator("#chat").fill("chat " + message);
        const before = await panes();
        const savedLayout = await layout();
        await show(false);
        await assertCovered(expected, "panel " + message);
        await show(true);
        await page.waitForFunction(count => [...document.querySelectorAll(".flexlayout__layout > *")]
          .filter(pane => pane.getClientRects().length).length === count, before.length);
        assert.deepEqual(await panes(), before, "the native layout returns with the panel " + message);
        assert.equal(await layout(), savedLayout);
        assert.equal(await page.locator("#chat").inputValue(), "chat " + message);
      }

      // Sharing a pane: a neighbor takes over, and the saved choice of tab survives a refresh.
      await page.evaluate(children => window.setLayout({ children }),
        [{ ...left, tabs: ["description", "ai-agent", "solutions", "submissions"], selected: 1 }, { weight: 50, children: right }]);
      await show(false);
      await assertCovered(3, "panel sharing the description pane");
      assert.equal(await page.locator(".flexlayout__tabset_tab_divider:visible").count(), 1, "only the divider between the test tabs is left");
      await page.locator("#description-content").waitFor({ state: "visible" });
      await page.addInitScript(() => { window.savedLayout = localStorage.getItem("layout"); });
      await page.reload();
      assert.equal(await page.evaluate(() => JSON.parse(window.savedLayout).children[0].selected), 1);
      await assertCovered(3, "a shared pane after a refresh");
      await show(true);
      await page.locator("#ai-agent-content").waitFor({ state: "visible" });

      // Maximized: the other panes come back while solving, and the panel fills the frame again afterwards.
      await page.evaluate(children => window.setLayout({ children }), [left, { weight: 50, children: right }, { ...ai, maximized: true }]);
      await show(false);
      await assertCovered(3, "maximized panel");
      await show(true);
      await page.waitForFunction(() => [...document.querySelectorAll(".flexlayout__tabset")].filter(pane => pane.getClientRects().length).length === 1);
      assert.equal(await page.locator("#ai-agent-content").isVisible(), true);
      await popup.evaluate(() => chrome.storage.local.clear());
      await page.close();
    },
  };

  for (const [name, check] of Object.entries(checks)) {
    try {
      await check();
    } catch (error) {
      throw new Error(`${host}: ${name}`, { cause: error });
    }
    console.log(`${host} ok - ${name}`);
  }
  assert.deepEqual(errors, []);
}

// Each site gets its own browser profile, so settings and storage cannot leak between them.
Promise.all(["leetcode.com", "leetcode.cn"].map(host =>
  withExtension((browser, popupUrl) => runHost(browser, host, popupUrl)))).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
