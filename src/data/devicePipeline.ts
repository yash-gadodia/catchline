import { AppState } from 'react-native';
import { cancelFirstLiftNudges, scheduleFreeVideoBack } from '../features/notifications/nudges';
import { freeLeft, gateFor, nextWeekStart } from '../features/paywall/entitlements';
import { scheduleFeedbackNotification } from '../features/feedback/ask';
import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { gunzipSync, strFromU8 } from 'fflate';
import PoseCoreML, { type AnalyseBanner, type AnalysePlan, type AnalyseResult } from '../../modules/pose-coreml';
import { trackTrace } from '../analysis/device/analyseTrace';
import type { Body } from '../analysis/device/tracking';
import { parseTraceJson, type Plan } from '../analysis/device/trace';
import { parseAnalysis } from '../analysis/parse';
import type { Analysis, Failure, Movement } from '../analysis/types';
import type { PlateMark } from '../features/capture/plateMark';
import type { ClipSubmission } from '../features/capture/submit';
import { notifyLiftReady } from '../features/notifications';
import { rememberClip } from '../features/share/localClips';
import { hasBarPath } from '../features/share/trackShare';
import { findPlateSupported } from '../features/capture/plateFind';
import { usePurchases } from '../features/purchases/usePurchases';
import { randomUUID } from 'expo-crypto';
import type { SyncLiftInput } from '../lib/api';
import { EVENTS, track } from '../lib/analytics';
import { useUsage } from '../features/paywall/usageStore';
import { writeFreeUsed } from './freeLifts';
import { queueLiftSync } from './liftOutbox';
import { syncConsent } from './backend';
import { keepClip, localClipUri, readLocalAnalysis, saveLocalLift } from './localLifts';
import { discardPickedCopy } from './clipCache';
import { usePipeline, type Job } from './pipeline';
import { sweepClipCache } from './clipCache';
import { usePendingLifts, whenHydrated, type PendingLift } from './pendingLifts';
import { detectedMade } from '../features/library/madeLog';
import { rememberLiftShape } from '../features/library/liftNames';
import { ClipTooLongError, discardPrepared, prepareClip } from './prepare';
import { t } from '../i18n';

// The native loop: pose + camera path first, then a plan built from what the replay
// could not measure (plates, keyframes) until nothing is missing. Pose is cached per
// clip on the native side, so the repeat passes are cheap.
export const MAX_PASSES = 3;
// A lift is started this many times at most: once, and twice more after the app was killed in the middle of it.
export const MAX_STARTS = 3;
const KEEP_AWAKE_TAG = 'catchline-analyse';

// The native side never raises a lift-failure code (those come inside the Analysis from
// analyseTrace): it rejects with "Could not analyse on device: <code>: <detail>", the code
// being no_video_track, clip_unreadable, models_unavailable (download failed, offline or
// Low Data Mode, a retry works), stage_missing, plan_invalid or interrupted (iOS 26 ended
// the background run, see pass); anything else is a file-system error. All but
// models_unavailable and interrupted read as "couldn't read that video".
export const MODELS_UNAVAILABLE = 'models_unavailable';
export const INTERRUPTED = 'interrupted';
const NATIVE_PREFIX = 'Could not analyse on device: ';

export function nativeCode(e: unknown): string {
  const message = e instanceof Error ? e.message : String(e);
  if (message === 'cancelled') return message;
  if (!message.startsWith(NATIVE_PREFIX)) return 'unknown';
  return message.slice(NATIVE_PREFIX.length).split(':')[0].trim() || 'unknown';
}

export function failureReason(code: string): Failure['reason'] {
  return code === MODELS_UNAVAILABLE ? 'unknown' : 'clip_unreadable';
}

export async function readTrace(tracePath: string): Promise<unknown> {
  return parseTraceJson(strFromU8(gunzipSync(await new File(tracePath).bytes())));
}

type Progress = (stage: string, fraction: number) => void;

export type LoopResult = { analysis: unknown; body: Body | null; tracePath: string; stills: Record<string, string> };

