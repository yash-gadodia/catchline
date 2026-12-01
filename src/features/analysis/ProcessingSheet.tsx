import { useEffect, type ReactNode } from 'react';
import { Image, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../../components/Pressable';
import Text from '../../components/Text';
import { useVideoPlayer, VideoView } from 'expo-video';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { Analysis } from '../../analysis/types';
import { formatWait } from '../../analysis/format';
import { keyFrameForPhase, repByIndex } from '../../analysis/timeline';
import Btn from '../../components/Btn';
import Sheet from '../../components/Sheet';
import { colors, shape, space, stroke } from '../../design/tokens';
import { display, fontFamily, type } from '../../design/typography';
import { impact, success } from '../../lib/haptics';
import Stage from './Stage';
import ProcessingPath from './ProcessingPath';
import { t } from '../../i18n';

// One line of the wait: what the phone has done, is doing, or will do next.
export type WaitStep = { label: string; state: 'done' | 'active' | 'pending' };

export type ProcessingState = 'progress' | 'long' | 'done' | 'too_long' | 'offline';

// One analysis on the single production worker takes about this long; jobs are serial.
export const EXPECTED_ANALYSIS_S = 150;

const PROCESSING_ART = require('../../../assets/art/processing-backdrop.png');

type Props = {
  analysis: Analysis | null;
  clipUri?: string | number | null;
  reduceMotion?: boolean;
  meta?: string;
  // What the phone is doing right now, in plain words, and how far through it is (0..1) when that is known.
  doing?: string;
  // the steps of an on-device run, in order, in place of the single line (LiveProcessing)
  steps?: WaitStep[];
  progress?: number | null;
  maxS?: number;
  state: ProcessingState;
  step: number;
  elapsed: number;
  etaSeconds?: number;
  onServer?: boolean;
  ahead?: number;
  onHide: () => void;
  // On-device analysis: the lifter can stop the run (the lift is refunded) instead of hiding it.
  onCancel?: () => void;
  onNotify: () => void;
  // On-device analysis, notifications not asked for yet: "Tell me when it's done", with the notification it brings.
  onTellMe?: () => void;
  onKeepWaiting: () => void;
  onSee: () => void;
  onTrim?: () => void;
  // On-device analysis: the models could not be fetched; the lift was refunded, retry sends the clip again.
  onRetry?: () => void;
};

export default function ProcessingSheet({ analysis, clipUri, reduceMotion, meta, doing, steps, progress, maxS, state, step, elapsed, etaSeconds = EXPECTED_ANALYSIS_S, onServer, ahead, ...on }: Props) {
  const { width, height } = useWindowDimensions();
  const box = { width, height };
  const systemReduce = useReducedMotion();
  const reduce = reduceMotion ?? systemReduce;
  useEffect(() => {
    if (state === 'done') success();
  }, [state]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID={`processing-${state}`}>
      {state === 'progress' ? (
        <ProgressBackdrop clipUri={clipUri} step={step} reduce={reduce} box={box} />
      ) : analysis ? (
        <Backdrop analysis={analysis} state={state} box={box} />
      ) : (
        <View style={{ width, height, backgroundColor: colors.surface }} />
      )}
      {state === 'progress' ? (
        <InProgress
          doing={doing}
          steps={steps}
          progress={progress}
          meta={meta ?? formatWait(etaSeconds)}
          note={onServer ? <Queue etaSeconds={etaSeconds} ahead={ahead} /> : null}
          onHide={on.onHide}
          onCancel={on.onCancel}
          onTellMe={on.onTellMe}
        />
      ) : null}
      {state === 'offline' ? (
        <Sheet testID="sheet-offline">
          <Header title={t('analysis.processing.offlineTitle')} meta="" strong />
          <Text style={{ color: colors.text2, ...type.body }}>{t('analysis.processing.offlineBody')}</Text>
          <Btn onPress={on.onRetry ?? on.onHide} testID="retry">
            {t('analysis.processing.retry')}
          </Btn>
          <Btn kind="secondary" onPress={on.onHide} testID="cancel-offline">
            {t('analysis.processing.cancel')}
          </Btn>
        </Sheet>
      ) : null}
      {state === 'too_long' ? (
        <Sheet testID="sheet-too-long">
          <Header title={t('analysis.processing.tooLongTitle')} meta={maxS ? t('analysis.processing.maxSeconds', { max: maxS }) : ''} strong />
          <Text style={{ color: colors.text2, ...type.body }}>
            {maxS ? t('analysis.processing.tooLongBodyMax', { max: maxS }) : t('analysis.processing.tooLongBody')}
          </Text>
          <Btn onPress={on.onTrim ?? on.onHide} testID="trim-clip">
            {t('analysis.processing.trim')}
          </Btn>
          <Btn kind="secondary" onPress={on.onHide} testID="cancel-send">
            {t('analysis.processing.cancel')}
          </Btn>
        </Sheet>
      ) : null}
      {state === 'long' ? (
        <Sheet testID="sheet-long">
          <Header title={t('analysis.processing.longTitle')} meta={`${Math.round(elapsed)} s`} strong />
          <View style={{ marginTop: -space.s2 }}>
            <Queue etaSeconds={etaSeconds} ahead={ahead} />
          </View>
          <Text style={{ color: colors.text2, ...type.body }}>
            {t('analysis.processing.longBody')}
          </Text>
          <Btn onPress={on.onNotify} testID="notify-me">
            {t('analysis.processing.notifyMe')}
          </Btn>
          <TextLink onPress={on.onKeepWaiting} testID="keep-waiting">
            {t('analysis.processing.keepWaiting')}
          </TextLink>
        </Sheet>
      ) : null}
      {state === 'done' && analysis ? (
        <Sheet testID="sheet-done">
          <Text style={{ color: colors.text, ...type.title }}>
            {t('analysis.processing.done')}
          </Text>
          <Btn
            onPress={() => {
              impact('heavy');
              on.onSee();
            }}
            testID="see-it"
          >
            {t('analysis.processing.seeIt')}
          </Btn>
        </Sheet>
      ) : null}
    </View>
  );
}

// Behind the progress: the lifter's own clip, playing, when it is still on the phone
// (no drawn path: it could not match their bar), else the silhouette with its bar
// path drawing in phase by phase.
function ProgressBackdrop({
  clipUri,
  step,
  reduce,
  box,
}: {
  clipUri?: string | number | null;
  step: number;
  reduce: boolean;
  box: { width: number; height: number };
}) {
  const layer = { position: 'absolute', left: 0, top: 0, width: box.width, height: box.height } as const;
  return (
    <View pointerEvents="none" style={layer} testID="processing-art-layer">
      {clipUri ? (
        <>
          <ClipLayer uri={clipUri} reduce={reduce} box={box} />
        </>
      ) : (
        <>
          <Image testID="processing-art" source={PROCESSING_ART} resizeMode="cover" style={layer} />
          <ProcessingPath step={step} reduce={reduce} box={box} />
        </>
      )}
    </View>
  );
}

function ClipLayer({ uri, reduce, box }: { uri: string | number; reduce: boolean; box: { width: number; height: number } }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = !reduce;
    if (!reduce) p.play();
  });
  return (
    <View testID="processing-clip" style={{ position: 'absolute', left: 0, top: 0, width: box.width, height: box.height, opacity: 0.8 }}>
      <VideoView player={player} style={{ width: box.width, height: box.height }} contentFit="cover" nativeControls={false} allowsVideoFrameAnalysis={false} />
    </View>
  );
}

