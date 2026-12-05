const assert = require("node:assert/strict");
const { statSync } = require("node:fs");
const { resolve } = require("node:path");
const manifest = require("../manifest.json");
const { version } = require("../package.json");

assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.version, version);
assert.match(manifest.minimum_chrome_version, /^\d+(?:\.\d+){0,3}$/);
assert.equal(manifest.content_scripts.length, 1);
assert.deepEqual(manifest.permissions, ["storage"]);
assert.equal(manifest.action.default_popup, "popup.html");
assert.ok(statSync(resolve(__dirname, "..", manifest.action.default_popup)).isFile());

const [practice] = manifest.content_scripts;
assert.deepEqual([...practice.matches].sort(), ["https://leetcode.cn/*", "https://leetcode.com/*"]);
assert.equal(practice.run_at, "document_start");
for (const [type, paths] of [["js", practice.js], ["css", practice.css]]) {
  assert.ok(Array.isArray(paths) && paths.length > 0, `Missing manifest ${type} files`);
  for (const path of paths) {
    assert.match(path, new RegExp(`^[\\w-]+\\.${type}$`));
    assert.ok(statSync(resolve(__dirname, "..", path)).isFile(), `${path} must be a file`);
  }
}
