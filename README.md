# LC Zen Mode

LC Zen Mode is a Chrome extension for the problem-solving workspace on `leetcode.com` and `leetcode.cn`.

- Each time you open a problem, LeetCode's built-in toolbar stopwatch starts counting up from zero. If you pause it manually, switching tabs within the same problem or changing the programming language leaves it paused. Refreshing the page, switching problems, or leaving and returning starts the stopwatch again from zero.
- Each time you open a problem, the extension uses LeetCode's built-in reset feature to restore the starter code for the currently selected language. This replaces the editor draft for that language. If you interact with the editor before the reset, the extension skips it for that visit.
- The extension hides the difficulty, number of accepted submissions, and acceptance rate in the problem description by default. Left-click the LC Zen Mode icon in the Chrome toolbar to show or hide each item independently. Your choices are saved in the current browser and persist when you switch problems or refresh the page.
- The supplemental section below the statement is also hidden by default. This includes the interview poll, topics, companies, hints, similar problems, discussion, contributors, and the statement footer. The statement, constraints, follow-ups, and fixed action toolbar stay visible. Use **Show supplemental section** in the popup to restore the section and its controls.

## Installation

1. Open `chrome://extensions/` in Chrome 120 or later.
2. Turn on **Developer mode** and click **Load unpacked**.
3. Select the local folder containing `manifest.json` from your clone or extracted archive.
4. Open a problem on either site and check the LeetCode timer at the top of the page. Refresh any problem pages that were already open during installation. After updating the extension, reload it at `chrome://extensions/` first, then refresh the problem page.

You can load the extension directly without a build step or Node.js dependencies.

## Verification

Run these commands from the project directory. The tests load the actual extension in a separate, temporary Chrome for Testing profile and exercise browser interactions on mock English and Chinese pages served under the two site domains.

```sh
npm ci
npx playwright install chromium --no-shell
npm test
```

The browser tests cover starting and restarting the built-in stopwatch, pausing it manually, toggling and saving each visibility setting independently, restoring native supplemental controls, resetting the starter code, and protecting user input. They also cover delayed rendering, switching tabs within the same problem, and navigating backward and forward in the browser.

## Releases

Published extension ZIPs appear in the repository's **Releases** section. Extract the ZIP before following the installation steps above. Maintainers can follow the [manual release guide](docs/releases.md).
