const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const I = require('../js/i18n.js'), S = require('../js/sources.js');
const has = (k) => Object.hasOwn(I.ES, k);
const code = ['app', 'reader', 'keep', 'sources'].map((f) => fs.readFileSync(path.join(__dirname, `../js/${f}.js`), 'utf8')).join('\n');

test('every phrase has its Spanish', () => {
  const asked = [...code.matchAll(/\bT\((?:[^()'`]*\? )?'((?:[^'\\]|\\.)*)'(?: : '((?:[^'\\]|\\.)*)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean).map((s) => s.replace(/\\'/g, "'").replace(/\\n/g, '\n'));
  assert.ok(asked.length > 200);
  assert.deepEqual([...new Set(asked)].filter((k) => !has(k) && k !== '{x}'), []);
});
test('so do the names the services’ lists go by', () => {
  const names = [...S.ORIGINS, ...S.LANGS, ...S.STATUSES, ...S.DEMOS].flatMap((x) => [x.name, x.kind]).filter(Boolean).concat(S.GROUPS.map((g) => g[1]));
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  names.push(...[...html.matchAll(/data-t(?:-name)?="([^"]*)"/g)].map((m) => m[1]));
  // and what is put through T by a list or a function in app.js
  for (const [, list] of code.matchAll(/const (?:KINDS|SORTS|SHELVES|PARTS|OFTEN) = (\[\[.*?\]\])/g)) names.push(...[...list.matchAll(/\['[^']*', '([^']*)'/g)].map((m) => m[1]));
  for (const [, x] of code.matchAll(/\b(?:dialog|say|heading|choices|note|block)\('([^']*)'/g)) names.push(x);
  for (const [, x] of code.matchAll(/\bsay\('[^']*', '([^']*)'/g)) names.push(x);
  for (const [, x, y] of code.matchAll(/\brow\('[a-z]+', '([^']*)'(?:, [^?)]*\? '([^']*)')?/g)) names.push(x, y);
  assert.deepEqual([...new Set(names)].filter((k) => k && !has(k)), []);
});
test('a phrase keeps its blanks in Spanish', () => {
  const blanks = (s) => [...s.matchAll(/\{\w+\}/g)].map(String).sort().join();
  for (const [en, es] of Object.entries(I.ES)) assert.equal(blanks(es), blanks(en), en);
});
test('counts, lists and the phone’s language', () => {
  I.speak('es-CO');
  assert.equal(I.many(1, 'chapter'), '1 capítulo'); assert.equal(I.many(12345, 'title'), '12.345 títulos'); assert.equal(I.T('Chapter {n}', { n: '4.5' }), 'Capítulo 4.5');
  assert.equal(I.and('Isekai'), ' e '); assert.equal(I.and('Histórico'), ' e '); assert.equal(I.and('Drama'), ' y '); assert.equal(I.T('The Paper Lantern'), 'The Paper Lantern');
  const m = (description) => S.mdTitle({ id: '1', attributes: { title: { en: 'A' }, description, tags: [] } });
  assert.deepEqual([m({ en: 'Lamp', 'es-la': 'Farol' }), m({ en: 'Lamp' }), m({ fr: 'Lampe' })].map((t) => [t.about, t.aboutIn, t.told]), [['Farol', 'es', 'Lamp'], ['Lamp', 'en', 'Lamp'], ['Lampe', '', 'Lampe']]);
  I.speak('en-US');
  assert.equal(I.many(2, 'page'), '2 pages'); assert.equal(m({ en: 'Lamp', 'es-la': 'Farol' }).about, 'Lamp');
});