// One native pass, with the app's time in the background allowed for. On iOS 26 the run
// goes on after the lifter leaves (the banner's continued processing task) until the system
// or the lifter ends it there: interrupted. Older iOS may end the model while the app is
// away. Either way a pass that fails while the app is away is run again when the lifter comes
// back, however many times they leave (04-12-2026: the second time away failed the lift as
// "unknown", for three lifters in two days). A lift cancelled meanwhile is not run again.
async function pass(uri: string, plan: AnalysePlan | undefined, banner: AnalyseBanner, isCancelled: () => boolean): Promise<AnalyseResult> {
  const native = PoseCoreML;
  if (!native) throw new Error('no_native');
  for (;;) {
    let away = AppState.currentState !== 'active';
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') away = true;
    });
    try {
      return await native.analyseOnDevice(uri, NATIVE_MOVEMENT, plan, banner);
    } catch (e) {
      if (!away && nativeCode(e) !== INTERRUPTED) throw e;
    } finally {
      sub.remove();
    }
    await new Promise<void>((resolve) => {
      if (AppState.currentState === 'active') return resolve();
      const back = AppState.addEventListener('change', (s) => {
        if (s !== 'active') return;
        back.remove();
        resolve();
      });
    });
    if (isCancelled()) throw new Error('cancelled');
  }
}

// 4.0 tracks any clip the same way: the native pass always picks the lifter as for a standing movement.
const NATIVE_MOVEMENT = 'snatch';

// od-logic's plan keeps a wrist as [x | null, y | null]; the native side wants the pair or null.
const pair = (p: [number | null, number | null]): [number, number] | null => (p[0] == null || p[1] == null ? null : [p[0], p[1]]);

export function toNativePlan(plan: Plan): AnalysePlan {
  return {
    windows: plan.windows,
    plates: plan.plates.map((p) => ({ frame: p.frame, wristA: pair(p.wristA), wristB: pair(p.wristB), bodyH: p.bodyH, setupH: p.setupH })),
    tracks: plan.tracks,
    follows: plan.follows.map((f) => ({ ...f, wrists: f.wrists.map(pair), wristA: pair(f.wristA), wristB: pair(f.wristB) })),
    keyframes: plan.keyframes,
    ...(plan.plateNet ? { plateNet: plan.plateNet.map((p) => ({ ...p, centres: p.centres.map(pair) })) } : {}),
  };
}

// The first pass runs pose on every frame and is nearly all of the wait; the later
// passes reuse it. The progress bar follows that, so it does not sit at a third.
export const PASS_WEIGHTS = [0.8, 0.12, 0.08];
const PASS_STARTS = PASS_WEIGHTS.map((_, i) => PASS_WEIGHTS.slice(0, i).reduce((a, b) => a + b, 0));

// plateMark: the lifter's mark on the plate, on that frame of the clip at `uri` (frame 0 when not given; null: none).
// plateSkipped: the lifter said at the plate check that the lift has no barbell.
// fps: the clip's frame rate as the transcoder read it, for a trace whose own is impossible (clipFps).
export async function analyseLoop(uri: string, movement: Movement, liftId: string, onProgress: Progress, isCancelled: () => boolean = () => false, plateMark: (PlateMark & { frame?: number }) | null = null, plateSkipped = false, fps?: number): Promise<LoopResult> {
  const native = PoseCoreML;
  if (!native) throw new Error('no_native');
  const words = { title: t('library.inFlight.title'), subtitle: t('analysis.processing.background') };
  let plan: AnalysePlan | undefined;
  let result: AnalyseResult | null = null;
  let tracked: ReturnType<typeof trackTrace> | null = null;
  let stills: Record<string, string> = {};
  let finished = false;
  try {
    for (let i = 0; i < MAX_PASSES; i++) {
      const sub = native.addListener('onAnalyseProgress', (e) => onProgress(e.stage, PASS_STARTS[i] + e.fraction * PASS_WEIGHTS[i]));
      try {
        result = await pass(uri, plan, { ...words, from: PASS_STARTS[i], to: PASS_STARTS[i] + PASS_WEIGHTS[i] }, isCancelled);
      } finally {
        sub.remove();
      }
      if (isCancelled()) throw new Error('cancelled');
      stills = { ...stills, ...result.stills };
      tracked = trackTrace(await readTrace(result.tracePath), { analysisId: liftId, assetPrefix: liftId, ...(plateMark ? { plateMark: { frame: plateMark.frame ?? 0, x: plateMark.x, y: plateMark.y, r: plateMark.r } } : {}), ...(fps ? { fps } : {}), ...(plateSkipped ? { plateSkipped } : {}) });
      if (tracked.misses.length === 0) break;
      plan = toNativePlan(tracked.plan);
    }
    finished = true;
  } finally {
    native.endBackgroundRun(finished).catch(() => undefined);
  }
  onProgress('cue', 1);
  return { analysis: tracked?.analysis, body: tracked?.body ?? null, tracePath: (result as AnalyseResult).tracePath, stills };
}

