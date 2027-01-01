(() => {
  "use strict";

  const editorSelector = ".monaco-editor, .CodeMirror";
  const controls = "button, [role='button']";
  const dialogSelector = "[role='dialog'], [role='alertdialog'], [aria-modal='true'], .ant-modal-content, .ant-popconfirm";
  const statementSelector = "[data-track-load='description_content'], [data-cy='question-content']";
  const difficultySelector = ".text-difficulty-easy, .text-difficulty-medium, .text-difficulty-hard, [diff]";
  const hiddenAttribute = "data-lc-zen-hidden";
  const automaticOverlay = "data-lc-zen-automatic";
  const difficulties = /^(?:Easy|Medium|Hard|简单|中等|困难|簡單|困難)$/i;
  const acceptedLabel = /^(?:Accepted|通过数|通過數|通过次数|通过|通過|已通过)$/i;
  const rateLabel = /^(?:Acceptance Rate|接受率|通过率|通過率)$/i;
  const statValue = /^[\d.,\s]+(?:[KMB万萬亿億%])?(?:\s*\/\s*[\d.,\s]+[KMB万萬亿億]?)?$/i;
  const supplementLabel = /^(?:Topics|Tags|Related Topics|Companies|Related Companies|Hints?(?:\s*\d+)?|Similar (?:Questions|Problems)|(?:Discussion|Comments)(?:\s*\([\d.,\sKMB]+\))?|Contributors?|相关标签|相關標籤|相关企业|相關企業|提示(?:\s*\d+)?|相似题目|相似題目|(?:评论|評論|讨论|討論)(?:\s*[（(][\d.,\sKMB万萬]+[）)])?|贡献者|貢獻者)$/i;
  const interviewLabel = /^(?:(?:Seen|Have you seen) this (?:question|problem) in (?:a real|an) interview(?: before)?|面试中遇到过这道题|面試中遇到過這道題)\s*[?？]/i;
  const statementCopyright = /^(?:Copyright\s*)?©\s*\d{4}\s*(?:LeetCode\b|领扣网络|領扣網絡)/i;
  const resetLabel = /^(?:Reset (?:code|editor|to default(?: code(?: definition)?)?)|(?:重置|恢复|還原|重設)(?:为|為|至)?(?:默认|初始|預設)?(?:代码(?:定义)?|程式碼|编辑器|模板)|初始化代码)[.!！。]?$/i;
  const resetIcon = ".fa-arrow-rotate-left, [data-icon='arrow-rotate-left'], svg.lucide-rotate-ccw, path[d^='M40 224c-13.3 0-24-10.7-24-24V56'], path[d^='M5.725 9.255h2.843']";
  const resetMessage = /(?:current code will be discarded|reset to the default code|您将放弃所有更改|放弃所有更改并初始化代码|初始化代码|將捨棄所有變更)/i;
  const confirmLabel = /^(?:Confirm|Reset|OK|确认|确认重置|确定|确定重置|重置|初始化|確認|確定)$/i;
  const stopwatchReset = "button:is([aria-label='Reset'], [aria-label='重置']):has(.fa-arrows-rotate)";
  const stopwatchMore = "button:is([aria-label='More actions'], [aria-label='更多操作']):has(.fa-ellipsis-vertical)";
  const stopwatchToggle = "[role='button']:is([aria-label='Stopwatch'], [aria-label='Timer'], [aria-label='计时'], [aria-label='倒计时']):has(.fa-stopwatch, .fa-timer)";
  const stopwatchReadout = "[role='button']:is([aria-label='Start'], [aria-label='Pause'], [aria-label='Resume'], [aria-label='开始'], [aria-label='暂停'], [aria-label='继续'])";
  // A clock paused in its first second also reads zero, so only the label tells whether it was used.
  const unusedLabel = /^(?:Start|开始)$/;
  const stopwatchMode = { icon: "stopwatch", label: /^(?:Stopwatch|计时)$/, start: /^(?:Start Stopwatch|开始计时)$/i };
  const countdownMode = { icon: "timer", label: /^(?:Timer|倒计时)(?:\s|$)/, start: /^(?:Start Timer|开始倒计时)$/i };
  const finishedReadout = "[role='button']:is([aria-label='Reset'], [aria-label='重置'])";
  const zeroClock = /^0+:00:00$/;
  const acceptedResult = "[data-e2e-locator='submission-result']";
  const selectedSubmission = ".flexlayout__tab_button--selected #submission-detail_tab";
  // Everything solving brings back: problem navigation, the AI button and panel, and solution tabs.
  const returningItems = [
    "nav div:has(> [data-e2e-locator='nav-next'])", ".ai-agent-guide", "[data-lc-zen-ai]",
    ".flexlayout__tab_button:has(#editorial_tab, #solutions_tab, #solution-post_tab, #ai-agent_tab)",
  ].join();
  const tabSelector = ".flexlayout__tab_button";
  const selectedTab = ".flexlayout__tab_button--selected";
  // The tabs practice.css hides with each switch. LeetCode can open one solution in a tab of its own.
  const solutionTabs = "#editorial_tab, #solutions_tab, #solution-post_tab";
  const submissionsTab = "#submissions_tab";
  const closedAttribute = "data-lc-zen-closed";
  const attemptKey = "lc-zen-attempt";
  const clockKey = "lc-zen-clock";
  const aiPanel = globalThis.lcZenAiPanel;
  const settleMs = 300;
  const confirmationMs = 2000;
  const timerSetupMs = 5000;
  const noticeCloseMs = 600;
  const tabRetryMs = 500;
  const lingeringMs = 1000;
  const initialSlug = route(location.pathname);
  const defaults = {
    showDifficulty: false, showAcceptedCount: false, showAcceptanceRate: false, showSupplement: false,
    showSolutions: false, showSubmissions: false, showNavigation: false, startWithStarterCode: true,
    autoStartTimer: true, timerMode: "stopwatch", countdownMinutes: 25,
  };
  const preferences = { ...defaults };
  const preferenceKeys = Object.keys(preferences);
  const changedPreferences = new Set();

  // Going back, a restored tab, and a duplicated tab all report back_forward. Like a refresh, and a tab
  // Chrome unloaded to save memory, they return to a page instead of opening it.
  const returned = document.wasDiscarded
    || ["reload", "back_forward"].includes(performance.getEntriesByType("navigation")[0]?.type);

  let visit;
  let previouslyVisited = false;
  let frame = 0;
  let stopwatchMenu;
  let timerPreferences;
  let preferencesLoaded = false;

  function text(element) {
    return element.textContent.trim().replace(/\s+/g, " ");
  }

  function route(path) {
    return /^\/problems\/([^/]+)(?:\/(?:description|editorial|solutions|submissions)(?:\/.*)?)?\/?$/.exec(path)?.[1];
  }

  function submissionId() {
    return /^\/problems\/[^/]+\/submissions\/(\d+)\/?$/.exec(location.pathname)?.[1];
  }

  function hiddenTabRoute() {
    const tab = /^\/problems\/[^/]+\/(editorial|solutions|submissions)(?:\/|$)/.exec(location.pathname)?.[1];
    return tab && !submissionId() && !(tab === "submissions" ? preferences.showSubmissions : solutionsShown());
  }

  function descriptionRoute() {
    return /^\/problems\/[^/]+(?:\/description)?\/?$/.test(location.pathname);
  }

  function visible(element) {
    return element?.isConnected && element.getClientRects().length > 0
      && getComputedStyle(element).visibility === "visible"
      && !element.closest("[aria-hidden='true'], [inert]");
  }

  function usable(button) {
    return visible(button) && !button.disabled && button.getAttribute("aria-disabled") !== "true";
  }

  function titleLink(root, slug) {
    return Array.from(root.querySelectorAll("a[href]")).find(link => {
      const url = new URL(link.href, location.href);
      return url.origin === location.origin && route(url.pathname) === slug
        && /^\/problems\/[^/]+(?:\/description)?\/?$/.test(url.pathname)
        && /^\d+[.．]\s*\S/.test(text(link)) && visible(link);
    });
  }

  function isSupplementRow(row) {
    // Native rows put their label before the panel body, count, or action buttons.
    for (let heading = row; heading; heading = heading.firstElementChild) {
      const label = text(heading);
      if (supplementLabel.test(label) || interviewLabel.test(label) || statementCopyright.test(label)) return true;
    }
    return false;
  }

  function hideSupplementRow(row, hidden) {
    if (preferences.showSupplement || !isSupplementRow(row)) return;
    hidden.set(row, "supplement");
    for (const divider of [row.previousElementSibling, row.nextElementSibling]) {
      if (divider?.matches("hr")) hidden.set(divider, "supplement");
    }
  }

  function hideSupplement(content, pane, hidden) {
    // The description scroller ends before the separate fixed action toolbar.
    for (let branch = content; branch !== pane; branch = branch.parentElement) {
      for (let row = branch.nextElementSibling; row; row = row.nextElementSibling) {
        if (!row.matches(".flex.flex-col.gap-3")) {
          hideSupplementRow(row, hidden);
          continue;
        }

        for (const child of row.children) {
          const tiles = Array.from(child.children);
          if (tiles.some(tile => hidden.get(tile) === "")) {
            // Drop orphaned separators and the empty stats row when its tiles are hidden.
            const separators = tiles.filter(tile => tile.matches(".border-r"));
            if (tiles.filter(tile => !hidden.has(tile) && !separators.includes(tile)).length < 2) {
              for (const separator of separators) hidden.set(separator, "");
            }
            if (tiles.every(tile => hidden.has(tile))) hidden.set(child, "");
          } else {
            hideSupplementRow(child, hidden);
          }
        }
        if (row.children.length && Array.from(row.children).every(child => hidden.has(child))) {
          hidden.set(row, Array.from(row.children).some(child => hidden.get(child) === "supplement") ? "supplement" : "");
        }
      }
    }
  }

  function hideStatementMetadata(visit) {
    const hidden = new Map();
    // Description can also be on screen beside a submission's result, whose address the page then has.
    const content = Array.from(document.querySelectorAll(statementSelector)).find(visible);
    if (content) {
      let scope = content.closest("#description, [role='tabpanel']");
      let title = scope && titleLink(scope, visit.slug);
      if (!title) {
        scope = content.parentElement;
        while (scope && scope !== document.body && !scope.querySelector(editorSelector)) {
          title = titleLink(scope, visit.slug);
          if (title) break;
          scope = scope.parentElement;
        }
      }
      if (!title) return;
      if (scope) {
        visit.statementPane = content.closest(".overflow-y-auto") || scope;
        if (!preferences.showDifficulty) {
          for (const badge of scope.querySelectorAll(difficultySelector)) {
            if (!content.contains(badge) && difficulties.test(text(badge))
                && (title.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING)
                && (badge.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING)) {
              const row = badge.parentElement;
              // Both sites render the description header chips in one row above the statement.
              if (row.matches(".flex.gap-1") && row.nextElementSibling?.contains(content)) {
                hidden.set(row, "");
              } else {
                hidden.set(badge, "difficulty");
              }
            }
          }
        }

        for (const label of scope.querySelectorAll("span, div, dt, p")) {
          if (content.contains(label) || label.contains(content) || label.children.length
              || !(content.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING)
              || label.closest("details, [role='dialog'], [role='table'], table")) continue;
          const labelText = text(label);
          if ((preferences.showAcceptedCount || !acceptedLabel.test(labelText))
              && (preferences.showAcceptanceRate || !rateLabel.test(labelText))) continue;

          // Hide a complete label/value tile, leaving adjacent stats and prose alone.
          for (let tile = label.parentElement; tile && tile !== scope && !tile.contains(content); tile = tile.parentElement) {
            const tileText = text(tile);
            if (!tileText.startsWith(labelText)) break;
            const value = tileText.slice(labelText.length).trim();
            if (statValue.test(value)) {
              hidden.set(tile, "");
              break;
            }
            if (value) break;
          }
        }
        hideSupplement(content, visit.statementPane, hidden);
      }
    }

    if (!content && descriptionRoute() && visit.needsTitle) return;
    for (const element of visit.hidden.keys()) {
      if (!hidden.has(element)) element.removeAttribute(hiddenAttribute);
    }
    for (const [element, type] of hidden) {
      if (element.getAttribute(hiddenAttribute) !== type) element.setAttribute(hiddenAttribute, type);
    }
    visit.hidden = hidden;
  }

  function findResetControl() {
    const panel = document.querySelector("#editor");
    if (!panel) return;
    const editors = Array.from(panel.querySelectorAll(editorSelector)).filter(visible);
    if (editors.length !== 1) return;
    const button = Array.from(panel.querySelectorAll(controls)).find(button =>
      usable(button) && (button.querySelector(resetIcon) || [
        button.getAttribute("aria-label"), button.title, button.getAttribute("data-tooltip"), text(button),
      ].some(label => label && resetLabel.test(label.trim())))
    );
    if (button) return { editor: editors[0], button };
  }

  function resetConfirmation() {
    for (const dialog of document.querySelectorAll(dialogSelector)) {
      if (visible(dialog) && resetMessage.test(text(dialog))) {
        const button = Array.from(dialog.querySelectorAll(controls)).filter(button =>
          usable(button) && confirmLabel.test(text(button) || button.getAttribute("aria-label"))
        );
        if (button.length === 1) return { dialog, button: button[0] };
      }
    }

    // Some layouts render the localized reset prompt in a portal without a dialog role.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!resetMessage.test(walker.currentNode.nodeValue)) continue;
      for (let node = walker.currentNode.parentElement; node && node !== document.body; node = node.parentElement) {
        if (!visible(node) || text(node).length > 420) break;
        const buttons = Array.from(node.querySelectorAll(controls));
        const confirm = buttons.filter(button =>
          usable(button) && confirmLabel.test(text(button) || button.getAttribute("aria-label"))
        );
        if (confirm.length === 1 && buttons.some(button => /^(?:Cancel|取消)$/i.test(text(button)))) {
          return { dialog: node, button: confirm[0] };
        }
      }
    }
  }

  // The attempt lives in this tab's session storage so that returning to the page continues it. Leaving
  // for anything but another problem keeps the note, and only returning reads it.
  function newAttempt(slug) {
    return { slug, id: crypto.randomUUID(), starterCode: false, timer: false, solved: false, submitted: false, submissions: [] };
  }

  function storedAttempt(slug) {
    try {
      const attempt = JSON.parse(sessionStorage.getItem(attemptKey));
      if (attempt?.slug === slug && Array.isArray(attempt.submissions)) return { ...newAttempt(slug), ...attempt };
    } catch {
      // Without a readable note the attempt starts over.
    }
  }

  function updateAttempt(visit, changes) {
    Object.assign(visit.attempt, changes);
    try {
      sessionStorage.setItem(attemptKey, JSON.stringify(visit.attempt));
    } catch {
      // The page still works when storage is unavailable or full. A refresh then starts over.
    }
  }

  // LeetCode saves one clock for all tabs and problems, so the attempt that started it last is saved next to it.
  function claimClock(visit) {
    try {
      localStorage.setItem(clockKey, visit.attempt.id);
    } catch {
      // Without the record a countdown unlocks nothing.
    }
  }

  function ownsClock(visit) {
    try {
      return localStorage.getItem(clockKey) === visit.attempt.id;
    } catch {
      return false;
    }
  }

  // An open tab holds a lock named after its problem and unfinished attempt. Chrome releases the lock when
  // the tab closes, crashes, or is unloaded, so no attempt can be left behind.
  function holdAttempt(visit, prefix) {
    const { signal } = visit.presence;
    return new Promise((held, failed) => {
      navigator.locks.request(prefix + visit.attempt.id, { mode: "shared", signal }, () => {
        held();
        return new Promise(release => {
          if (signal.aborted) release();
          else signal.addEventListener("abort", release);
        });
      }).catch(failed);
    });
  }

  // A page that was just left or closed can hold its lock for a moment longer. Another open tab keeps it.
  // Waiting too briefly only continues an old attempt. Waiting long would mistake a tab closed meanwhile
  // for one already gone, and replace its code.
  function keepsLock(name, left) {
    const signal = AbortSignal.any([left, AbortSignal.timeout(lingeringMs)]);
    return navigator.locks.request(name, { signal }, () => false).catch(() => true);
  }

  // One tab at a time decides whether it starts an attempt or joins the one another tab is working on.
  async function joinOrStart(visit, prefix) {
    const { signal } = visit.presence;
    await navigator.locks.request(prefix, { signal }, async () => {
      const { held } = await navigator.locks.query();
      const own = held.find(({ name }) => name === prefix).clientId;
      for (const { name, clientId } of held) {
        if (clientId === own || !name.startsWith(prefix) || name === prefix || !await keepsLock(name, signal)) continue;
        if (signal.aborted) return;
        updateAttempt(visit, { id: name.slice(prefix.length) });
        finishReset(visit);
        finishTimer(visit);
        break;
      }
      if (!signal.aborted) await holdAttempt(visit, prefix);
    });
  }

  async function enterAttempt(visit) {
    const { attempt } = visit;
    const prefix = `lc-zen-attempt/${visit.slug}/`;
    const presence = visit.presence = new AbortController();
    try {
      if (attempt.solved) return;
      if (attempt.starterCode && attempt.timer) await holdAttempt(visit, prefix);
      else await joinOrStart(visit, prefix);
    } catch {
      // Without locks the tab works on its own.
    } finally {
      if (!presence.signal.aborted) {
        visit.entered = true;
        startSetup(visit);
      }
    }
  }

  function leaveAttempt(visit) {
    visit.presence?.abort();
    visit.presence = undefined;
    visit.entered = false;
  }

  // A tab opened in the background does nothing until it is shown, and until its starter code is in place
  // it must not hold up another tab, or later replace what was typed there.
  function updatePresence(visit) {
    if (!document.hidden) {
      if (!visit.presence) enterAttempt(visit);
    } else if (!visit.presence) {
      if (visit.attempt.starterCode) enterAttempt(visit);
    } else if (!visit.attempt.starterCode && visit.reset !== "confirming" && !stopwatchMenu) {
      leaveAttempt(visit);
      visit.reset = "loading";
      visit.timer = undefined;
    }
  }

  function solve(visit) {
    const returning = Array.from(document.querySelectorAll(returningItems)).filter(element => !visible(element));
    updateAttempt(visit, { solved: true });
    leaveAttempt(visit);
    refreshVisibility();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const element of returning) {
      if (visible(element)) element.animate({ opacity: [0, 1] }, { duration: 180, easing: "ease-out" });
    }
  }

  function finishReset(visit) {
    visit.reset = "finished";
    clearTimeout(visit.retry);
    if (!visit.attempt.starterCode) updateAttempt(visit, { starterCode: true });
  }

  function finishTimer(visit) {
    visit.stopwatchFinished = true;
    clearTimeout(visit.stopwatchRetry);
    if (!visit.attempt.timer) updateAttempt(visit, { timer: true });
  }

  function countdownFinished(root) {
    const readout = root.querySelector(finishedReadout);
    return Boolean(readout) && zeroClock.test(text(readout));
  }

  // LeetCode's own notice at zero stays open across problems without blocking anything.
  function finishedNotice() {
    const root = findStopwatch();
    if (!root || stopwatchMenu || !countdownFinished(root)) return;
    const dialog = document.getElementById(root.getAttribute("aria-controls"));
    if (visible(dialog)) return dialog;
  }

  function dialogOpen() {
    const notice = finishedNotice();
    return Array.from(document.querySelectorAll(dialogSelector)).some(dialog => dialog !== notice && visible(dialog));
  }

  // The clock on screen can belong to an earlier problem or to another tab, so only the attempt that
  // started it is finished by it.
  function updateCountdown(visit) {
    if (visit.attempt.solved) return;
    const root = visit.stopwatchRoot?.isConnected ? visit.stopwatchRoot : findStopwatch();
    if (!root) return;
    // Until then, the setup uses this to notice a clock that has just mounted.
    if (visit.stopwatchFinished) visit.stopwatchRoot = root;
    if (countdownFinished(root) && ownsClock(visit)) solve(visit);
  }

  // An unused clock starts from its readout or from the button in its menu.
  function startsClock(target, root, dialog) {
    if (root?.contains(target)) return unusedLabel.test(target.closest(stopwatchReadout)?.getAttribute("aria-label"));
    const button = dialog?.contains(target) && target.closest("button");
    return Boolean(button) && [stopwatchMode, countdownMode].some(({ start }) => start.test(text(button)));
  }

  // Submit posts to the problem and then polls the new submission's id. Run does neither.
  function trackSubmission(url) {
    if (!visit || url.origin !== location.origin) return;
    if (/^\/problems\/([^/]+)\/submit\/?$/.exec(url.pathname)?.[1] === visit.slug) {
      updateAttempt(visit, { submitted: true });
      return;
    }
    const id = visit.attempt.submitted && /^\/submissions\/detail\/(\d+)\/(?:v2\/)?check\/?$/.exec(url.pathname)?.[1];
    if (!id) return;
    updateAttempt(visit, { submitted: false, submissions: [...new Set([...visit.attempt.submissions, id])] });
    schedule();
  }

  // An older Accepted submission opens the same result pane, so its id must belong to this attempt.
  function updateAccepted(visit) {
    if (visit.attempt.solved || !visit.attempt.submissions.length && !visit.attempt.submitted) return;
    const id = submissionId();
    const results = id ? Array.from(document.querySelectorAll(acceptedResult)).filter(visible) : [];
    // Seeing this submission without a result first proves that a later one is its own.
    if (id && !results.length) visit.judging = id;
    if (!visit.attempt.submissions.includes(id)) return;
    // The URL names only one submission, so two open result panes cannot be told apart.
    if (results.length !== 1 || !acceptedLabel.test(text(results[0]))
        || document.querySelectorAll(selectedSubmission).length > 1) {
      visit.accepted = undefined;
      return;
    }
    if (visit.judging === id) {
      solve(visit);
      return;
    }
    const now = performance.now();
    if (visit.accepted?.id !== id || visit.accepted.result !== results[0]) {
      // The previous submission can stay on screen for a moment after the URL changes.
      visit.accepted = { id, result: results[0], at: now + settleMs };
      setTimeout(schedule, settleMs + 1);
    } else if (now >= visit.accepted.at) {
      solve(visit);
    }
  }

  // An address, a link, or a switch turned off can leave a tab selected whose button is hidden.
  // Its content is hidden at once, and Description, or else a neighbor, takes its place.
  function closeHiddenTabs(visit) {
    const names = [!solutionsShown() && solutionTabs, !preferences.showSubmissions && submissionsTab].filter(Boolean).join();
    const tabs = visit && names ? Array.from(document.querySelectorAll(`${selectedTab}:has(${names})`)) : [];
    const contents = new Set(tabs.map(tab => {
      const path = tab.dataset.layoutPath?.replace(/\/tb(\d+)$/, "/t$1");
      return path && tab.closest(".flexlayout__layout")?.querySelector(`.flexlayout__tab[data-layout-path="${path}"]`);
    }));
    for (const content of document.querySelectorAll(`[${closedAttribute}]`)) {
      if (!contents.has(content)) content.removeAttribute(closedAttribute);
    }
    for (const content of contents) content?.setAttribute(closedAttribute, "");
    // The saved switches decide whether to move, so a link works normally with its switch on.
    if (!tabs.length || !preferencesLoaded) return;

    // LeetCode's address follows the tab selected last, and a result is recognized by its address.
    const result = submissionId() && document.querySelector(selectedSubmission)?.closest(tabSelector);
    // LeetCode is still opening the submission. Selecting anything now could cancel that.
    if (submissionId() && !document.querySelector("#submission-detail_tab")) return;

    const description = document.querySelector("#description_tab")?.closest(tabSelector);
    const neighbors = [];
    for (const tab of tabs) {
      const siblings = Array.from(tab.closest(".flexlayout__tabset").querySelectorAll(tabSelector))
        .filter(sibling => getComputedStyle(sibling).display !== "none");
      const previous = siblings.findLast(sibling => sibling.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (siblings.length) neighbors.push(siblings.includes(description) ? description : previous ?? siblings[0]);
    }
    // A hidden tab alone in its pane has no neighbor and stays empty. Its address still has to go.
    if (!description || !neighbors.length && !hiddenTabRoute()) return;

    // The page may not respond yet while it loads.
    const wait = visit.closedAt + tabRetryMs - performance.now();
    clearTimeout(visit.closeRetry);
    visit.closeRetry = setTimeout(refreshVisibility, wait > 0 ? wait : tabRetryMs);
    if (wait > 0) return;
    visit.closedAt = performance.now();
    for (const tab of new Set([...neighbors.filter(tab => tab !== description), description, result])) {
      if (tab) aiPanel.select(tab);
    }
  }

  function clickInAutomaticOverlay(dialog, button) {
    // Keep native layout and transitions running, including portal exit animations.
    dialog.setAttribute(automaticOverlay, "");
    setTimeout(() => dialog.removeAttribute(automaticOverlay), confirmationMs);
    button.click();
  }

  function updateReset(visit) {
    if (visit.reset === "loading" || visit.reset === "finished") return;
    const now = performance.now();

    if (visit.reset === "confirming") {
      if (now >= visit.confirmBy || !visit.editor.isConnected
          || visit.attemptPath !== location.pathname) {
        finishReset(visit);
        return;
      }
      const confirm = resetConfirmation();
      if (confirm) {
        finishReset(visit);
        clickInAutomaticOverlay(confirm.dialog, confirm.button);
      }
      return;
    }

    // When the URL changes before React swaps panels, wait for the new
    // statement before touching the editor. An initial document has no old panel.
    if (visit.needsTitle && !titleLink(document, visit.slug)) return;
    const control = findResetControl();
    if (!control) {
      visit.button = null;
      return;
    }
    if (control.editor === document.activeElement || control.editor.contains(document.activeElement)) {
      finishReset(visit);
      return;
    }
    if (visit.button !== control.button || visit.editor !== control.editor || visit.readyPath !== location.pathname) {
      visit.button = control.button;
      visit.editor = control.editor;
      visit.readyPath = location.pathname;
      visit.readyAt = now + settleMs;
      clearTimeout(visit.retry);
      visit.retry = setTimeout(schedule, settleMs);
      return;
    }
    if (now < visit.readyAt) {
      clearTimeout(visit.retry);
      visit.retry = setTimeout(schedule, visit.readyAt - now + 1);
      return;
    }
    if (dialogOpen() || resetConfirmation()) {
      finishReset(visit);
      return;
    }

    visit.reset = "confirming";
    visit.attemptPath = location.pathname;
    visit.confirmBy = now + confirmationMs;
    visit.retry = setTimeout(schedule, confirmationMs);
    control.button.click();
    schedule();
  }

  function findStopwatch() {
    const roots = Array.from(document.querySelectorAll(stopwatchReset), reset =>
      reset.closest("[aria-haspopup='dialog'][aria-controls]"))
      .filter(root => visible(root) && root.querySelector(stopwatchMore));
    if (roots.length === 1) return roots[0];
  }

  function nativeStopwatchDialog() {
    const dialog = stopwatchMenu?.root.isConnected && document.getElementById(stopwatchMenu.id);
    if (visible(dialog) && dialog.getAttribute("role") === "dialog") return dialog;
  }

  function finishStopwatchMenu() {
    if (!stopwatchMenu) return;
    clearTimeout(stopwatchMenu.timeout);
    nativeStopwatchDialog()?.removeAttribute(automaticOverlay);
    stopwatchMenu = undefined;
  }

  // LeetCode can show the problem for a while after its address is gone. Keep the menu hidden while it closes.
  function closeStopwatchMenu() {
    const dialog = nativeStopwatchDialog();
    const more = stopwatchMenu?.root.querySelector(stopwatchMore);
    finishStopwatchMenu();
    if (dialog && more) clickInAutomaticOverlay(dialog, more);
  }

  function setTimerInput(input, value) {
    if (input.value === value) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function advanceStopwatchMenu(dialog) {
    const { mode, minutes } = visit.timer;
    const start = Array.from(dialog.querySelectorAll("button")).find(button =>
      mode.start.test(text(button)));
    if (!start) {
      const card = dialog.querySelector(`.fa-${mode.icon}`)?.closest("div.cursor-pointer");
      if (!stopwatchMenu.selected && visible(card) && mode.label.test(card.innerText.trim())) {
        stopwatchMenu.selected = true;
        clickInAutomaticOverlay(dialog, card);
      }
      return;
    }

    if (mode === countdownMode) {
      // The selected Timer card loses its cursor-pointer class.
      const fields = Array.from(dialog.querySelectorAll("input[type='number']"));
      if (fields.length !== 2 || !fields.every(usable)) return;
      const duration = [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, "0"));
      if (fields.some((input, index) => stopwatchMenu.fields?.[index] !== input)) {
        stopwatchMenu.fields = fields;
        dialog.setAttribute(automaticOverlay, "");
        fields.forEach((input, index) => setTimerInput(input, duration[index]));
        schedule();
        return;
      }
      if (!fields.every((input, index) => input.value === duration[index])) return;
    }
    if (!usable(start)) return;
    visit.stopwatchRoot = stopwatchMenu.root;
    finishTimer(visit);
    finishStopwatchMenu();
    claimClock(visit);
    clickInAutomaticOverlay(dialog, start);
  }

  function settleStopwatch(visit, delay) {
    visit.stopwatchReady = false;
    clearTimeout(visit.stopwatchRetry);
    visit.stopwatchRetry = setTimeout(() => {
      visit.stopwatchReady = true;
      schedule();
    }, delay);
  }

  function updateStopwatch(visit) {
    if (!visit.timer?.autoStart || visit.stopwatchFinished || visit.reset === "confirming" || stopwatchMenu) return;
    if (visit.needsTitle && !titleLink(document, visit.slug)) return;

    const root = findStopwatch();
    if (!root) return;
    if (visit.stopwatchRoot !== root) {
      visit.stopwatchRoot = root;
      settleStopwatch(visit, settleMs);
      return;
    }
    if (!visit.stopwatchReady) return;

    if (dialogOpen()) return;
    const readout = root.querySelector(stopwatchReadout) ?? root.querySelector(finishedReadout);
    const reset = root.querySelector(stopwatchReset);
    if (!visit.stopwatchReset && usable(readout) && usable(reset)
        && (!zeroClock.test(text(readout)) || !unusedLabel.test(readout.getAttribute("aria-label")))) {
      visit.stopwatchReset = true;
      const notice = finishedNotice();
      if (notice) {
        // This also closes the notice, which LeetCode would show again if its menu opened right away.
        clickInAutomaticOverlay(notice, reset);
        settleStopwatch(visit, noticeCloseMs);
        return;
      }
      reset.click();
      schedule();
      return;
    }

    const trigger = [root.querySelector(stopwatchToggle), root.querySelector(stopwatchMore)].find(usable);
    if (!trigger) return;
    const id = trigger.closest("[aria-haspopup='dialog'][aria-controls]")?.getAttribute("aria-controls");
    if (!id) return;
    const timeout = setTimeout(() => {
      finishTimer(visit);
      finishStopwatchMenu();
      schedule();
    }, timerSetupMs);
    stopwatchMenu = { root, id, selected: false, timeout };
    trigger.click();
    schedule();
  }

  function leave(retainMetadata = false) {
    if (!visit) return;
    leaveAttempt(visit);
    closeStopwatchMenu();
    clearTimeout(visit.retry);
    clearTimeout(visit.stopwatchRetry);
    clearTimeout(visit.closeRetry);
    observer.disconnect();
    if (!retainMetadata) {
      for (const element of visit.hidden.keys()) element.removeAttribute(hiddenAttribute);
    }
    visit = undefined;
  }

  // Only a problem's own address starts a visit, and without one the page stays untouched. Contests have
  // addresses of their own, /contest/..., also for their problems: /contest/<contest>/problems/<problem>/.
  function syncRoute(returning = false) {
    const slug = route(location.pathname);
    document.documentElement?.toggleAttribute("data-lc-zen-problem", Boolean(slug));
    if (slug === visit?.slug) return;
    const retained = slug && descriptionRoute() && visit?.hidden;
    leave(retained);
    if (!slug) {
      refreshVisibility();
      return;
    }
    // A document first opened on a listing can retain its DOM during SPA entry.
    const needsTitle = previouslyVisited || slug !== initialSlug;
    const continued = returning ? storedAttempt(slug) : undefined;
    visit = {
      slug, needsTitle, hidden: retained || new Map(), reset: "loading",
      // LeetCode selects Description itself when it swaps problems in place, so give it time to finish.
      closedAt: needsTitle ? performance.now() : -Infinity,
      attempt: continued ?? newAttempt(slug),
    };
    updateAttempt(visit, {});
    if (visit.attempt.starterCode) finishReset(visit);
    if (visit.attempt.timer) finishTimer(visit);
    updatePresence(visit);
    previouslyVisited = true;
    refreshVisibility();
    observer.observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["disabled", "aria-disabled", "aria-label", "aria-hidden", "aria-expanded", "aria-controls", "class", "hidden", "href", "id", "inert", "role", "title", "data-layout-path"],
    });
    schedule();
  }

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      syncRoute();
      if (!visit || !document.body) return;
      hideStatementMetadata(visit);
      const dialog = nativeStopwatchDialog();
      if (dialog) advanceStopwatchMenu(dialog);
      else updateReset(visit);
      updateStopwatch(visit);
      updateCountdown(visit);
      updateAccepted(visit);
    });
  }

  function advanceAutomaticDialogs() {
    if (!visit || visit.slug !== route(location.pathname) || !document.body) return;
    if (visit.reset === "confirming") updateReset(visit);
    const dialog = nativeStopwatchDialog();
    if (dialog) advanceStopwatchMenu(dialog);
  }

  const observer = new MutationObserver(records => {
    // A frame callback can run after the native overlay has already painted.
    advanceAutomaticDialogs();
    if (visit && visit.slug === route(location.pathname)) {
      updateCountdown(visit);
      // Unlock in the frame that shows the result, not one later.
      updateAccepted(visit);
    }
    // Pane contents, including every keystroke in the editor, cannot move the panel.
    if (visit && records.some(({ target }) => target.nodeType === Node.ELEMENT_NODE && !target.closest(".flexlayout__tab"))) {
      aiPanel.update(!navigationShown());
      closeHiddenTabs(visit);
    }
    if (visit && records.some(record => visit.statementPane?.contains(record.target)
      || Array.from(record.addedNodes).some(node => node.nodeType === Node.ELEMENT_NODE
        && (node.matches(statementSelector) || node.querySelector(statementSelector))))) {
      refreshVisibility();
    }
    if (!visit?.stopwatchFinished || records.some(record => !visit.stopwatchRoot?.contains(record.target))) schedule();
  });

  function protectEdits(event) {
    if (!event.isTrusted || !event.target.closest?.(editorSelector)) return;
    syncRoute();
    if (visit) finishReset(visit);
  }

  function solutionsShown() {
    return preferences.showSolutions || visit?.attempt.solved === true;
  }

  function navigationShown() {
    return preferences.showNavigation || visit?.attempt.solved === true;
  }

  function refreshVisibility() {
    for (const [name, shown] of [["solutions", solutionsShown()], ["navigation", navigationShown()], ["submissions", preferences.showSubmissions]]) {
      document.documentElement?.toggleAttribute("data-lc-zen-show-" + name, Boolean(visit) && shown);
    }
    aiPanel.update(Boolean(visit) && !navigationShown());
    closeHiddenTabs(visit);
    if (visit && document.body && visit.slug === route(location.pathname)) hideStatementMetadata(visit);
  }

  function refreshTimerPreferences() {
    const { autoStartTimer, timerMode, countdownMinutes } = preferences;
    timerPreferences = {
      autoStart: autoStartTimer,
      mode: timerMode === "countdown" ? countdownMode : stopwatchMode,
      minutes: Number.isInteger(countdownMinutes) && countdownMinutes >= 1 && countdownMinutes <= 600 ? countdownMinutes : 25,
    };
    if (visit?.timer && !autoStartTimer) {
      // Cancel pending automation without touching the native clock. Re-enabling applies to the next attempt.
      finishTimer(visit);
      finishStopwatchMenu();
    }
  }

  function setPreference(key, value) {
    preferences[key] = typeof value === typeof defaults[key] ? value : defaults[key];
  }

  // Settings that are off when an attempt starts leave nothing to set up, now or after a refresh.
  function startSetup(visit) {
    if (!preferencesLoaded || !visit.entered) return;
    visit.timer = timerPreferences;
    if (!visit.timer.autoStart) finishTimer(visit);
    // Input can finish the reset while storage is loading. Preserve that decision.
    if (visit.reset === "loading") {
      if (preferences.startWithStarterCode) visit.reset = "waiting";
      else finishReset(visit);
    }
    schedule();
  }

  function finishLoadingPreferences() {
    preferencesLoaded = true;
    refreshTimerPreferences();
    if (visit) startSetup(visit);
    refreshVisibility();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const key of preferenceKeys) {
      if (!(key in changes)) continue;
      changedPreferences.add(key);
      setPreference(key, changes[key].newValue);
    }
    refreshVisibility();
    if (timerPreferences && ["autoStartTimer", "timerMode", "countdownMinutes"].some(key => key in changes)) {
      refreshTimerPreferences();
    }
  });
  chrome.storage.local.get(preferenceKeys).then(settings => {
    for (const key of preferenceKeys) {
      if (!changedPreferences.has(key)) setPreference(key, settings[key]);
    }
    finishLoadingPreferences();
  }, finishLoadingPreferences);

  for (const type of ["pointerdown", "keydown", "beforeinput", "compositionstart", "paste", "cut", "drop"]) {
    document.addEventListener(type, protectEdits, true);
  }
  document.addEventListener("click", event => {
    if (!event.isTrusted || !visit) return;
    const root = findStopwatch();
    const dialog = document.getElementById(root?.getAttribute("aria-controls"));
    if (startsClock(event.target, root, dialog)) claimClock(visit);
    if (!root?.contains(event.target) && !nativeStopwatchDialog()?.contains(event.target)) return;
    dialog?.removeAttribute(automaticOverlay);
    finishTimer(visit);
    finishStopwatchMenu();
    schedule();
  }, true);
  navigation.addEventListener("currententrychange", ({ navigationType }) => {
    syncRoute(navigationType === "traverse");
    refreshVisibility();
    schedule();
  });
  new PerformanceObserver(list => {
    for (const { name } of list.getEntries()) trackSubmission(new URL(name, location.href));
  }).observe({ type: "resource", buffered: true });
  document.addEventListener("visibilitychange", () => {
    if (visit) updatePresence(visit);
  });
  addEventListener("pagehide", () => leave());
  // Chrome can keep the whole page and show it again, also after another problem was opened.
  addEventListener("pageshow", ({ persisted }) => {
    // The editor can still have focus from the attempt before, which is not typing in a new one.
    const slug = route(location.pathname);
    if (persisted && slug && !storedAttempt(slug)) document.activeElement?.blur();
    syncRoute(persisted);
  });
  syncRoute(returned);
})();