function Backdrop({ analysis, state, box }: { analysis: Analysis; state: ProcessingState; box: { width: number; height: number } }) {
  const rep = repByIndex(analysis, analysis.cue?.evidence.rep ?? analysis.bestRepIndex);
  const bg =
    state === 'done'
      ? keyFrameForPhase(rep, 'catch') ?? rep.keyFrames[rep.keyFrames.length - 1]
      : keyFrameForPhase(rep, 'first_pull') ?? rep.keyFrames[0];
  const src = { width: analysis.video.width, height: analysis.video.height };
  return (
    <Stage
      src={src}
      box={box}
      focus={{ x: 0.5, y: 0.45 }}
      layers={[{ image: bg.image, gray: state !== 'done', opacity: state === 'done' ? 0.6 : 0.35 }]}
    />
  );
}

function Header({ title, meta, strong }: { title: string; meta: string; strong?: boolean }) {
  return (
    // the estimate wraps under a long title (French, German) instead of running into it
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.s3 }} testID="processing-header">
      <Text style={{ color: colors.text, ...type.title, flexShrink: 1 }}>{title}</Text>
      <Text
        style={{
          color: strong ? colors.text : colors.text2,
          ...type.readout,
          fontFamily: strong ? fontFamily.monoMedium : fontFamily.mono,
        }}
      >
        {meta}
      </Text>
    </View>
  );
}

