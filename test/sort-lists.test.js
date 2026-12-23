// ↕️ Sorting lists in the control page (public/js/sort-lists.js).
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = require('../public/js/sort-lists.js');
const O = [['order', 'My order'], ['name', 'A → Z', x => x.n], ['name-d', 'Z → A', x => x.n, 'desc'], ['pts-d', 'Most', x => x.p, 'desc'], ['pts', 'Least', x => x.p]];
const names = (id, l, top) => { S.set('t', id); return S.sort('t', O, l, top).map(x => x.n).join(' '); };
test('names ignore capitals, accents, ! and emoji, and count properly', () => {
  const l = ['!zelda', '!Apple', '!mario10', '!mario9', '🎂 émile'].map(n => ({ n }));
  assert.equal(names('name', l), '!Apple 🎂 émile !mario9 !mario10 !zelda'); assert.equal(names('name-d', l), '!zelda !mario10 !mario9 🎂 émile !Apple');
});
test('the saved list is never touched; ties keep their order; empty ones come last both ways', () => {
  const l = [{ n: 'a', p: 5 }, { n: 'b', p: null }, { n: 'c', p: 1200 }, { n: 'd', p: 5 }, { n: 'e', p: 0 }], before = JSON.stringify(l);
  assert.equal(names('pts-d', l), 'c a d e b'); assert.equal(names('pts', l), 'e a d c b'); assert.equal(names('order', l), 'a b c d e'); assert.equal(names('not-a-choice', l), 'a b c d e'); assert.equal(JSON.stringify(l), before);
  assert.equal(names('name-d', l, x => x.n === 'b'), 'b e d c a', 'a new one stays on top');
});
test('the page loads it before anything that uses it', () => {
  const h = fs.readFileSync(path.join(__dirname, '../public/control.html'), 'utf8'), at = h.indexOf('/js/sort-lists.js'); assert.ok(at > 0 && at < h.indexOf('/js/control.js') && at < h.indexOf('/js/obs-ui.js'));
});
