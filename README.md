# <img src="icons/icon-32.png" width="32" height="32" alt=""> LC Zen Mode

Start each LeetCode problem with fresh starter code, a running timer, and fewer distractions. LC Zen Mode is a Chrome extension for `leetcode.com` and `leetcode.cn`.

[Install locally](#install-locally)

![Two Sum with LC Zen Mode enabled, showing the problem statement, a running stopwatch, and fresh C++ starter code](store/01-focused-problem.png)

*LC Zen Mode in action on Two Sum, with difficulty and submission stats hidden.*

## Choose what you see

<table>
  <tr>
    <td width="55%" valign="top"><img src="store/02-visibility-controls.png" alt="Chrome toolbar popup with separate switches for difficulty, accepted count, acceptance rate, and the supplemental section"></td>
    <td valign="top">
      <p>Click the LC Zen Mode icon in the Chrome toolbar to show or hide difficulty, accepted count, and acceptance rate independently.</p>
      <p><strong>Show supplemental section</strong> restores the content below the statement, including the interview poll, topics, companies, hints, similar problems, discussion, contributors, and the statement footer. The statement, constraints, follow-ups, and fixed action toolbar stay visible.</p>
      <p>The four statement switches are off by default. <strong>Show Solutions</strong> reveals editorial and community solution tabs where available. <strong>Show Submissions</strong> works independently. Both switches are off by default. Run and Submit remain available. Your choices are saved in Chrome and persist across problems and page refreshes.</p>
    </td>
  </tr>
</table>

## How problem visits work

- **Timer.** LeetCode's built-in stopwatch starts from zero by default. Choose **Countdown** and enter 1 to 600 minutes in the popup to start the native countdown on your next problem visit. The extension remembers your mode and duration. Changing preferences, switching tabs within a problem, or changing languages leaves the current timer as it is. Opening or refreshing a problem starts a new visit.
- **Starter code.** On each visit, LC Zen Mode uses LeetCode's reset control to restore the starter code for the currently selected language. If you interact with the editor before the reset runs, it skips the reset for that visit.

## Install locally

**Before opening your first problem, save any draft you want to keep.** The extension replaces the editor draft for the currently selected language with LeetCode's starter code each time you open a problem.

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

The browser tests cover starting the built-in stopwatch and a custom countdown, preserving a paused timer, saved popup preferences, independent tab visibility with Run and Submit available, native supplemental controls, and editor reset and input protection. They also cover delayed rendering, switching tabs within the same problem, and navigating backward and forward in the browser.

</details>

## Releases

Published extension ZIPs appear in the repository's **Releases** section. Extract the ZIP before following the installation steps above. Maintainers can follow the [manual release guide](docs/releases.md).
