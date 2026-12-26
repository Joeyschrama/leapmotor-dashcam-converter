// Checks the translations: node test-lang.js
// Every language needs the same keys as English, with the same {placeholders} and {b}/{a} markup.
const fs = require('fs');
const assert = require('assert');
const packs = {};
global.LeapI18n = { add: (code, name, dict) => { packs[code] = { name, dict }; } };
for (const f of fs.readdirSync(__dirname + '/lang')) require('./lang/' + f);

const tokens = (v) => {
  const s = typeof v === 'object' ? Object.values(v).join('|') : v;
  return [...new Set(s.match(/\{\/?\w+\}/g) || [])].sort().join(' ');
};
const en = packs.en.dict;
let problems = 0;
for (const [code, { dict }] of Object.entries(packs)) {
  const fail = (m) => { console.log(`${code}: ${m}`); problems++; };
  for (const k of Object.keys(en)) {
    if (!(k in dict)) { fail(`missing "${k}"`); continue; }
    const v = dict[k];
    if (typeof v === 'object' && !v.other) fail(`"${k}" has no "other" form`);
    if (code !== 'en') {
      // plural objects may differ in which forms they list, but not in placeholders
      if (tokens(v) !== tokens(en[k])) fail(`"${k}" placeholders differ: [${tokens(v)}] vs [${tokens(en[k])}]`);
    }
  }
  if (dict['mode.lossless'] !== 'Lossless') fail('"mode.lossless" stays "Lossless" in every language');
  for (const k of Object.keys(dict)) if (!(k in en)) fail(`unknown key "${k}"`);
  const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
  for (const [k, v] of Object.entries(dict)) if (typeof v === 'object') for (const f of forms) if (!(f in v) && f !== 'other' && !(f === 'many' && ['it', 'fr', 'es', 'pt'].includes(code))) fail(`"${k}" lacks plural form "${f}"`);
}
assert.strictEqual(problems, 0, `${problems} translation problem(s)`);
console.log(`OK ${Object.keys(packs).length} languages, ${Object.keys(en).length} strings each`);
