// A stand-in for LeetCode's problem and contest pages. It keeps what a refresh, a submission, and the top bar
// depend on: the draft and clock LeetCode saves, its submission requests, and its FlexLayout panes.
function problemPage(chinese) {
  const labels = chinese ? {
    title: "示例题目", solutions: "题解", submissions: "提交记录", ask: "问下 Leet", resetCode: "重置代码",
    easy: "简单", message: "您将放弃所有更改并初始化代码", cancel: "取消", confirm: "确认", accepted: "通过", wrong: "解答错误",
    stopwatch: "计时", timer: "倒计时", more: "更多操作", reset: "重置", start: "开始", pause: "暂停", resume: "继续",
    startStopwatch: "开始计时", plan: "面试经典 150 题", startTimer: "开始倒计时", endTimer: "重置倒计时", close: "关闭",
    contest: "第 480 场周赛", rank: "排名", virtual: "虚拟竞赛",
  } : {
    title: "Example problem", solutions: "Solutions", submissions: "Submissions", ask: "Ask Leet",
    easy: "Easy", resetCode: "Reset to default code definition", message: "Your current code will be discarded and reset to the default code!",
    cancel: "Cancel", confirm: "Confirm", accepted: "Accepted", wrong: "Wrong Answer",
    stopwatch: "Stopwatch", timer: "Timer", more: "More actions", reset: "Reset", start: "Start", pause: "Pause", resume: "Resume",
    startStopwatch: "Start Stopwatch", plan: "Top Interview 150", startTimer: "Start Timer", endTimer: "Reset Timer", close: "Close",
    contest: "Weekly Contest 480", rank: "Ranking", virtual: "Virtual",
  };
  return `<!doctype html><meta charset="utf-8"><title>Attempt fixture</title><style>
      body { margin: 0; } nav { display: flex; height: 48px; } nav ul { display: flex; margin: 0; padding: 0; } nav svg { width: 12px; height: 12px; }
      #qd-content { position: relative; width: 1200px; height: 600px; }
      .flexlayout__layout { position: absolute; inset: 0; overflow: hidden; }
      .flexlayout__tabset_tabbar_inner { display: flex; height: 36px; } .flexlayout__tab { overflow: hidden; width: var(--width); height: var(--height); }
    </style><div id="app"></div><script>(${start})(${JSON.stringify(labels)}, ${chinese})</script>`;
}