function Queue({ etaSeconds, ahead }: { etaSeconds: number; ahead?: number }) {
  const mono = { color: colors.text2, ...type.readout } as const;
  return (
    <View style={{ gap: 2 }}>
      <Text style={mono}>{t('analysis.processing.usually', { wait: formatWait(etaSeconds) })}</Text>
      {ahead ? <Text style={mono}>{t('analysis.processing.ahead', { count: ahead })}</Text> : null}
    </View>
  );
}

function InProgress({
  doing,
  steps,
  progress,
  meta,
  note,
  onHide,
  onCancel,
  onTellMe,
}: {
  doing?: string;
  steps?: WaitStep[];
  progress?: number | null;
  meta: string;
  note: ReactNode;
  onHide: () => void;
  onCancel?: () => void;
  onTellMe?: () => void;
}) {
  const pct = progress == null ? null : Math.round(Math.min(Math.max(progress, 0), 1) * 100);
  const roomy = useWindowDimensions().height >= 750;
  return (
    <Sheet testID="sheet-progress">
      <Header title={t('analysis.processing.watching')} meta={meta} />
      {note ? <View style={{ marginTop: -space.s2 }}>{note}</View> : null}
      {pct === null ? null : (
        <View style={{ gap: space.s2 }}>
          <Text testID="processing-pct" style={[display(56), { color: colors.text }]}>{`${pct}%`}</Text>
          <View testID="processing-bar" accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} style={{ height: 3, backgroundColor: colors.hairline }}>
            <View style={{ height: 3, width: `${pct}%`, backgroundColor: colors.text }} />
          </View>
        </View>
      )}
      {steps ? (
        <View testID="processing-steps" style={{ gap: space.s2 }}>
          {steps.map((step) => (
            <View key={step.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
              {step.state === 'active' ? <Pulse /> : <View style={{ width: 9, height: 9, backgroundColor: step.state === 'done' ? colors.text : colors.hairline }} />}
              <Text testID={`processing-step-${step.state}`} style={{ flex: 1, color: step.state === 'pending' ? colors.text3 : colors.text, ...type.body }}>
                {step.label}
              </Text>
            </View>
          ))}
          <Text style={{ color: colors.text2, ...type.callout }}>{t('analysis.processing.step.then')}</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
          <Pulse />
          <Text testID="processing-doing" style={{ flex: 1, color: colors.text, ...type.body }}>
            {doing ?? t('analysis.processing.tracking')}
          </Text>
        </View>
      )}
      {onTellMe ? (
        <View testID="tell-me" style={{ gap: space.s3 }}>
          {/* on a short phone the steps above leave room for the button only */}
          {roomy ? (
            <View testID="tell-me-preview" style={{ borderWidth: stroke.hairline, borderColor: colors.hairline, ...shape.control, padding: space.s3, gap: 2 }}>
              <Text style={{ color: colors.text3, ...type.small }}>{t('analysis.processing.tellMePreview')}</Text>
              <Text style={{ color: colors.text, ...type.callout, fontFamily: fontFamily.bodyMedium }}>{t('notifications.ready.title')}</Text>
              <Text style={{ color: colors.text2, ...type.callout }}>{t('notifications.ready.body')}</Text>
            </View>
          ) : null}
          <Btn kind="secondary" compact onPress={onTellMe} testID="tell-me-button">
            {t('analysis.processing.tellMe')}
          </Btn>
        </View>
      ) : null}
      <View style={{ alignItems: 'center', gap: 2 }}>
        <TextLink onPress={onCancel ?? onHide} testID={onCancel ? 'cancel' : 'hide'}>
          {onCancel ? t('analysis.processing.cancel') : t('analysis.processing.hide')}
        </TextLink>
        <Text style={{ color: colors.text2, ...type.small, textAlign: 'center' }}>
          {onCancel ? t('analysis.processing.cancelNote') : t('analysis.processing.background')}
        </Text>
      </View>
    </Sheet>
  );
}

function Pulse() {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.35, { duration: 500 }), withTiming(1, { duration: 500 })), -1);
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.flare }, style]} />;
}

function TextLink({ children, onPress, testID }: { children: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="button" style={{ height: 44, justifyContent: 'center', alignItems: 'center' }}>
      <Text style={{ color: colors.text, ...type.label }}>{children}</Text>
    </Pressable>
  );
}
