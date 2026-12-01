import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readLocalAnalysis } from '../../data/localLifts';
import { barSpeed } from '../analysis/speed';
import { kindIdOf, useLiftNames } from './liftNames';
import type { Lift } from './types';

// Each tracked lift's peak bar speed in m/s, kept on the phone beside its kind: what a new lift's number is set
// against. 0 is a lift read and found to have no speed, so it is not read again.
export const useLiftPeaks = create<{ peaks: Record<string, number> }>()(
  persist((): { peaks: Record<string, number> } => ({ peaks: {} }), { name: 'catchline-lift-peaks', storage: createJSONStorage(() => AsyncStorage) })
);

// The number the lift's own screen shows wins over one read from its file.
export function rememberLiftPeak(liftId: string, peak: number | null): void {
  const v = peak ?? 0;
  if (useLiftPeaks.getState().peaks[liftId] !== v) useLiftPeaks.setState((s) => ({ peaks: { ...s.peaks, [liftId]: v } }));
}

// how many lifts with no peak on record are read from their files at a time
const READ_AT_ONCE = 30;

// Lifts tracked before peaks were kept get theirs from the lift's file, once.
export function useKnownPeaks(lifts: Lift[]): Record<string, number> {
  const peaks = useLiftPeaks((s) => s.peaks);
  const missing = lifts.flatMap((l) => (l.status === 'done' && l.analysisId && l.shows !== 'body' && peaks[l.analysisId] === undefined ? [l.analysisId] : [])).slice(0, READ_AT_ONCE);
  const key = missing.join(',');
  useEffect(() => {
    if (!key) return;
    let live = true;
    (async () => {
      for (const id of key.split(',')) {
        const a = await readLocalAnalysis(id).catch(() => null);
        if (!live) return;
        if (useLiftPeaks.getState().peaks[id] !== undefined) continue;
        rememberLiftPeak(id, a ? (barSpeed(a.reps[0]?.path ?? [], a.video.fps, a.lift)?.peak?.v ?? null) : null);
      }
    })();
    return () => {
      live = false;
    };
  }, [key]);
  return peaks;
}

// the trend is drawn from this many lifts of a kind, and shows at most this many
export const TREND_FROM = 3;
const TREND_SHOWS = 8;

export type SpeedStory = {
  // this kind's peaks up to and including this lift, oldest first
  series: number[];
  // this lift against the one before it, in m/s to two places; null on the first of its kind
  delta: number | null;
  // the fastest of its kind so far, with at least one other to be faster than
  best: boolean;
  // how many more lifts of this kind before the trend is drawn
  toTrend: number;
};

const when = (l: Lift) => l.at ?? l.date;

// This lift's peak set against the lifter's earlier lifts of the same kind. Null when the lift has no speed or no kind.
export function speedStory(lifts: Lift[], names: { shapes: Record<string, string>; chosen: Record<string, string> }, peaks: Record<string, number>, id: string): SpeedStory | null {
  const key = (l: Lift) => l.analysisId ?? l.id;
  const current = lifts.find((l) => key(l) === id || l.id === id);
  const kind = kindIdOf(names, id);
  if (!current || !kind || !(peaks[id] > 0)) return null;
  const earlier = lifts
    .filter((l) => l.id !== current.id && l.status === 'done' && peaks[key(l)] > 0 && kindIdOf(names, key(l)) === kind && when(l) < when(current))
    .sort((a, b) => (when(a) < when(b) ? -1 : 1))
    .map((l) => peaks[key(l)]);
  const mine = peaks[id];
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    series: [...earlier, mine].slice(-TREND_SHOWS),
    delta: earlier.length ? round(round(mine) - round(earlier[earlier.length - 1])) : null,
    best: earlier.length > 0 && round(mine) > round(Math.max(...earlier)),
    toTrend: Math.max(0, TREND_FROM - earlier.length - 1),
  };
}

// The ids of the lifts that are the fastest of their kind, where the kind has more than one lift with a speed.
export function fastestOfKind(lifts: Lift[], names: { shapes: Record<string, string>; chosen: Record<string, string> }, peaks: Record<string, number>): Set<string> {
  const top = new Map<string, { id: string; v: number; n: number }>();
  for (const l of lifts) {
    const id = l.analysisId ?? l.id;
    const kind = kindIdOf(names, id);
    const v = peaks[id];
    if (l.status !== 'done' || !kind || !(v > 0)) continue;
    const was = top.get(kind);
    top.set(kind, !was ? { id, v, n: 1 } : v > was.v ? { id, v, n: was.n + 1 } : { ...was, n: was.n + 1 });
  }
  return new Set([...top.values()].filter((x) => x.n > 1).map((x) => x.id));
}

export function useSpeedStory(lifts: Lift[], id: string | undefined): SpeedStory | null {
  const peaks = useKnownPeaks(lifts);
  const shapes = useLiftNames((n) => n.shapes);
  const chosen = useLiftNames((n) => n.chosen);
  return id ? speedStory(lifts, { shapes, chosen }, peaks, id) : null;
}