// The fields the worker's _finish sets on a server analysis.
export function finishAnalysis(a: Analysis, liftId: string, sub: ClipSubmission): Analysis {
  return { ...a, id: liftId, movement: sub.movement, ...(sub.loadKg != null ? { loadKg: sub.loadKg } : {}) };
}

export function deviceCue(a: Analysis): { faultId: string; text: string; why: string } | null {
  return a.cue ? { faultId: a.cue.faultId, text: a.cue.text, why: a.cue.why } : null;
}

// One lift runs at a time: the native passes share one model, and the job on screen is the one in flight.
let running: { liftId: string; done: Promise<void> } | null = null;
let cancelledRun: string | null = null;

// The lifter gave up on this lift: the pass that is running is left to finish and
// its result is dropped.
export function cancelDeviceLift(): void {
  cancelledRun = running?.liftId ?? null;
}

// The run still on the phone: a cancelled one finishing its last pass, or one the lifter hid.
export function deviceLiftInFlight(): { cancelled: boolean; done: Promise<void> } | null {
  return running ? { cancelled: cancelledRun === running.liftId, done: running.done } : null;
}

type Extras = { startClass?: string; yawBucket?: string };

// The slim record sync_lift keeps on the server: nothing biometric, no path.
export function syncRecord(a: Analysis, sub: ClipSubmission, analysedAt: Date): SyncLiftInput {
  const extras = a as Analysis & Extras;
  return {
    movement: sub.movement,
    loadKg: sub.loadKg ?? null,
    made: detectedMade(a),
    cue: a.failure ? null : deviceCue(a),
    noCueCode: a.noCueReason?.code ?? null,
    startClass: extras.startClass ?? null,
    yawBucket: extras.yawBucket ?? null,
    analysisVersion: a.analysisVersion ?? null,
    retestCueId: null,
    failureCode: a.failure ? (a.failure.code ?? a.failure.reason) : null,
    analysedAt: analysedAt.toISOString(),
  };
}

// 3.1: the phone decides. The paywall gate ran before this (submitClip reads the
// Keychain count and RevenueCat's cached plan), so there is no server round trip:
// the clip is trimmed and analysed on the phone, kept in Documents, counted, and
// its slim record queued for sync_lift. Works in airplane mode. Never throws: the
// outcome lands on the job. The lift is written to disk first (pendingLifts) and
// tracked when the one before it ends; resolves once this lift has ended.
export function startDeviceLift(sub: ClipSubmission & { uri: string }): Promise<void> {
  const liftId = randomUUID();
  usePendingLifts.getState().add({ liftId, sub, at: new Date().toISOString() });
  const ended = new Promise<void>((resolve) => ends.set(liftId, resolve));
  pumpDeviceLifts();
  return ended;
}

const ends = new Map<string, () => void>();

// A clip Track was pressed on at the weekly cap: kept on disk, as the cap sheet promises, and tracked before any
// clip picked after it once the lifter goes Pro or the week's free video is back (#247).
export function holdDeviceLift(sub: ClipSubmission & { uri: string }): void {
  usePendingLifts.getState().add({ liftId: randomUUID(), sub, at: new Date().toISOString(), held: true });
}

