import { fastestOfKind, speedStory } from './speedStory';
import type { Lift } from './types';

const lift = (id: string, at: string): Lift => ({ id, analysisId: id, movement: 'snatch', date: at.slice(0, 10), at, status: 'done', shows: 'bar' });
const lifts = [lift('a', '2026-11-01T10:00:00Z'), lift('b', '2026-11-03T10:00:00Z'), lift('c', '2026-11-05T10:00:00Z'), lift('d', '2026-11-07T10:00:00Z'), lift('j', '2026-11-06T10:00:00Z')];
const names = { shapes: { a: 'floor-overhead', b: 'floor-overhead', c: 'floor-overhead', d: 'floor-overhead', j: 'floor-shoulders' }, chosen: {} };
const peaks = { a: 2.1, b: 2.3, c: 2.22, d: 2.41, j: 1.6 };

describe('a lift set against the earlier lifts of its kind', () => {
  it('the first of its kind has no lift before it and two more to go before a trend', () => {
    expect(speedStory(lifts, names, peaks, 'a')).toEqual({ series: [2.1], delta: null, best: false, toTrend: 2 });
  });

  it('the second is set against the first, and is the fastest so far', () => {
    expect(speedStory(lifts, names, peaks, 'b')).toEqual({ series: [2.1, 2.3], delta: 0.2, best: true, toTrend: 1 });
  });

  it('the third is slower than the one before, not the fastest, and the trend is drawn', () => {
    expect(speedStory(lifts, names, peaks, 'c')).toEqual({ series: [2.1, 2.3, 2.22], delta: -0.08, best: false, toTrend: 0 });
  });

  it('only lifts of the same kind filmed before it count: the clean in between is left out', () => {
    expect(speedStory(lifts, names, peaks, 'd')).toEqual({ series: [2.1, 2.3, 2.22, 2.41], delta: 0.19, best: true, toTrend: 0 });
  });

  it("the lifter's own pick of kind moves a lift to that kind's history", () => {
    expect(speedStory(lifts, { ...names, chosen: { j: 'snatch' } }, peaks, 'd')?.series).toEqual([2.1, 2.3, 2.22, 1.6, 2.41]);
  });

  it('a lift with no speed, or no kind, has no story', () => {
    expect(speedStory(lifts, names, { ...peaks, d: 0 }, 'd')).toBeNull();
    expect(speedStory(lifts, { shapes: {}, chosen: {} }, peaks, 'd')).toBeNull();
  });

  it('equalling the fastest is not a new fastest', () => {
    expect(speedStory(lifts, names, { ...peaks, d: 2.3 }, 'd')).toMatchObject({ delta: 0.08, best: false });
  });
});

describe('the fastest of each kind', () => {
  it('names one lift for a kind with several, and none for a kind with one', () => {
    expect([...fastestOfKind(lifts, names, peaks)]).toEqual(['d']);
  });
});
