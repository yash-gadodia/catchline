import { router } from 'expo-router';
import { checkHint, failing, firstHint, fixedChecker, parseChecks } from './checks';
import { demoClip } from './demo';
import { clock, isTooLong, reduce, type Session } from './session';
import { bytesPerSecond, secondsLeft } from './storage';
import { newClip } from './store';
import { parseWeight, submitClip, toSubmission } from './submit';
import { atLimit, clampToTrim, trackEstimate, loopTime, moveHandle, playheadAt, thumbTimes, nudgeHandle, slideTrim, timeToX, trimClock, trimProblem, xToTime } from './trim';

jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: { availableDiskSpace: 0 } }));

describe('record session', () => {
  const idle: Session = { kind: 'idle' };

  it('counts down 5 to 1, then records', () => {
    let s = reduce(idle, { type: 'press', secondsLeft: 600 });
    expect(s).toEqual({ kind: 'countdown', n: 5 });
    for (let i = 0; i < 4; i++) s = reduce(s, { type: 'tick' });
    expect(s).toEqual({ kind: 'countdown', n: 1 });
    expect(reduce(s, { type: 'tick' })).toEqual({ kind: 'recording', elapsed: 0 });
  });

  it('asks first when storage is low, then records anyway on request', () => {
    const s = reduce(idle, { type: 'press', secondsLeft: 40 });
    expect(s).toEqual({ kind: 'storage', secondsLeft: 40 });
    expect(reduce(s, { type: 'recordAnyway' })).toEqual({ kind: 'countdown', n: 5 });
    expect(reduce(s, { type: 'dismissStorage' })).toEqual({ kind: 'idle' });
  });

  it('cancels a countdown and stops a recording on press', () => {
    expect(reduce({ kind: 'countdown', n: 3 }, { type: 'press', secondsLeft: 600 })).toEqual({ kind: 'idle' });
    expect(reduce({ kind: 'recording', elapsed: 7 }, { type: 'press', secondsLeft: 600 })).toEqual({ kind: 'stopping', elapsed: 7 });
  });

  it('warns past 30 s and stops itself at the 120 s cap', () => {
    expect(isTooLong({ kind: 'recording', elapsed: 30 })).toBe(false);
    expect(isTooLong({ kind: 'recording', elapsed: 31 })).toBe(true);
    expect(reduce({ kind: 'recording', elapsed: 119 }, { type: 'tick' })).toEqual({ kind: 'stopping', elapsed: 120 });
  });

  it('formats the timer', () => {
    expect(clock(6)).toBe('00:06');
    expect(clock(102)).toBe('01:42');
  });
});

describe('framing checks', () => {
  it('reports the configured failures and the first hint', () => {
    let results: ReturnType<typeof failing> = [];
    let hint: string | null = null;
    fixedChecker(['light', 'whole_body']).start((r) => {
      results = failing(r);
      hint = firstHint(r);
    });
    expect(results).toEqual(['whole_body', 'light']);
    expect(hint).toBe(checkHint('whole_body'));
  });

  it('treats an unknown result (no real check yet) as neither failing nor a hint', () => {
    const results = [
      { id: 'whole_body' as const, pass: null },
      { id: 'side_on' as const, pass: null },
      { id: 'light' as const, pass: false },
    ];
    expect(failing(results)).toEqual(['light']);
    expect(firstHint(results)).toBe(checkHint('light'));
    expect(failing(results.map((r) => ({ ...r, pass: null })))).toEqual([]);
    expect(firstHint(results.map((r) => ({ ...r, pass: null })))).toBeNull();
  });

  it('parses dev check params and drops unknown ids', () => {
    expect(parseChecks('side_on,nope,light')).toEqual(['side_on', 'light']);
    expect(parseChecks(undefined)).toEqual([]);
  });
});

