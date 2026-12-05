import assert from 'node:assert/strict';
import { schedule, newCardState, DAY } from './docs/sm2.js';
import { validateConcept } from './build.mjs';

const now = 1_000_000_000_000;

// Scheduler
let s = schedule(undefined, 3, now);
assert.deepEqual([s.reps, s.interval, s.due], [1, 1, now + DAY], 'first Good is 1 day');
s = schedule(s, 3, now);
assert.deepEqual([s.reps, s.interval], [2, 6], 'second Good is 6 days');
s = schedule(s, 3, now);
assert.equal(s.interval, Math.round(6 * 2.5), 'third Good multiplies by ease');
const lapsed = schedule(s, 1, now);
assert.deepEqual([lapsed.reps, lapsed.interval, lapsed.lapses, lapsed.ease], [0, 1, 1, s.ease], 'Again resets reps, keeps ease');
assert.ok(schedule(newCardState(), 2, now).ease < 2.5, 'Hard lowers ease');
assert.ok(schedule(newCardState(), 4, now).ease > 2.5, 'Easy raises ease');
let low = newCardState();
for (let i = 0; i < 20; i++) low = schedule(low, 2, now);
assert.equal(low.ease, 1.3, 'ease never drops below 1.3');
const before = Object.freeze({ ...newCardState() });
schedule(before, 3, now);
assert.deepEqual(before, newCardState(), 'schedule does not mutate its input');
assert.throws(() => schedule(undefined, 5, now), RangeError);
assert.throws(() => schedule(undefined, 0, now), RangeError);

// Validator
const good = () => ({
  id: 'x', track: 'swe', title: 'X', why: 'Why.',
  lesson: { steps: [{}, {}, {}] },
  cards: [{ id: 'c1', q: 'Q', a: 'A', step: 3 }]
});
const errs = (c, id = 'x') => validateConcept(c, id).join(' | ');
assert.deepEqual(validateConcept(good(), 'x'), []);
let c = good(); c.cards[0].step = 4;
assert.match(errs(c), /out of range/);
c = good(); c.cards[0].step = 0;
assert.match(errs(c), /out of range/);
c = good(); c.cards.push({ id: 'c1', q: 'Q2', a: 'A2', step: 1 });
assert.match(errs(c), /duplicate card id/);
c = good(); delete c.why;
assert.match(errs(c), /"why"/);
c = good(); delete c.cards[0].a;
assert.match(errs(c), /"a"/);
c = good(); c.track = 'cooking';
assert.match(errs(c), /unknown track/);
assert.match(errs(good(), 'other'), /must equal the file name/);
c = good(); c.sources = ['not a url'];
assert.match(errs(c), /sources/);
c = good(); c.sources = ['https://example.com'];
assert.deepEqual(validateConcept(c, 'x'), []);

console.log('test: ok');
