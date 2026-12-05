// shortcut: SM-2, no per-user tuning, upgrade to FSRS when the review history passes about 1000 grades
export const DAY = 86400000;

// Grades 1-4 (Again, Hard, Good, Easy) map to SM-2 quality scores.
const QUALITY = { 1: 1, 2: 3, 3: 4, 4: 5 };

export const newCardState = () => ({ reps: 0, interval: 0, ease: 2.5, lapses: 0, due: 0 });

// Pure: returns a new state, never mutates the input. `now` is a millisecond timestamp.
export function schedule(cardState, grade, now) {
  const q = QUALITY[grade];
  if (q === undefined) throw new RangeError(`grade must be 1, 2, 3 or 4, got ${grade}`);
  const s = { ...newCardState(), ...cardState };
  if (q < 3) {
    return { reps: 0, interval: 1, ease: s.ease, lapses: s.lapses + 1, due: now + DAY };
  }
  const reps = s.reps + 1;
  const interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(s.interval * s.ease);
  const ease = Math.max(1.3, Math.round((s.ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)) * 100) / 100);
  return { reps, interval, ease, lapses: s.lapses, due: now + interval * DAY };
}