describe('trim', () => {
  it('keeps the handles inside the clip and at least 1.5 s apart (the tracker needs a second of the lifter seen, #249)', () => {
    const t = { start: 1.4, end: 7.6 };
    expect(moveHandle(t, 'start', -2, 8)).toEqual({ start: 0, end: 7.6 });
    expect(moveHandle(t, 'start', 7.5, 8)).toEqual({ start: 6.1, end: 7.6 });
    expect(moveHandle(t, 'end', 20, 8)).toEqual({ start: 1.4, end: 8 });
    expect(moveHandle(t, 'end', 1, 8)).toEqual({ start: 1.4, end: 2.9 });
  });

  it('slides the whole selection, keeping its length, inside the clip', () => {
    const t = { start: 1.4, end: 7.6 };
    expect(slideTrim(t, 1, 10)).toEqual({ start: 2.4, end: 8.6 });
    expect(slideTrim(t, 5, 10)).toEqual({ start: 3.8, end: 10 });
    expect(slideTrim(t, -3, 10)).toEqual({ start: 0, end: 6.2 });
  });

  it('nudges a handle a tenth of a second, still 1.5 s apart and inside the clip', () => {
    const t = { start: 1.4, end: 7.6 };
    expect(nudgeHandle(t, 'start', 1, 8)).toEqual({ start: 1.5, end: 7.6 });
    expect(nudgeHandle(t, 'end', -1, 8)).toEqual({ start: 1.4, end: 7.5 });
    expect(nudgeHandle({ start: 0, end: 8 }, 'start', -1, 8)).toEqual({ start: 0, end: 8 });
    expect(nudgeHandle({ start: 6.45, end: 8 }, 'start', 1, 8)).toEqual({ start: 6.5, end: 8 });
  });

  it('estimates the wait at four times the trim: to 10 s under a minute, to half a minute past it', () => {
    expect(trackEstimate({ start: 1.4, end: 7.6 })).toEqual({ n: 20, unit: 's' });
    expect(trackEstimate({ start: 0, end: 1.5 })).toEqual({ n: 10, unit: 's' });
    expect(trackEstimate({ start: 0, end: 12 })).toEqual({ n: 50, unit: 's' });
    expect(trackEstimate({ start: 0, end: 14 })).toEqual({ n: 1, unit: 'min' });
    expect(trackEstimate({ start: 0, end: 25 })).toEqual({ n: 1.5, unit: 'min' });
    expect(trackEstimate({ start: 5, end: 65 })).toEqual({ n: 4, unit: 'min' });
  });

  it('flags a trim longer than one lift, and one too long to analyse', () => {
    expect(trimProblem({ start: 0, end: 12 }, 86)).toBeNull();
    expect(trimProblem({ start: 0, end: 25 }, 86)).toBe('long');
    expect(trimProblem({ start: 0, end: 90 }, 86)).toBe('too_long');
  });

  it('stops a clip too short to track at the trim, not as a missing person after tracking (#249)', () => {
    expect(trimProblem({ start: 0, end: 1.2 }, 86)).toBe('too_short');
    expect(trimProblem({ start: 0, end: 1.5 }, 86)).toBeNull();
    expect(trimProblem({ start: 2.1, end: 3.6 }, 86)).toBeNull();
  });

  it('loops playback inside the trim', () => {
    const t = { start: 1.4, end: 7.6 };
    expect(loopTime(3, t)).toBe(3);
    expect(loopTime(7.6, t)).toBe(1.4);
    expect(loopTime(0.2, t)).toBe(1.4);
  });

  it('maps between time and track position', () => {
    expect(timeToX(2, 8, 342)).toBe(85.5);
    expect(xToTime(85.5, 8, 342)).toBe(2);
    expect(xToTime(400, 8, 342)).toBe(8);
  });

  it('puts the playhead under the finger, held inside the trim', () => {
    const t = { start: 1.4, end: 7.6 };
    expect(playheadAt(171, t, 8, 342)).toBe(4);
    expect(playheadAt(10, t, 8, 342)).toBe(1.4);
    expect(playheadAt(342, t, 8, 342)).toBe(7.6);
    expect(playheadAt(-50, t, 8, 342)).toBe(1.4);
    expect(clampToTrim(5.123, t)).toBe(5.12);
    expect(clampToTrim(9, t)).toBe(7.6);
  });

  it('knows when a handle has hit the clip edge or the minimum length', () => {
    expect(atLimit({ start: 0, end: 5 }, 'start', 8)).toBe(true);
    expect(atLimit({ start: 3.5, end: 5 }, 'start', 8)).toBe(true);
    expect(atLimit({ start: 3.4, end: 5 }, 'start', 8)).toBe(false);
    expect(atLimit({ start: 2, end: 5 }, 'start', 8)).toBe(false);
    expect(atLimit({ start: 2, end: 8 }, 'end', 8)).toBe(true);
    expect(atLimit({ start: 2, end: 3.5 }, 'end', 8)).toBe(true);
    expect(atLimit({ start: 2, end: 3.6 }, 'end', 8)).toBe(false);
    expect(atLimit({ start: 2, end: 5 }, 'end', 8)).toBe(false);
  });

  it('asks for filmstrip frames in the middle of each cell, all before the end', () => {
    expect(thumbTimes(12, 6)).toEqual([1, 3, 5, 7, 9, 11]);
    expect(thumbTimes(8.5, 4)).toEqual([1.06, 3.19, 5.31, 7.44]);
    expect(thumbTimes(0, 6)).toEqual([]);
  });

  it('formats handle times to the tenth', () => {
    expect(trimClock(1.4)).toBe('00:01.4');
    expect(trimClock(67.65)).toBe('01:07.7');
  });
});

describe('storage', () => {
  it('estimates seconds of video left', () => {
    expect(bytesPerSecond(30)).toBe(3_000_000);
    expect(bytesPerSecond(60)).toBe(6_000_000);
    expect(secondsLeft(60, 240_000_000)).toBe(40);
  });
});

describe('submit', () => {
  it('parses weight in kg and converts lb', () => {
    expect(parseWeight('62.5', 'kg')).toBe(62.5);
    expect(parseWeight('62,5', 'kg')).toBe(62.5);
    expect(parseWeight('135', 'lb')).toBe(61.2);
    expect(parseWeight('', 'kg')).toBeNull();
    expect(parseWeight('0', 'kg')).toBeNull();
    expect(parseWeight('500', 'kg')).toBeNull();
    expect(parseWeight('1200', 'lb')).toBeNull();
    expect(parseWeight('0.04', 'kg')).toBeNull();
  });

  it('packs the draft into a submission, always as a snatch: the lifter picks no movement', () => {
    const clip = newClip({ uri: null, durationS: 8, fps: 30, source: 'camera', overridden: ['whole_body'] });
    expect(toSubmission(clip, '62.5', 'kg')).toEqual({
      uri: null,
      movement: 'snatch',
      loadKg: 62.5,
      trim: { start: 0, end: 8 },
      rep: 'all',
      source: 'camera',
      fps: 30,
      overridden: ['whole_body'],
      plateMark: null
    });
  });

  it('sends the bundled sample clip (no uri) to the sample analysis and counts it', async () => {
    await submitClip(toSubmission(demoClip('ok'), '', 'kg'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/analysis/processing', params: { fixture: 'snatch-mock', count: '1' } });
  });

  it('a double tap on Track sends the clip once', async () => {
    (router.push as jest.Mock).mockClear();
    const clip = toSubmission(demoClip('ok'), '', 'kg');
    await Promise.all([submitClip(clip), submitClip(clip)]);
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});
