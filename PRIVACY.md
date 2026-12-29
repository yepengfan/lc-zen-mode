# LC Zen Mode privacy policy

This policy applies to the LC Zen Mode Chrome extension.

## LeetCode page access

On `leetcode.com` and `leetcode.cn` problem pages, the extension uses the page address and inspects page elements and text locally in your browser. It uses this access to hide selected problem details, tabs, navigation, and AI controls, to notice when a submission you make is accepted or your countdown ends, and to operate LeetCode's built-in timer and editor reset. The extension activates LeetCode's own reset and confirmation controls, which can discard existing editor changes and restore the starter code. The extension does not save or submit your solution code.

## Preferences stored on your device

The extension saves only your visibility and timer preferences in Chrome's local extension storage (`chrome.storage.local`). You can change these choices in the extension popup, including whether to show the Solutions and Submissions tabs and what countdown duration to use. They are not synced across devices, and Chrome deletes them when you uninstall the extension.

## Attempt progress kept in the tab

So that returning to the page can continue your attempt, the extension keeps a short note in the tab's session storage on the LeetCode site (`sessionStorage`). It holds the problem's name from the page address, a random ID for the attempt, whether the starter code, timer, and submission steps are done, whether the problem is solved, and the ID numbers of submissions made in this attempt. It contains no code. It is replaced when you open another problem, and it otherwise stays as long as the tab. Chrome copies it to a duplicated tab, and keeps it with a tab it can restore, such as after a browser restart or for **Reopen closed tab**.

## Attempts shared between open tabs

So that tabs do not disturb each other, an open problem tab holds a browser lock (Web Locks) on the LeetCode site while its attempt is unfinished. The lock's name contains the problem's name and the attempt's random ID. Chrome removes it when the tab closes. LeetCode has one clock for all tabs, so the extension also saves the random ID of the attempt that started it in the LeetCode site's local storage (`localStorage`, one entry named `lc-zen-clock`). The entry is replaced each time a clock is started and stays until you clear the site's data. It contains no code or problem name, and neither the lock nor the entry is sent anywhere by the extension. LeetCode's own pages could read both.

## Data transmission and sharing

The extension makes no network requests of its own, uses no analytics or tracking, and serves no ads. It does not sell or share user data. LeetCode's own site activity, including what happens when its native controls are used, is governed by its privacy policies. [LeetCode.com privacy policy](https://leetcode.com/privacy/) · [LeetCode.cn privacy policy](https://leetcode.cn/document/privacy/)

## Contact

For privacy questions about the extension, open a GitHub issue. Issues are public, so leave out personal or sensitive information. [LC Zen Mode issues](https://github.com/yepengfan/lc-zen-mode/issues)
