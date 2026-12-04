import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../../components/Pressable';
import Text from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Btn from '../../components/Btn';
import { colors, space } from '../../design/tokens';
import { type } from '../../design/typography';
import ClipPlayer, { useClipThumbs } from './ClipPlayer';
import type { Units } from '../onboarding/store';
import { Header, Underlined, WeightField } from './hud';
import type { Clip } from './store';
import Trimmer from './Trimmer';
import { MIN_TRIM_S, clampToTrim, trackEstimate, trimProblem, type Trim } from './trim';
import { maxDurationS } from './compress';
import { formatNumber, t } from '../../i18n';

export default function TrimScreen({
  clip,
  units,
  weight,
  onWeight,
  onCancel,
  onTrack,
}: {
  clip: Clip;
  units: Units;
  weight: string;
  onWeight: (w: string) => void;
  onCancel: () => void;
  onTrack: (trim: Trim) => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [trim, setTrim] = useState<Trim>(clip.trim);
  const [drag, setDrag] = useState<number | undefined>(undefined);
  const [head, setHead] = useState(trim.start);
  const [playing, setPlaying] = useState(true);
  // The preview takes what the trimmer, help and Track leave, so Track is on screen on a small phone (iPhone SE).
  const [previewH, setPreviewH] = useState(Math.min(Math.round(width * 1.08), 420));
  const thumbs = useClipThumbs(clip.uri, clip.durationS);
  const problem = trimProblem(trim);
  const estimate = trackEstimate(trim);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="trim-screen"
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}
    >
      <Header
        left={<Underlined onPress={onCancel} testID="trim-cancel">{t('capture.trim.cancel')}</Underlined>}
        center={<Text style={{ color: colors.text, ...type.button }}>{t('capture.trim.title')}</Text>}
        right={<WeightField value={weight} units={units} onChange={onWeight} />}
      />
      <Pressable
        onPress={() => setPlaying((p) => !p)}
        accessibilityRole="button"
        accessibilityLabel={playing ? t('capture.trim.pause') : t('capture.trim.play')}
        testID="trim-preview"
        onLayout={(e) => setPreviewH(Math.round(e.nativeEvent.layout.height))}
        style={{ flex: 1, overflow: 'hidden' }}
      >
        <ClipPlayer
          uri={clip.uri}
          trim={trim}
          durationS={clip.durationS}
          width={width}
          height={previewH}
          seekTo={drag ?? (playing ? undefined : head)}
          onTime={setHead}
          progress={false}
        />
      </Pressable>
      <View style={{ padding: space.gutter }}>
        <Trimmer
          durationS={clip.durationS}
          trim={trim}
          thumbs={thumbs}
          head={head}
          onChange={(next) => {
            setTrim(next);
            setHead((h) => clampToTrim(h, next));
          }}
          onHead={(at) => {
            setPlaying(false);
            setHead(at);
          }}
          onDrag={(handle, at) => setDrag(handle ? at : undefined)}
        />
        {problem === 'too_long' || problem === 'too_short' ? null : (
          <Text testID="trim-estimate" style={{ color: colors.text, ...type.callout, paddingTop: space.s3 }}>
            {t(estimate.unit === 's' ? 'capture.trim.estimateS' : 'capture.trim.estimateMin', { n: formatNumber(estimate.n) })}
          </Text>
        )}
        {problem ? (
          <Text testID="trim-problem" style={{ color: problem === 'long' ? colors.text2 : colors.flare, ...type.callout, paddingTop: problem === 'long' ? 0 : space.s3 }}>
            {problem === 'too_long'
              ? t('capture.trim.tooLong', { max: maxDurationS() })
              : problem === 'too_short'
                ? t('capture.trim.tooShort', { min: formatNumber(MIN_TRIM_S) })
                : t('capture.trim.long')}
          </Text>
        ) : null}
      </View>
      <Text style={{ color: colors.text2, ...type.callout, paddingHorizontal: space.gutter }}>{t('capture.trim.help')}</Text>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space.s5, paddingBottom: Math.max(insets.bottom, space.s4) + space.s2 }}>
        <Btn onPress={() => onTrack(trim)} disabled={problem === 'too_long' || problem === 'too_short'} testID="trim-track">
          {t('capture.trim.track')}
        </Btn>
      </View>
    </KeyboardAvoidingView>
  );
}
