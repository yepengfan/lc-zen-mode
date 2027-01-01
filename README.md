# <img src="icons/icon-32.png" width="32" height="32" alt=""> LC Zen Mode

Solve with fewer distractions, start each problem fresh, and see solutions and navigation once you are done. LC Zen Mode is a Chrome extension for `leetcode.com` and `leetcode.cn`.

[**Install from the Chrome Web Store**](https://chromewebstore.google.com/detail/lc-zen-mode/oeiiofdiljmlngflcnjbddkgimnpenen) · [Install locally](#install-locally)

**Want to keep your drafts?** Turn off **Start with starter code** before opening a problem. A refresh, a browser restart, or going back to the page keeps your code either way.

![Two Sum on the English leetcode.com site with a running native stopwatch, fresh C++ starter code, only the Description tab in the problem pane, and no problem navigation or AI button in the top bar](docs/images/focused-problem.png)

*Two Sum on leetcode.com with the default settings. The native stopwatch is running, the problem pane shows only the description, and the top bar has no problem navigation or AI button.*

## Choose what you see

<table>
  <tr>
    <td valign="top">
      <img src="docs/images/popup-controls.png" width="320" alt="LC Zen Mode popup with a Reset button in the header and three groups: Show on the page with Submissions on, Show before you solve it with both switches off, and When you open a problem with both switches on and Countdown set to 25 minutes">
      <p><em>Submissions, starter code, and auto-start are on, with Countdown set to 25 minutes.</em></p>
    </td>
    <td valign="top">
      <p>Click the LC Zen Mode icon in the Chrome toolbar. The switches are grouped by when they take effect, and your choices are saved in Chrome.</p>
      <p><strong>Show on the page</strong> changes open problems right away. <strong>Difficulty and tags</strong> covers the whole row under the title, including topics, companies, hints, and translation when available. <strong>Accepted count</strong> and <strong>Acceptance rate</strong> work independently. <strong>Extras below the problem</strong> covers everything after the statement, such as the interview poll, similar problems, discussion, and contributors. <strong>Submissions</strong> shows the Submissions tab. All five are off by default.</p>
      <p><strong>Show before you solve it</strong> is for the things that tempt you away. <strong>Solutions</strong> covers the editorial and community solution tabs. <strong>Navigation and AI</strong> covers the problem list, previous, next, and random controls and Leet AI, including an AI panel that is already open. Both are off by default, and what they cover appears by itself once you solve the problem or your countdown runs out. Run and Submit are always available.</p>
      <p><strong>When you open a problem</strong> sets the starter code and timer for the next problem you open.</p>
      <p><strong>Reset</strong> turns all nine switches back to their defaults in one click. It leaves the timer mode and minutes as they are, and it is unavailable while every switch is already at its default.</p>
    </td>
  </tr>
</table>

## How attempts work

Opening a problem starts a new attempt. **Returning to the page continues it**: your code, the elapsed time, a paused clock, and a solved problem all stay. Returning means refreshing the page, restarting the browser with its tabs restored, following a link and pressing Back, or reopening the tab you closed with Chrome's **Reopen closed tab**. A duplicated tab continues the attempt too. Going to another problem and back, or opening the problem again from a list, a link, or its address, starts a new attempt, unless another tab still has the problem open and unsolved.

**With several tabs open**, opening a problem again joins the attempt of the other tab: neither the code nor the clock starts over, and both tabs keep the code. Once no other tab has it open and unsolved, opening it starts a new attempt. A tab that crashed, or that Chrome unloaded to save memory, does not count as open.

LeetCode has one clock for all tabs, and **the most recently opened problem uses it**. Opening another problem starts the clock over for that one. The earlier problem keeps its code and stays unsolved, and its tab shows the clock of the later one. Going back to it or refreshing it does not take the clock back, so from then on only an accepted submission solves it, unless you start the timer there again yourself. A tab opened in the background starts its attempt when you first look at it.

- **Solved.** An attempt is solved when a submission you make in it is accepted, or when a countdown started in it reaches zero. A countdown started by another problem, in this tab or another one, does not count. Solutions, navigation, and AI then appear without switching tabs. Opening an old accepted submission, running code, or a wrong answer does not count. If LC Zen Mode cannot tell that you solved a problem, those items stay hidden and the switches still show them.
- **Links to hidden tabs.** While a tab is hidden, a link to it, such as a solution someone shared, shows the description instead, and so does turning its switch off while you read it. The result of a submission always stays on screen.
- **AI panel.** While you solve, an open Leet AI panel is hidden and the other panes use its space. Your saved LeetCode layout and the chat stay as they are, and the panel returns when you solve the problem or turn on **Navigation and AI**.
- **Timer.** **Auto-start timer** is on by default and starts LeetCode's native stopwatch from zero. To count down instead, choose **Countdown** and enter 1 to 600 minutes. Turn auto-start off to operate the timer yourself. Changing these settings leaves the current clock as it is, and so does switching tabs or languages within a problem.
- **Contests.** LC Zen Mode stays off on all contest pages, including contest problems and virtual contests.
- **Starter code.** **Start with starter code** is on by default. A new attempt uses LeetCode's reset control to restore the selected language's starter code. If you interact with the editor before the reset runs, that attempt keeps your code. Turn the switch off to keep whatever code LeetCode loads, including saved drafts. Submission history stays as it is.

## Install locally

1. In Chrome 120 or later, open `chrome://extensions/` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the folder containing [`manifest.json`](manifest.json) from your clone or extracted archive.
3. Open a LeetCode problem. Refresh any problem pages already open when you installed the extension.

You can load the extension directly from the folder. After an update, reload the extension at `chrome://extensions/`, then refresh the problem page.

<details>
<summary>Developer verification</summary>

Run these commands from the project directory. The tests load the actual extension in a separate, temporary Chrome for Testing profile and exercise browser interactions on mock English and Chinese pages served under the two site domains.

```sh
npm ci
npm run check
npx playwright install chromium --no-shell
npm test
```

The popup tests run `popup.html` on its own against in-memory storage with a controlled clock. They cover the groups and their notes, the timer controls, invalid minutes, the height limit, keyboard focus, high contrast, Reset and its announcement, write ordering, failure recovery, and matching defaults between the popup and the content script. The last one opens the popup as a real extension page and checks that Chrome's own page styles do not change its text or layout.

The browser tests cover starting the built-in stopwatch and a custom countdown, default and saved auto-start settings, manual timing with auto-start disabled, and preserving the current clock when settings change. They also check that Reset updates open problem pages and keeps the timer mode and duration, and they exercise independent tab visibility with Run and Submit available, native supplemental controls, starter-code defaults and persistence, next-visit behavior, draft preservation, editor input protection, delayed rendering, and browser history navigation.

The attempt tests cover refreshing and new attempts, paused and finished clocks, a refresh before setup completes, accepted, wrong, and old submissions, Run and Submit, a countdown reaching zero, the navigation and AI switch, study plans, links to hidden tabs, results that stay on screen, and hiding an open AI panel in different layouts. The mock pages stand in for a signed-in account, so check accepted submissions and saved drafts on LeetCode itself after LeetCode changes its pages.

The return tests cover Back from another site and from the problem list, pages Chrome keeps in its back/forward cache, a duplicated tab, and a browser restart. The restart restores several problem tabs. They serve the mock pages from a local server and need `openssl` for its temporary certificate.

The tab tests cover a second tab on the same problem, tabs opened at the same moment or in the background, tabs that were closed, crashed, put to sleep, or unloaded, and which tab a countdown unlocks. They start Chrome so that only the front tab of a window counts as visible, as in normal use.

</details>

## Releases

Published extension ZIPs appear in the repository's **Releases** section. Extract the ZIP before following the installation steps above. Maintainers can follow the [manual release guide](docs/releases.md).