// Lets the held lifts the gate now allows through, oldest first, and tracks them. True when one was let through.
export function trackHeldLifts(now: Date = new Date()): boolean {
  let released = false;
  for (const item of usePendingLifts.getState().items) {
    if (!item.held) continue;
    const ahead = usePendingLifts.getState().items.filter((i) => !i.held).length;
    if (gateFor(usePurchases.getState().tier, useUsage.getState().usage, now, ahead) !== 'ok') break;
    usePendingLifts.getState().update(item.liftId, { held: false });
    released = true;
  }
  pumpDeviceLifts();
  return released;
}

let gaveUp: string | null = null;

// Starts the oldest lift waiting when none is tracking. One that already ended the app MAX_STARTS times is dropped
// with its failure sent (30-11-2026: two lifters' apps died on the same clip at every launch, and nothing said so);
// its clip stays, so the failure screen can offer to send it to us.
function pumpDeviceLifts(): void {
  if (running) return;
  const next = usePendingLifts.getState().items.find((i) => !i.held);
  if (!next) return;
  if ((next.starts ?? 0) >= MAX_STARTS) {
    usePendingLifts.getState().remove(next.liftId);
    track(EVENTS.ANALYSIS_FAILED, { movement: next.sub.movement, code: 'gave_up', starts: next.starts ?? 0 });
    gaveUp = next.liftId;
    ends.get(next.liftId)?.();
    ends.delete(next.liftId);
    return pumpDeviceLifts();
  }
  const liftId = next.liftId;
  const done = runDeviceLift(next).finally(() => {
    usePendingLifts.getState().remove(liftId);
    if (running?.liftId === liftId) running = null;
    if (cancelledRun === liftId) cancelledRun = null;
    ends.get(liftId)?.();
    ends.delete(liftId);
    // the next one a moment later, so the screens see this one end before its job is replaced; a held one goes
    // now if this lift left the week's free video unused
    setTimeout(() => trackHeldLifts(), 0);
  });
  running = { liftId, done };
}

// At launch and whenever the app is back in front: a lift still on disk with nothing tracking it is one the app was
// killed in the middle of (or never got to), and is tracked now. One that is still tracking in this process (the app
// was only in the background, iOS 26's continued run) is left alone: running is set, and nothing starts twice. A held
// one goes once the week's free video is back (the count read from disk first, so it is never let through early).
// At launch: what an earlier run left in the caches goes, unless a lift is still waiting to be tracked (killed
// mid-track, or held at the weekly cap). Its picked clip and its prepared copy live in those same caches, so
// sweeping first made the resume fail and the lift vanish with no word.
export async function sweepClipCacheAtLaunch(): Promise<void> {
  await whenHydrated(usePendingLifts);
  if (usePendingLifts.getState().items.length === 0) sweepClipCache();
}

// Resolves to the id of a lift given up on just now, for the caller to show its failure, else null.
export async function resumeDeviceLifts(): Promise<string | null> {
  await Promise.all([whenHydrated(usePendingLifts), whenHydrated(useUsage)]);
  trackHeldLifts();
  const id = gaveUp;
  gaveUp = null;
  return id;
}

