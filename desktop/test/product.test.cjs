// One product-name constant. Item 177 (Kitty rebrand, same asset names) only
// needs to change desktop/src/product.js. No second hard-coded name.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PRODUCT_NAME } = require('../src/product.js');

const SRC = path.join(__dirname, '..', 'src');

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(full);
    return /\.(js|cjs)$/.test(entry.name) ? [full] : [];
  });
}

test('PRODUCT_NAME is a single non-empty string constant', () => {
  assert.equal(typeof PRODUCT_NAME, 'string');
  assert.ok(PRODUCT_NAME.length > 0);
});

test('no other file hard-codes the product name', () => {
  // product.js holds the one source of truth; blocked files (renderer/index) are
  // not edited for rebranding and don't re-define it.
  // Files item 173 owns while it is in flight are excluded (not edited here).
  const BLOCKED = /(renderer\.js|main\.cjs|preload\.cjs|styles\.css|index\.html)$/;
  const offenders = [];
  for (const file of jsFiles(SRC)) {
    if (file.endsWith(`src${path.sep}product.js`) || BLOCKED.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    // a quoted occurrence outside comments suggests a second constant
    for (const line of text.split('\n')) {
      const code = line.replace(/\/\/.*$/, '');
      if (code.includes(`'${PRODUCT_NAME}'`) || code.includes(`"${PRODUCT_NAME}"`)) offenders.push(`${path.relative(SRC, file)}: ${line.trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
});
