// Hides LeetCode's Leet AI panel without editing the layout LeetCode saves.
// LeetCode positions every pane itself (FlexLayout). Panes keep their native geometry here, and
// the space the hidden panel leaves is covered by growing what is visible.
globalThis.lcZenAiPanel = (() => {
  "use strict";

  const paneAttribute = "data-lc-zen-ai";
  const growAttribute = "data-lc-zen-grow";
  const fillAttribute = "data-lc-zen-fill";
  const paneSelector = ":scope > :is(.flexlayout__tabset, .flexlayout__tab, .flexlayout__splitter)";
  const tabSelector = ".flexlayout__tab_button";
  const selectedClass = "flexlayout__tab_button--selected";
  const retryMs = 500;
  const leavingMs = 3000;

  let hide = false;
  let layout;
  let applied = false;
  // Native selections changed while hiding, put back before the panel shows or LeetCode saves.
  let replacedTab;
  let maximized = false;
  let changedAt = -Infinity;
  let retry = 0;
  let leaving = 0;

  const near = (a, b) => Math.abs(a - b) < 2;
  const setAttribute = (element, name, value) => {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  };

  // FlexLayout writes pane rectangles as inline styles, which stay native under our stylesheet.
  function pane(element) {
    const { style } = element;
    const read = name => parseFloat(style.getPropertyValue(name)) || 0;
    const content = element.matches(".flexlayout__tab");
    return {
      element, content, path: element.dataset.layoutPath ?? "",
      splitter: element.matches(".flexlayout__splitter"), shown: style.display !== "none",
      left: read("left"), top: read("top"),
      width: read(content ? "--width" : "width"), height: read(content ? "--height" : "height"),
    };
  }

  function clear(name) {
    for (const element of document.querySelectorAll(`[${name}]`)) element.removeAttribute(name);
  }

  function select(tab) {
    // FlexLayout selects tabs through its drag handling, so click() alone does nothing.
    const { left, top } = tab.getBoundingClientRect();
    const init = { bubbles: true, cancelable: true, button: 0, clientX: left + 1, clientY: top + 1 };
    tab.dispatchEvent(new MouseEvent("mousedown", { ...init, buttons: 1 }));
    document.dispatchEvent(new MouseEvent("mouseup", init));
  }

  function toggleMaximized(tabset) {
    layout.querySelector(`[data-layout-path="${tabset.dataset.layoutPath}/button/max"]`)?.click();
  }

  function mayChange() {
    // Never fight LeetCode in a loop if it stops responding to these controls.
    const wait = changedAt + retryMs - performance.now();
    if (wait > 0) {
      clearTimeout(retry);
      retry = setTimeout(refresh, wait);
      return false;
    }
    changedAt = performance.now();
    return true;
  }

  function restoreSelection() {
    const tab = document.querySelector("#ai-agent_tab")?.closest(tabSelector);
    const tabset = tab?.closest(".flexlayout__tabset");
    if (tabset && layout?.contains(tabset)) {
      // Leave the tab alone if the user has chosen another one since.
      if (replacedTab?.isConnected && replacedTab.classList.contains(selectedClass)
          && tabset.contains(replacedTab)) select(tab);
      if (maximized && tabset.style.display !== "none") toggleMaximized(tabset);
    }
    replacedTab = undefined;
    maximized = false;
    changedAt = performance.now();
  }

  // The panel is normally the rightmost column. Widening the whole layout until that column falls
  // outside the visible area keeps LeetCode's own proportions, dividers and drag limits.
  // Returns the panel's divider, or undefined when the panel is somewhere else.
  function grow(panel, panes) {
    const frame = layout.parentElement.clientWidth;
    const width = layout.offsetWidth;
    const splitters = panes.filter(({ splitter, path }) => splitter && /^\/s\d+$/.test(path));
    const splitter = splitters.find(({ left, width }) => near(left + width, panel.left));
    if (!splitter || !near(panel.left + panel.width, width) || !near(panel.height, layout.offsetHeight)) return;
    const share = panel.width / (width - splitters.reduce((sum, { width }) => sum + width, 0));
    const missing = frame - splitter.left;
    if (Math.abs(missing) >= 1) {
      layout.style.setProperty("--lc-zen-grow", `${Math.max(0, width - frame + missing / (1 - share))}px`);
    }
    setAttribute(layout, growAttribute, "");
    return splitter;
  }

  // Anywhere else, the panes across the nearest divider extend over the panel and that divider.
  function fill(panel, panes) {
    const filled = new Map();
    let divider;
    for (const { axis, size, crossAxis, crossSize } of [
      { axis: "left", size: "width", crossAxis: "top", crossSize: "height" },
      { axis: "top", size: "height", crossAxis: "left", crossSize: "width" },
    ]) {
      const end = pane => pane[axis] + pane[size];
      const splitters = panes.filter(pane => pane.splitter
        && near(pane[crossAxis], panel[crossAxis]) && near(pane[crossSize], panel[crossSize]));
      const before = splitters.find(splitter => near(end(splitter), panel[axis]));
      const splitter = before ?? splitters.find(splitter => near(splitter[axis], end(panel)));
      if (!splitter) continue;

      const extra = splitter[size] + panel[size];
      for (const pane of panes) {
        if (pane === panel || pane === splitter || pane.content
            || pane[crossAxis] < panel[crossAxis] - 2
            || pane[crossAxis] + pane[crossSize] > panel[crossAxis] + panel[crossSize] + 2
            || !(before ? near(end(pane), splitter[axis]) : near(pane[axis], end(splitter)))) continue;
        for (const part of [pane, ...panes.filter(({ content, path }) => content && path.startsWith(`${pane.path}/t`))]) {
          filled.set(part.element, {
            left: part.left, top: part.top, width: part.width, height: part.height,
            [axis]: part[axis] - (before ? 0 : extra), [size]: part[size] + extra,
          });
        }
      }
      divider = splitter;
      break;
    }
    for (const element of document.querySelectorAll(`[${fillAttribute}]`)) {
      if (!filled.has(element)) element.removeAttribute(fillAttribute);
    }
    for (const [element, rectangle] of filled) {
      for (const [name, value] of Object.entries(rectangle)) {
        const property = `--lc-zen-${name}`;
        if (element.style.getPropertyValue(property) !== `${value}px`) element.style.setProperty(property, `${value}px`);
      }
      setAttribute(element, fillAttribute, "");
    }
    return divider;
  }

  function show() {
    if (!applied) return;
    applied = false;
    for (const name of [paneAttribute, growAttribute, fillAttribute]) clear(name);
  }

  function refresh() {
    const tab = document.querySelector("#ai-agent_tab")?.closest(tabSelector);
    const tabset = tab?.closest(".flexlayout__tabset");
    const current = tabset?.closest(".flexlayout__layout");
    if (current !== layout) {
      layout = current;
      replacedTab = undefined;
      maximized = false;
      sizes.disconnect();
      if (layout?.parentElement) sizes.observe(layout.parentElement);
    }
    styles.disconnect();
    if (!hide || !layout?.parentElement) {
      show();
      return;
    }

    const elements = Array.from(layout.querySelectorAll(paneSelector));
    // Pane geometry changes only through these inline styles. Observing the subtree would include the editor.
    styles.observe(layout, { childList: true });
    for (const element of elements) styles.observe(element, { attributes: true, attributeFilter: ["style"] });

    // Tabs the page or our stylesheet hides do not count. Their own display is known even inside a hidden pane.
    const siblings = Array.from(tabset.querySelectorAll(tabSelector))
      .filter(sibling => sibling !== tab && getComputedStyle(sibling).display !== "none");
    if (leaving) {
      // The restored selection stays until LeetCode has saved it. Keep the panel itself out of sight.
      applied = true;
      const path = `${tabset.dataset.layoutPath}/t`;
      for (const element of elements) {
        if (element.matches(".flexlayout__tab") && element.dataset.layoutPath?.startsWith(path)) setAttribute(element, paneAttribute, "");
      }
      return;
    }
    if (siblings.length) {
      // The panel shares its pane, so only its tab goes and a neighbor takes over the content.
      show();
      if (tab.classList.contains(selectedClass) && mayChange()) {
        const previous = siblings.filter(sibling =>
          sibling.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1);
        replacedTab = previous ?? siblings[0];
        select(replacedTab);
      }
      return;
    }

    const panes = elements.map(pane);
    const panel = panes.find(({ element }) => element === tabset);
    const shown = panes.filter(({ shown }) => shown);
    const others = panes.filter(({ element, splitter, content }) => element !== tabset && !splitter && !content);
    if (panel.shown && others.length && !others.some(({ shown }) => shown)) {
      if (mayChange()) {
        maximized = true;
        toggleMaximized(tabset);
      }
      return;
    }

    applied = true;
    setAttribute(tabset, paneAttribute, "");
    let divider;
    if (panel.shown) {
      // Wait for LeetCode to lay out again after the frame or our own width changed.
      const edge = Math.max(...shown.filter(({ content }) => !content).map(({ left, width }) => left + width));
      if (layout.hasAttribute(growAttribute) && !near(edge, layout.offsetWidth)) return;
      divider = grow(panel, shown);
      if (divider) clear(fillAttribute);
      else {
        clear(growAttribute);
        divider = fill(panel, shown);
      }
    } else {
      // Another maximized pane already covers the layout.
      clear(growAttribute);
      clear(fillAttribute);
    }
    for (const { element, content, path } of panes) {
      if (element === tabset) continue;
      if (element === divider?.element || (content && path.startsWith(`${panel.path}/t`))) {
        setAttribute(element, paneAttribute, "");
      } else {
        element.removeAttribute(paneAttribute);
      }
    }
  }

  const styles = new MutationObserver(refresh);
  const sizes = new ResizeObserver(refresh);

  function stay() {
    if (!leaving) return;
    clearTimeout(leaving);
    leaving = 0;
    refresh();
  }

  // LeetCode saves its layout while the page unloads. This listener is registered first.
  addEventListener("beforeunload", () => {
    if (!replacedTab && !maximized) return;
    clearTimeout(leaving);
    leaving = setTimeout(stay, leavingMs);
    restoreSelection();
  });
  // Some navigations never leave the page, such as a download.
  addEventListener("pointerdown", stay, true);
  // Others return to the same page, kept by Chrome.
  addEventListener("pageshow", stay);

  return {
    select,
    update(hidden) {
      if (hide && !hidden) restoreSelection();
      hide = hidden;
      clearTimeout(retry);
      if (hide || applied || layout) refresh();
    },
  };
})();