async function runDeviceLift(item: PendingLift): Promise<void> {
  const { liftId, sub } = item;
  const jobId = `job-${liftId}`;
  // a run only ever writes to its own job, never to one started after it
  const patch = (fields: Partial<Job>) => {
    if (usePipeline.getState().job?.id === jobId) usePipeline.getState().patch(fields);
  };
  usePipeline.getState().start({
    id: jobId,
    movement: sub.movement,
    status: 'preparing',
    liftId,
    prepared: 0,
    sent: 0,
    total: 0,
    uploadUrl: null,
    error: null,
    maxS: null,
    uri: sub.uri,
    device: true,
    stage: null,
    fraction: 0,
  });
  const startedAt = Date.now();
  // the plate found on one frame and checked by the lifter (4.0.3 on): taken or adjusted, skipped, or never asked
  // for (4.0.2: the tracker finds the plate itself, and a mark comes only from adjusting it afterwards)
  const mark = sub.plateMark ? 'made' : findPlateSupported() ? 'skipped' : 'not_asked';
  const starts = (item.starts ?? 0) + 1;
  usePendingLifts.getState().update(liftId, { starts });
  track(EVENTS.TRACK_STARTED, { source: sub.source, mark, ...(starts > 1 ? { resumed: starts - 1 } : {}) });
  let prepared: string | null = null;
  activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
  try {
    void syncConsent().catch(() => undefined);
    rememberClip(liftId, sub.uri, sub.trim.start);
    // a lift the app was killed in the middle of starts again from the copy it had already prepared
    const clip = item.prepared && new File(item.prepared.uri).exists ? item.prepared : await prepareClip(sub.uri, sub.trim, (p) => patch({ prepared: p }));
    prepared = clip.uri;
    usePendingLifts.getState().update(liftId, { prepared: { uri: clip.uri, fps: clip.fps } });
    patch({ status: 'analysing', prepared: 1 });
    // the mark was made atS into the trimmed clip: that is this frame of the prepared one
    const marked = sub.plateMark ? { ...sub.plateMark, frame: Math.max(0, Math.round((sub.plateMark.atS ?? 0) * (clip.fps || 30))) } : null;
    const loop = await analyseLoop(clip.uri, sub.movement, liftId, (stage, fraction) => patch({ stage, fraction }), () => cancelledRun === liftId, marked, sub.plateSkipped === true, clip.fps);
    const analysis = finishAnalysis(parseAnalysis(loop.analysis), liftId, sub);
    const local = saveLocalLift(liftId, analysis, loop.tracePath, loop.stills, loop.body);
    // 4.0: the clip stays on the phone with its lift (the player draws on the real video); deleted with the lift.
    keepClip(liftId, clip.uri);
    // kept with its lift now: a relaunch from here on must not track (and count) it again
    usePendingLifts.getState().remove(liftId);
    // the picker's copy of an imported clip is not needed once the lift has its own; a failed lift keeps it for Try again
    if (!local.failure) discardPickedCopy(sub.uri);
    if (!local.failure) rememberLiftShape(liftId, { analysis: local, body: loop.body ?? null });
    prepared = null;
    const now = new Date();
    // A free video is used only when the lifter got what they came for: a path drawn on the lift (the bar's, or the
    // hip trail of a hanging movement). A result with the body alone leaves the week's video for another try.
    if (!local.failure && (local.reps[0]?.path.length ?? 0) > 0) await countLift(now);
    const record = syncRecord(local, sub, now);
    void scheduleFeedbackNotification();
    void queueLiftSync({ id: liftId, lift: record });
    if (local.failure) {
      track(EVENTS.ANALYSIS_FAILED, { movement: sub.movement, code: record.failureCode ?? 'unknown' });
      patch({ status: 'failed', error: 'analysis_failed', result: local });
    } else {
      if ((local.reps[0]?.path.length ?? 0) > 0) void cancelFirstLiftNudges().catch(() => undefined);
      track(EVENTS.TRACK_COMPLETED, { seconds: Math.round((Date.now() - startedAt) / 1000), frames: local.video.frameCount, has_bar_path: hasBarPath(local), mark });
      track(EVENTS.ANALYSIS_COMPLETED, { movement: sub.movement, cue_confidence: local.cue?.confidence ?? 'none', no_cue_code: record.noCueCode ?? 'none', made: record.made ?? 'unknown' });
      patch({ status: 'done', result: local });
    }
    void notifyLiftReady(liftId, !!local.failure);
  } catch (e) {
    // the lifter's own Cancel already sends track_cancelled: counted here too, it read as a tracking failure,
    // and so did whatever its last pass broke on afterwards
    const code = cancelledRun === liftId ? 'cancelled' : e instanceof ClipTooLongError ? 'clip_too_long' : nativeCode(e);
    if (code !== 'cancelled') track(EVENTS.ANALYSIS_FAILED, { movement: sub.movement, code });
    if (e instanceof ClipTooLongError) patch({ status: 'failed', error: 'clip_too_long', maxS: e.maxS });
    else if (code === 'cancelled' || code === MODELS_UNAVAILABLE) patch({ status: 'failed', error: code });
    else patch({ status: 'failed', error: 'analysis_failed', failureReason: failureReason(code), failureDetail: e instanceof Error ? e.message : String(e) });
  } finally {
    deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    if (prepared) discardPrepared(prepared);
  }
}

