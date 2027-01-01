// Returning to a problem: Back, Chrome's back/forward cache, a duplicated tab, and a browser restart with several tabs.
// These need real page loads, so a local server stands in for both sites instead of intercepted requests.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { createServer } = require("node:https");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { problemPage } = require("./attempt-page.cjs");
const { pageState, watchContest, withExtension } = require("./harness.cjs");

const settled = 800; // Longer than every delay in the content scripts, for checks that nothing happens.

function certificate() {
  const directory = mkdtempSync(join(tmpdir(), "lc-zen-certificate-"));
  const [key, cert] = ["key.pem", "cert.pem"].map(name => join(directory, name));
  try {
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost",
      "-keyout", key, "-out", cert], { stdio: "pipe" });
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function runHost(host, port, { keepPages }) {
  const problem = slug => `https://${host}/problems/${slug}/description/`;
  const list = `https://${host}/problemset/`;
  const contest = `https://${host}/contest/weekly-contest-480/problems/timed/`;
  const elsewhere = "https://example.com/";
  const errors = [];

  const started = (page, slug) => page.waitForFunction(slug =>
    window.events?.at(-1)?.[0] === "start" && window.events.at(-1)[3] === slug
      && document.querySelector("#code")?.value === slug + " template", slug, { timeout: 8000 });
  const snapshot = page => page.evaluate(() => ({
    code: document.querySelector("#code").value,
    seconds: document.querySelector("#readout").textContent.split(":").reduce((sum, part) => sum * 60 + Number(part), 0),
    clock: document.querySelector("#readout").getAttribute("aria-label"),
    solutions: Boolean(document.querySelector("#solutions_tab").getClientRects().length),
    navigation: Boolean(document.querySelector("#problem-nav").getClientRects().length),
    attempt: JSON.parse(sessionStorage.getItem("lc-zen-attempt")),
  }));
  const events = page => page.evaluate(() => window.events);
  async function open(browser, slug, address = problem(slug)) {
    const page = await browser.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(address);
    await started(page, slug);
    await page.locator("#code").fill(slug + " work");
    await page.waitForFunction(() => document.querySelector("#readout").textContent >= "00:00:01");
    return page;
  }
  async function assertContinued(page, before, eventsBefore, message) {
    await page.locator("#readout").waitFor();
    await page.waitForTimeout(settled);
    const after = await snapshot(page);
    assert.ok(after.seconds >= before.seconds, `${message}: the clock continues`);
    assert.deepEqual({ ...after, seconds: 0 }, { ...before, seconds: 0 }, message);
    assert.deepEqual(await events(page), eventsBefore, `${message}: neither the code nor the clock is touched`);
  }

  // Leaves through a link and goes back, with a page that Chrome loads again or one that it kept.
  async function leaveAndReturn(page, address) {
    await page.evaluate(address => {
      window.kept = true;
      setTimeout(() => { location.href = address; });
    }, address);
    await page.waitForFunction(address => location.href === address && document.readyState === "complete" && !window.kept, address);
    if (address.includes("/problems/")) await started(page, address.split("/")[4]);
    // Playwright does not see a kept page as a navigation.
    await page.evaluate(() => { setTimeout(() => history.back()); });
    await page.waitForFunction(address => location.href !== address && document.querySelector("#code"), address);
    assert.equal(await page.evaluate(() => window.kept === true), keepPages, "the page must come back the way this check is about");
  }

  async function checkBack(browser) {
    const page = await open(browser, "one");
    for (const address of [elsewhere, list]) {
      const before = await snapshot(page);
      const eventsBefore = keepPages ? await events(page) : [];
      await leaveAndReturn(page, address);
      await assertContinued(page, before, eventsBefore, "Back from " + address);
    }
    assert.equal((await snapshot(page)).code, "one work");

    // A solved problem stays solved.
    await page.evaluate(() => window.submit("501", "accepted"));
    await page.locator("#problem-nav").waitFor();
    await page.waitForTimeout(settled);
    const solved = await snapshot(page);
    assert.equal(solved.attempt.solved, true);
    const eventsBefore = keepPages ? await events(page) : [];
    await leaveAndReturn(page, elsewhere);
    await assertContinued(page, solved, eventsBefore, "Back to a solved problem");

    // Another problem in between ends the attempt.
    await page.evaluate(address => {
      window.closeSubmission();
      history.replaceState(null, "", address);
    }, problem("one"));
    await leaveAndReturn(page, problem("two"));
    await started(page, "one");
    const { solutions, navigation } = await snapshot(page);
    assert.deepEqual({ solutions, navigation }, { solutions: false, navigation: false });
    await page.close();
    console.log(`${host} ok - Back continues the attempt with a page ${keepPages ? "Chrome kept" : "loaded again"}, and another problem ends it`);
  }

  // A contest page keeps its code, and one that Chrome kept also the cursor, whatever page comes between.
  async function checkContest(browser) {
    const page = await browser.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await watchContest(page);
    await page.goto(contest);
    await page.locator("#code").fill("contest work");
    const before = await pageState(page);
    for (const address of [elsewhere, problem("between")]) {
      const saved = await page.evaluate(() => sessionStorage.getItem("lc-zen-attempt"));
      await leaveAndReturn(page, address);
      await page.waitForTimeout(settled);
      const after = await pageState(page);
      assert.deepEqual(after, { ...before, focus: keepPages ? "code" : "" }, "Back to a contest from " + address);
      if (address === elsewhere) assert.equal(await page.evaluate(() => sessionStorage.getItem("lc-zen-attempt")), saved);
    }
    await page.close();
    console.log(`${host} ok - Back leaves a contest page ${keepPages ? "Chrome kept" : "loaded again"} alone`);
  }

  async function checkRestore(browser, popup, restart) {
    let page = await open(browser, "restored");
    let before = await snapshot(page);
    const opened = browser.waitForEvent("page");
    await page.bringToFront();
    await popup.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      await chrome.tabs.duplicate(tab.id);
    });
    const duplicate = await opened;
    await assertContinued(duplicate, before, [], "a duplicated tab");
    assert.equal((await snapshot(page)).code, "restored work", "the first tab keeps its code");
    await duplicate.close();

    // Two more tabs in the session: another problem, and the same problem opened again.
    const other = await open(browser, "other");
    const again = await browser.newPage();
    await again.goto(problem("restored"));
    await again.waitForTimeout(settled + 1000);
    assert.deepEqual(await events(again), [], "a second tab joins the attempt");
    // The other site has its own attempts, code, and clock.
    const otherSite = await open(browser, "restored", problem("restored").replace(host, host.endsWith(".cn") ? "leetcode.com" : "leetcode.cn"));
    await otherSite.close();

    const inContest = await browser.newPage();
    await inContest.goto(contest);
    await inContest.locator("#code").fill("contest work");

    before = await snapshot(page);
    const otherBefore = await snapshot(other);
    // Chrome writes a tab's session storage to disk a few seconds after it changed.
    await page.waitForTimeout(6000);
    browser = await restart();
    const restored = (slug, address = problem(slug)) => browser.pages().filter(page => page.url().startsWith(address));
    for (const deadline = Date.now() + 15000; restored("restored").length < 2 || !restored("other").length || !restored("timed", contest).length;) {
      assert.ok(Date.now() < deadline, "the tabs must be restored");
      await new Promise(done => setTimeout(done, 100));
    }
    for (const page of restored("restored")) await assertContinued(page, before, [], "a browser restart");
    await assertContinued(restored("other")[0], otherBefore, [], "a browser restart with another problem");
    const [contestPage] = restored("timed", contest);
    const { code, locks, events: touched, html } = await pageState(contestPage);
    assert.deepEqual({ code, locks, touched }, { code: "contest work", locks: [], touched: [] }, "a contest after a browser restart");
    assert.doesNotMatch(html, /lc-zen/);
    assert.equal(await contestPage.evaluate(() => sessionStorage.length), 0);
    console.log(`${host} ok - a duplicated tab and a browser restart with several tabs continue the attempts`);
  }

  await withExtension(async (browser, popupUrl, restart) => {
    await checkBack(browser);
    await checkContest(browser);
    if (keepPages) return;
    const popup = await browser.newPage();
    await popup.goto(popupUrl);
    await checkRestore(browser, popup, restart);
  }, {
    // Playwright turns the back/forward cache off unless told not to.
    ignoreDefaultArgs: keepPages ? ["--disable-back-forward-cache"] : [],
    args: [`--host-resolver-rules=MAP * 127.0.0.1:${port}`, "--ignore-certificate-errors"],
  });
  assert.deepEqual(errors, []);
}

async function main() {
  const server = createServer(certificate(), (request, response) => {
    const host = request.headers.host;
    if (request.headers["sec-fetch-dest"] !== "document") {
      response.setHeader("Content-Type", "application/json");
      response.end("{}");
      return;
    }
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(/^\/(?:problems|contest)\//.test(request.url) ? problemPage(host.endsWith(".cn")) : "<!doctype html><title>Elsewhere</title>List");
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  try {
    await Promise.all(["leetcode.com", "leetcode.cn"].flatMap(host =>
      [true, false].map(keepPages => runHost(host, port, { keepPages }))));
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
