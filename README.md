# LC Zen Mode

LC Zen Mode 是一个 Chrome 扩展，适用于 `leetcode.com` 和 `leetcode.cn` 的做题工作区。

- 每次进入一道题时开始计时。切换同一题的标签页或语言会继续计时。刷新、切到另一题或离开后再返回会重新计时。
- 每次进入一道题时，使用 LeetCode 自带的重置功能恢复当前所选语言的模板。它会替换该语言的编辑器草稿。若你先开始与编辑器交互，本次访问会跳过自动重置。
- 只隐藏题面上的难度、通过数和通过率。题目列表、题解、提交记录和其他题面内容仍可正常查看。

## 安装

1. 在 Chrome 120 或更新版本中打开 `chrome://extensions/`。
2. 打开「开发者模式」，点击「加载已解压的扩展程序」。
3. 选择包含 `manifest.json` 的项目目录 `/Users/yepengfan/Developer/leetcode-practice-extension`。
4. 在任一站打开一道题。安装时已打开的题目页需要刷新。左下角会显示计时。

扩展可直接加载，无需构建或安装 Node.js 依赖。

## 验证

在项目目录运行以下命令。测试会在单独的临时 Chrome for Testing 配置中加载实际扩展，并用两个站点域名下的英文和中文模拟页面测试浏览器交互。

```sh
npm ci
npx playwright install chromium --no-shell
npm test
```

测试覆盖当前语言模板、每次访问只重置一次、计时、题面隐藏范围、延迟挂载、输入保护、离开旧题后取消自动确认、再次进入以及浏览器前进后退。独立配置访问两个生产站的 Two Sum 题目时都收到了 Cloudflare HTTP 403 验证页，生产页面的编辑器和题面尚待实测。