// The lifter adjusted the plate on a lift already tracked: its kept clip is tracked again from that mark and the
// result replaces the old one. It uses no free lift, and a run that fails leaves the lift as it was.
export function retrackLift(liftId: string, movement: Movement, plateMark: PlateMark & { frame: number }): Promise<void> | null {
  const uri = localClipUri(liftId);
  if (!uri || running) return null;
  const done = runRetrack(liftId, uri, movement, plateMark).finally(() => {
    if (running?.liftId === liftId) running = null;
    if (cancelledRun === liftId) cancelledRun = null;
    // a lift tracked while this one ran waited for it
    setTimeout(() => trackHeldLifts(), 0);
  });
  running = { liftId, done };
  return done;
}

async function runRetrack(liftId: string, uri: string, movement: Movement, plateMark: PlateMark & { frame: number }): Promise<void> {
  const jobId = `job-${Date.now()}`;
  const patch = (fields: Partial<Job>) => {
    if (usePipeline.getState().job?.id === jobId) usePipeline.getState().patch(fields);
  };
  usePipeline.getState().start({ id: jobId, movement, status: 'analysing', liftId, prepared: 1, sent: 0, total: 0, uploadUrl: null, error: null, maxS: null, uri, device: true, stage: null, fraction: 0 });
  track(EVENTS.TRACK_STARTED, { source: 'adjust', mark: 'made' });
  const startedAt = Date.now();
  activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
  try {
    const before = await readLocalAnalysis(liftId);
    const loop = await analyseLoop(uri, movement, liftId, (stage, fraction) => patch({ stage, fraction }), () => cancelledRun === liftId, plateMark, false, before?.video?.fps);
    const parsed = parseAnalysis(loop.analysis);
    const analysis: Analysis = { ...parsed, id: liftId, movement, ...(before?.loadKg != null ? { loadKg: before.loadKg } : {}) };
    if (analysis.failure) {
      track(EVENTS.ANALYSIS_FAILED, { movement, code: analysis.failure.code ?? analysis.failure.reason });
      patch({ status: 'failed', error: 'analysis_failed', result: analysis });
      return;
    }
    const local = saveLocalLift(liftId, analysis, loop.tracePath, loop.stills, loop.body);
    rememberLiftShape(liftId, { analysis: local, body: loop.body ?? null });
    track(EVENTS.TRACK_COMPLETED, { seconds: Math.round((Date.now() - startedAt) / 1000), frames: local.video.frameCount, has_bar_path: hasBarPath(local), mark: 'made' });
    patch({ status: 'done', result: local });
  } catch (e) {
    const code = nativeCode(e);
    track(EVENTS.ANALYSIS_FAILED, { movement, code });
    if (code === 'cancelled' || code === MODELS_UNAVAILABLE) patch({ status: 'failed', error: code });
    else patch({ status: 'failed', error: 'analysis_failed', failureReason: failureReason(code), failureDetail: e instanceof Error ? e.message : String(e) });
  } finally {
    deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
  }
}

// A lift that got its path uses one of the free lifts (or this month's fair use):
// the local count, and the Keychain copy that outlives a reinstall.
async function countLift(now: Date): Promise<void> {
  useUsage.getState().record(usePurchases.getState().tier, now);
  // the week's last free video: tell the lifter on Monday that it is back
  if (usePurchases.getState().tier === 'free' && freeLeft(useUsage.getState().usage, now) <= 0) void scheduleFreeVideoBack(nextWeekStart(now));
  await writeFreeUsed(useUsage.getState().usage.lifetime);
}
