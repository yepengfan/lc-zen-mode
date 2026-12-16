# <img src="icons/icon-32.png" width="32" height="32" alt=""> LC Zen Mode

Choose how your editor starts, use an optional auto-start timer, and solve with fewer distractions. LC Zen Mode is a Chrome extension for `leetcode.com` and `leetcode.cn`.

[**Install from the Chrome Web Store**](https://chromewebstore.google.com/detail/lc-zen-mode/oeiiofdiljmlngflcnjbddkgimnpenen) · [Install locally](#install-locally)

**Want to keep your drafts?** Turn off **Code editor → Start with starter code** before opening or refreshing a problem.

![LeetCode Two Sum with a running native stopwatch, fresh C++ starter code, and only the Description tab visible in the problem pane](docs/images/focused-problem.png)

*Two Sum on leetcode.cn with the default settings. The native stopwatch is running and the problem pane shows only the description.*

## Choose what you see

<table>
  <tr>
    <td valign="top">
      <img src="docs/images/popup-controls.png" width="304" alt="LC Zen Mode popup with Start with starter code, Show Submissions, and Auto-start timer on, and Countdown set to 25 minutes">
      <p><em>Starter code, submissions, and auto-start are on, with Countdown set to 25 minutes.</em></p>
    </td>
    <td valign="top">
      <p>Click the LC Zen Mode icon in the Chrome toolbar to show or hide accepted count and acceptance rate independently. Show difficulty controls the entire header chip row, including topics, companies, hints, and translation when available.</p>
      <p><strong>Show supplemental section</strong> restores the content below the statement, including the interview poll, topics, companies, hints, similar problems, discussion, contributors, and the statement footer. The statement, constraints, follow-ups, and fixed action toolbar stay visible.</p>
      <p>The four statement switches are off by default. <strong>Show Solutions</strong> reveals editorial and community solution tabs where available. <strong>Show Submissions</strong> works independently. Both switches are off by default. Run and Submit remain available. Your choices are saved in Chrome and persist across problems and page refreshes.</p>
    </td>
  </tr>
</table>

## How problem visits work

- **Timer.** **Auto-start timer** is on by default, including after upgrading from earlier versions. The extension starts LeetCode's native stopwatch from zero on each problem visit by default. To use the native countdown, choose **Countdown** and enter 1 to 600 minutes. Turn auto-start off to operate the timer manually. The extension remembers your mode and duration. Changing timer preferences leaves the current clock as it is and opening or refreshing a problem applies the saved settings. Switching tabs within a problem or changing languages leaves the clock as it is.
- **Starter code.** **Start with starter code** is on by default, including after an upgrade. LC Zen Mode uses LeetCode's reset control to restore the selected language's starter code on each visit. If you interact with the editor before the reset runs, it skips the reset for that visit. Turn the switch off to keep whatever code LeetCode loads, including saved drafts. This setting is saved in Chrome and takes effect when you open or refresh a problem. Current edits and submission history stay as they are.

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

The browser tests cover starting the built-in stopwatch and a custom countdown, default and saved auto-start settings, manual timing with auto-start disabled, and preserving the current clock when settings change. They also exercise independent tab visibility with Run and Submit available, native supplemental controls, starter-code defaults and persistence, next-visit behavior, draft preservation, editor input protection, delayed rendering, and browser history navigation.

</details>

## Releases

Published extension ZIPs appear in the repository's **Releases** section. Extract the ZIP before following the installation steps above. Maintainers can follow the [manual release guide](docs/releases.md).