function start(labels, chinese) {
  const app = document.querySelector("#app");
  // A contest problem has an address of its own: /contest/<contest>/problems/<problem>/.
  const contest = () => /^\/contest(?:\/|$)/.test(location.pathname);
  const slug = () => /^(?:\/contest\/[^/]+)?\/problems\/([^/]+)/.exec(location.pathname)?.[1];
  const base = () => location.pathname.slice(0, location.pathname.indexOf("/problems/")) + `/problems/${slug()}/`;
  const pad = value => String(value).padStart(2, "0");
  const option = name => localStorage.getItem("fixture." + name);
  window.events = [];
  const log = (...event) => window.events.push(event);

  // Clock: saved by the page itself, paused while no page is loaded, shared by every problem and, right away, by every tab.
  let clock = JSON.parse(localStorage.getItem("clock") ?? "null") ?? { mode: "stopwatch", minutes: 1, elapsed: 0, status: "idle" };
  const now = () => Math.floor(Date.now() / 1000);
  const limit = () => clock.minutes * 60;
  // A running clock saves the time it would have started at without pauses.
  const elapsed = () => clock.status === "running" && clock.since ? now() - clock.since : clock.elapsed;
  const finished = () => clock.mode === "timer" && clock.status !== "idle" && elapsed() >= limit();
  const change = status => { clock = { ...clock, elapsed: elapsed(), since: undefined, status }; };
  const resume = () => { if (clock.status === "running" && !clock.since) { clock.since = now() - clock.elapsed; saveClock(); } };
  const saveClock = () => localStorage.setItem("clock", JSON.stringify(clock));
  let dialog;
  let noticeUntil = 0;
  function closeDialog() {
    if (dialog?.dataset.notice) noticeUntil = performance.now() + 300;
    dialog?.remove();
    dialog = undefined;
  }
  function openDialog(notice) {
    closeDialog();
    dialog = document.createElement("div");
    dialog.id = "clock-dialog";
    dialog.setAttribute("role", "dialog");
    // The page keeps showing its notice for a moment after it was closed.
    if (notice || performance.now() < noticeUntil) {
      dialog.dataset.notice = "true";
      dialog.innerHTML = `<b>00:00:00</b><button>${labels.close}</button>`;
      dialog.querySelector("button").onclick = closeDialog;
    } else {
      let mode = clock.mode;
      dialog.innerHTML = `<div data-mode="stopwatch"><svg class="fa-stopwatch"></svg>${labels.stopwatch}</div>`
        + `<div data-mode="timer"><svg class="fa-timer"></svg>${labels.timer} <input type="number" value="00"><input type="number" value="01"></div><button></button>`;
      const button = dialog.querySelector("button");
      const fields = [...dialog.querySelectorAll("input")];
      const select = value => {
        mode = value;
        for (const card of dialog.querySelectorAll("[data-mode]")) card.classList.toggle("cursor-pointer", card.dataset.mode !== mode);
        fields.forEach(field => { field.disabled = mode !== "timer"; });
        button.textContent = clock.status !== "idle" ? labels.endTimer : mode === "timer" ? labels.startTimer : labels.startStopwatch;
      };
      for (const card of dialog.querySelectorAll("[data-mode]")) card.onclick = () => { if (card.dataset.mode !== mode) select(card.dataset.mode); };
      select(mode);
      button.onclick = () => {
        if (clock.status !== "idle") return;
        clock = { mode, minutes: Number(fields[0].value) * 60 + Number(fields[1].value), elapsed: 0, since: now(), status: "running" };
        log("start", mode, clock.minutes, slug());
        saveClock();
        closeDialog();
        drawClock();
      };
    }
    document.body.append(dialog);
  }
  function drawClock() {
    const seconds = clock.mode === "timer" ? Math.max(0, limit() - elapsed()) : elapsed();
    const readout = document.querySelector("#readout");
    if (!readout) return;
    readout.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
    readout.setAttribute("aria-label", finished() ? labels.reset
      : { running: labels.pause, paused: labels.resume, idle: labels.start }[clock.status]);
  }
  let wasFinished = finished();
  function tick() {
    drawClock();
    if (finished() && !wasFinished && !contest()) openDialog(true);
    wasFinished = finished();
  }
  resume();
  setInterval(tick, 250);
  addEventListener("storage", ({ key, newValue }) => {
    if (key !== "clock" || !newValue) return;
    clock = JSON.parse(newValue);
    resume();
    tick();
  });
  function mountClock() {
    const root = document.createElement("div");
    root.id = "clock";
    root.setAttribute("aria-haspopup", "dialog");
    root.setAttribute("aria-controls", "clock-dialog");
    root.innerHTML = `<div id="readout" role="button"></div><button id="clock-reset" aria-label="${labels.reset}"><svg class="fa-arrows-rotate"></svg></button>`
      + `<button id="clock-more" aria-label="${labels.more}"><svg class="fa-ellipsis-vertical"></svg></button>`;
    root.querySelector("#readout").onclick = () => {
      if (finished()) return;
      if (clock.status === "idle") log("start", clock.mode, clock.minutes, slug());
      change(clock.status === "running" ? "paused" : "running");
      resume();
      saveClock();
      drawClock();
    };
    root.querySelector("#clock-reset").onclick = () => {
      log("clock-reset", slug());
      clock = { ...clock, elapsed: 0, since: undefined, status: "idle" };
      saveClock();
      closeDialog();
      drawClock();
    };
    root.querySelector("#clock-more").onclick = () => dialog ? closeDialog() : openDialog();
    document.querySelector("nav").append(root);
    drawClock();
  }

  // Panes: a small FlexLayout with the same element names, inline geometry, and saved weights.
  const defaultLayout = { children: [
    { weight: 50, tabs: ["description", ...(chinese ? [] : ["editorial"]), "solutions", "submissions"], selected: 0 },
    { weight: 50, children: [{ weight: 70, tabs: ["code"], selected: 0 }, { weight: 30, tabs: ["testcase", "result"], selected: 0 }] },
  ] };
  // Contest problems have no solutions, and a saved layout of their own.
  const contestLayout = { children: [{ weight: 50, tabs: ["description", "submissions"], selected: 0 }, defaultLayout.children[1]] };
  const layoutKey = () => contest() ? "contest-layout" : "layout";
  const loadLayout = () => JSON.parse(localStorage.getItem(layoutKey()) ?? "null") ?? structuredClone(contest() ? contestLayout : defaultLayout);
  let model = loadLayout();
  const saveLayout = () => localStorage.setItem(layoutKey(), JSON.stringify(model));
  window.onbeforeunload = () => {
    if (slug()) saveLayout();
    // Another tab carries the clock on. Without one it waits for the next page.
    if (clock.status === "running" && !finished()) { change("running"); saveClock(); }
  };
  const contents = {};
  let layout;
  const tabsets = (node = model) => node.tabs ? [node] : node.children.flatMap(tabsets);
  function place(element, path, rectangle, content) {
    element.dataset.layoutPath = path;
    element.style.position = "absolute";
    for (const [name, value] of Object.entries(rectangle)) {
      element.style.setProperty(content && /width|height/.test(name) ? "--" + name : name, value + "px");
    }
  }
  function drawLayout() {
    const maximized = tabsets().find(tabset => tabset.maximized);
    const kept = new Set();
    const element = (key, className) => {
      const found = [...layout.children].find(child => child.dataset.key === key) ?? layout.appendChild(document.createElement("div"));
      found.dataset.key = key;
      if (!found.classList.contains(className)) found.className = className;
      kept.add(found);
      return found;
    };
    let splitters = 0;
    const draw = (node, path, box, horizontal) => {
      if (node.tabs) {
        const shown = !maximized || maximized === node;
        const area = maximized === node ? { left: 0, top: 0, width: layout.offsetWidth, height: layout.offsetHeight } : box;
        const pane = element("tabset:" + node.tabs.join(), "flexlayout__tabset");
        place(pane, path, area);
        pane.style.display = shown ? "" : "none";
        // Like React, keep the tab elements while the tabs stay the same.
        const tabs = path + node.tabs.join();
        if (pane.dataset.tabs !== tabs) {
          pane.dataset.tabs = tabs;
          pane.innerHTML = '<div class="flexlayout__tabset_tabbar_inner">' + node.tabs.map((name, index) =>
            (index ? '<div class="flexlayout__tabset_tab_divider" style="width:1px;height:16px"></div>' : "")
            + `<div class="flexlayout__tab_button" data-layout-path="${path}/tb${index}">`
            + `<div class="flexlayout__tab_button_content"><div id="${name}_tab">${name}</div></div></div>`).join("")
            + `</div><button hidden data-layout-path="${path}/button/max"></button>`;
        }
        [...pane.querySelectorAll(".flexlayout__tab_button")].forEach((tab, index) => {
          tab.classList.toggle("flexlayout__tab_button--selected", index === node.selected);
          tab.classList.toggle("flexlayout__tab_button--unselected", index !== node.selected);
          // Like FlexLayout, a tab is chosen by a press and release, not by a click event.
          tab.onmousedown = () => performance.now() < Number(option("respondsAfter") ?? 0) || document.addEventListener("mouseup", () => { node.selected = index; saveLayout(); drawLayout(); route(node.tabs[index]); }, { once: true });
        });
        pane.querySelector("button").onclick = () => { node.maximized = !node.maximized; saveLayout(); drawLayout(); };
        node.tabs.forEach((name, index) => {
          const content = element("content:" + name, "flexlayout__tab");
          place(content, `${path}/t${index}`, { ...area, top: area.top + 36, height: area.height - 36 }, true);
          content.style.display = shown && index === node.selected ? "" : "none";
          if (content.firstChild !== contents[name]) content.replaceChildren(contents[name]);
        });
        return;
      }
      const [start, size] = horizontal ? ["left", "width"] : ["top", "height"];
      const total = node.children.reduce((sum, child) => sum + child.weight, 0);
      const space = box[size] - 8 * (node.children.length - 1);
      let offset = box[start];
      node.children.forEach((child, index) => {
        const length = space * child.weight / total;
        draw(child, `${path}/${child.tabs ? "ts" : horizontal ? "c" : "r"}${index}`, { ...box, [start]: offset, [size]: length }, !horizontal);
        offset += length;
        if (index === node.children.length - 1) return;
        const splitter = element("splitter:" + splitters++, "flexlayout__splitter");
        splitter.classList.add(horizontal ? "flexlayout__splitter_vert" : "flexlayout__splitter_horz");
        place(splitter, `${path}/s${index}`, { ...box, [start]: offset, [size]: 8 });
        splitter.style.display = maximized ? "none" : "";
        splitter.onmousedown = down => {
          const next = node.children[index + 1];
          const from = horizontal ? down.clientX : down.clientY;
          document.addEventListener("mouseup", up => {
            const moved = ((horizontal ? up.clientX : up.clientY) - from) * total / space;
            child.weight += moved;
            next.weight -= moved;
            saveLayout();
            drawLayout();
          }, { once: true });
        };
        offset += 8;
      });
    };
    draw(model, "", { left: 0, top: 0, width: layout.offsetWidth, height: layout.offsetHeight }, true);
    for (const child of [...layout.children]) if (!kept.has(child)) child.remove();
  }
  const selectTab = name => {
    const node = tabsets().find(({ tabs }) => tabs.includes(name));
    node.selected = node.tabs.indexOf(name);
    saveLayout();
    drawLayout();
  };
  window.setLayout = next => { Object.assign(model, next); saveLayout(); drawLayout(); };
  window.defaultLayout = defaultLayout;

  // Submissions: Submit posts to the problem, then polls the new id until it is judged.
  const wait = ms => new Promise(done => setTimeout(done, ms));
  let submission;
  let post;
  function route(tab) {
    const path = {
      description: "description/", editorial: "editorial/", solutions: post ? `solutions/${post}/a-post/` : "solutions/",
      submissions: "submissions/", "submission-detail": `submissions/${submission}/`, "solution-post": `solutions/${post}/a-post/`,
    }[tab];
    if (path) history.replaceState(null, "", base() + path);
  }
  // LeetCode opens another tab right after the selected one of the pane it chose.
  function openTab(name, beside) {
    if (tabsets().some(({ tabs }) => tabs.includes(name))) return;
    const node = tabsets().find(({ tabs }) => tabs.includes(beside));
    node.tabs.splice(node.selected + 1, 0, name);
  }
  function closeTab(name) {
    for (const node of tabsets()) {
      if (!node.tabs.includes(name)) continue;
      node.tabs = node.tabs.filter(tab => tab !== name);
      node.selected = 0;
    }
  }
  function showSubmission(id, verdict) {
    submission = id;
    openTab("submission-detail", "submissions");
    contents["submission-detail"].innerHTML = verdict === "accepted"
      ? `<span data-e2e-locator="submission-result">${labels.accepted}</span>`
      : verdict === "wrong" ? `<span data-e2e-locator="console-result">${labels.wrong}</span>` : "Judging";
    selectTab("submission-detail");
    route("submission-detail");
  }
  window.openSubmission = async (id, verdict, recheck) => {
    if (recheck) await fetch(`/submissions/detail/${id}/v2/check/`);
    showSubmission(id, verdict);
  };
  window.submit = async (id, verdict) => {
    await fetch(`${base()}submit/`, { method: "POST", body: "{}" });
    showSubmission(id);
    localStorage.setItem("fixture.judged", JSON.stringify({ id, verdict }));
    for (let poll = 0; poll < 3; poll += 1) {
      await fetch(`/submissions/detail/${id}/v2/check/`);
      await wait(100);
    }
    showSubmission(id, verdict);
    if (verdict === "accepted" && clock.status === "running") { change("paused"); saveClock(); drawClock(); }
  };
  window.run = async () => {
    await fetch(`/problems/${slug()}/interpret_solution/`, { method: "POST", body: "{}" });
    await fetch("/submissions/detail/runcode_1700000000.5_abc/check/");
    contents.result.innerHTML = `<span data-e2e-locator="console-result">${labels.accepted}</span>`;
    selectTab("result");
  };

  function mountEditor() {
    const panel = contents.code;
    const template = `${slug()} template`;
    panel.innerHTML = `<div id="toolbar"></div><div class="monaco-editor"><textarea id="code"></textarea></div>`;
    const code = panel.querySelector("#code");
    // An earlier visit left a draft behind.
    code.value = localStorage.getItem("draft." + slug()) ?? "old draft";
    const save = () => localStorage.setItem("draft." + slug(), code.value);
    code.oninput = save;
    const mountReset = () => {
      const button = document.createElement("button");
      button.setAttribute("aria-label", labels.resetCode);
      button.textContent = "↺";
      button.onclick = () => {
        log("code-reset", slug());
        const prompt = document.createElement("div");
        prompt.setAttribute("role", "alertdialog");
        prompt.innerHTML = `<p>${labels.message}</p><button>${labels.cancel}</button><button>${labels.confirm}</button>`;
        prompt.children[1].onclick = () => prompt.remove();
        prompt.children[2].onclick = () => { code.value = template; save(); prompt.remove(); };
        document.body.append(prompt);
      };
      panel.querySelector("#toolbar").append(button);
    };
    // The top bar of a contest problem has no clock.
    setTimeout(() => { mountReset(); if (!contest()) mountClock(); }, Number(option("setupDelay") ?? 0));
  }

  // Any other address than Description's selects its tab over the saved layout, and results and single posts open again.
  function openAddress() {
    closeTab("submission-detail");
    closeTab("solution-post");
    const [tab, id] = location.pathname.slice(base().length).split("/");
    if (tab === "solutions" && id) {
      post = id;
      contents.solutions.textContent = "post " + id;
      if (option("ownTab")) {
        // LeetCode can be set to open a post in its own tab, beside the code, a moment later.
        contents["solution-post"].textContent = "post " + id;
        drawLayout();
        setTimeout(() => { openTab("solution-post", "code"); selectTab("solution-post"); }, 10);
        return;
      }
    }
    const node = tab !== "description" && tabsets().find(({ tabs }) => tabs.includes(tab));
    if (node) node.selected = node.tabs.indexOf(tab);
    if (tab === "submissions" && id) {
      // Opened by its address, the result goes beside the code and the list is selected in its own pane.
      // It opens a moment later, if the address still names it.
      setTimeout(() => {
        if (!location.pathname.includes(`/submissions/${id}/`)) return;
        openTab("submission-detail", "code");
        const judged = JSON.parse(option("judged") ?? "null");
        showSubmission(id, judged?.id === id ? judged.verdict : "accepted");
      }, 50);
    }
    drawLayout();
  }

  // The contest list, a contest, and its ranking.
  function mountContestPage() {
    const [, , name, page] = location.pathname.split("/");
    app.innerHTML = `<nav><ul><a href="/">Logo</a><li><a href="/problemset/">Problems</a></li><li><a href="/contest/">Contest</a></li></ul></nav><h1>${labels.contest}</h1>`
      + (!name ? `<a href="/contest/weekly-contest-480/">${labels.contest}</a><input id="search">`
        : page === "ranking" ? `<table><tr><th>${labels.rank}</th></tr><tr><td>1</td><td>${labels.accepted} 4/4</td></tr></table>`
          : `<button>${labels.virtual}</button><div data-e2e-locator="contest-question-item"><span>${labels.title}</span><span>3</span></div>`);
  }

  function mount() {
    // The notice at zero stays open when the page swaps the problem underneath.
    if (!dialog?.dataset.notice || contest()) closeDialog();
    document.querySelector("#clock")?.remove();
    if (contest()) document.querySelector("[role='alertdialog']")?.remove();
    if (!slug()) {
      mountContestPage();
      return;
    }
    model = loadLayout();
    app.innerHTML = contest() ? `<nav><ul><a href="/">Logo</a><li><i style="display:block;width:1px;height:16px"></i></li><li><a href="${base().replace(/problems.*/, "")}">${labels.contest}</a></li></ul>`
      + `<div data-e2e-locator="nav-prev">&lt;</div><div data-e2e-locator="nav-next">&gt;</div><div id="ide-top-btns"><button id="run">Run</button><button id="submit">Submit</button></div></nav><div id="qd-content"><div class="flexlayout__layout"></div></div>`
      : `<nav><ul><a href="/">Logo</a><li id="logo-divider"><i style="display:block;width:1px;height:16px"></i></li></ul>`
      // A study plan shows its picture and name where the problem list has an icon.
      + `<div id="problem-nav" style="display:flex">` + (new URLSearchParams(location.search).get("envType") === "study-plan-v2"
        ? `<div id="plan" role="button"><img alt="" width="12" height="12">${labels.plan}</div>`
        : `<div role="button"><svg class="fa-indent" width="12" height="12"></svg></div>`)
      + `<div data-e2e-locator="nav-prev">&lt;</div><div data-e2e-locator="nav-next">&gt;</div><div role="button"><svg class="fa-shuffle" width="12" height="12"></svg></div></div>`
      + `<div id="ide-top-btns" style="display:flex;position:absolute;left:600px;transform:translateX(-50%)"><button id="run">Run</button><button id="submit">Submit</button><div id="note" role="button">Note</div>`
      + `<div class="ai-agent-guide"><div id="ask" role="button" aria-label="${labels.ask}">AI</div></div></div></nav><div id="qd-content"><div class="flexlayout__layout"></div></div>`;
    layout = app.querySelector(".flexlayout__layout");
    for (const name of ["description", "editorial", "solutions", "solution-post", "submissions", "submission-detail", "code", "testcase", "result", "ai-agent"]) {
      contents[name] = document.createElement("div");
      contents[name].id = name === "code" ? "editor" : name + "-content";
      contents[name].textContent = name;
    }
    contents.description.innerHTML = contest()
      ? `<a href="${base()}">Q1. ${labels.title}</a><div class="flex gap-1"><div class="text-difficulty-easy">${labels.easy}</div><div>3</div></div><div><div data-track-load="description_content">Statement</div></div>`
      : `<a href="/problems/${slug()}/">1. ${labels.title}</a><div data-track-load="description_content">Statement</div>`;
    contents["ai-agent"].innerHTML = '<textarea id="chat"></textarea>';
    if (!contest()) document.querySelector("#ask").onclick = () => {
      if (!tabsets().some(({ tabs }) => tabs.includes("ai-agent"))) {
        model.children.push({ weight: 50, tabs: ["ai-agent"], selected: 0 });
        saveLayout();
      }
      drawLayout();
    };
    new ResizeObserver(drawLayout).observe(layout);
    openAddress();
    mountEditor();
  }
  window.closeSubmission = () => {
    closeTab("submission-detail");
    tabsets().find(({ tabs }) => tabs.includes("description")).selected = 0;
    saveLayout();
    drawLayout();
  };
  window.enter = next => {
    if (slug()) window.closeSubmission();
    history.pushState(null, "", `/problems/${next}/description/`);
    mount();
  };
  // LeetCode changes the address first and can show the page before for a while.
  const swap = () => option("swapDelay") ? setTimeout(mount, Number(option("swapDelay"))) : mount();
  window.openContest = path => {
    if (slug()) saveLayout();
    history.pushState(null, "", path);
    swap();
  };
  addEventListener("popstate", () => { if (contest()) swap(); else if (slug()) mount(); });
  if (slug() || contest()) mount();
}

module.exports = { problemPage };
