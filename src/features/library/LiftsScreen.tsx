import { backendEnabled } from '../../data/backend';
import { usePurchases } from '../purchases/usePurchases';
import { useVideosLeft, useVideosTotal } from '../paywall/hooks';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Pressable } from '../../components/Pressable';
import Text from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import Btn from '../../components/Btn';
import Row from '../../components/Row';
import SmallCaps from '../../components/SmallCaps';
import { colors, control, shape, space, stroke, textScale } from '../../design/tokens';
import { display, fontFamily, type } from '../../design/typography';
import { byDay, byKind, freeVideosLabel, liftDetail, liftTime, liftTitle } from './derive';
import { formatLoad } from '../../analysis/format';
import { useOnboarding } from '../onboarding/store';
import { detailsOf, matchesSearch, useLiftDetails } from './liftDetails';
import { kindsOf, liftKind, useLiftNames, useLiftsView } from './liftNames';
import { fastestOfKind, useKnownPeaks } from './speedStory';
import { EVENTS, track } from '../../lib/analytics';
import FadeRow from '../analysis/FadeRow';
import { t } from '../../i18n';
import { useLibrary } from './repository';
import type { Lift } from './types';
import { learnOpen } from '../learn/lifts';
import { Frame, ImportButton, Pulse, Title, Underlined } from './ui';

export type LiftsNav = {
  onOpen: (lift: Lift) => void;
  onUnlock: () => void;
  onRecord: () => void;
  onImport: () => void;
  onDelete: (lift: Lift) => void;
  onDetails: (lift: Lift) => void;
};

// Fewer lifts than this fit on a screen or two, where looking is quicker than typing.
export const SEARCH_MIN = 8;

export default function LiftsScreen({ nav }: { nav: LiftsNav }) {
  const insets = useSafeAreaInsets();
  const units = useOnboarding((s) => s.units);
  const lib = useLibrary();
  const tier = usePurchases((s) => s.tier);
  const freeTotal = useVideosTotal();
  const used = freeTotal - useVideosLeft();
  // With a backend, the live plan, so a purchase shows at once, not after the next library sync.
  // the kinds of lift in the list (Snatch, Clean and jerk): one tap keeps the list to a kind
  const shapes = useLiftNames((n) => n.shapes);
  const idOf = (l: Lift) => l.analysisId ?? l.id;
  const chosen = useLiftNames((n) => n.chosen);
  const kindOf = (l: Lift) => (l.status === 'done' ? liftKind(shapes, idOf(l), chosen) : null);
  // each tracked lift's peak bar speed, and which is the fastest of its kind
  const peaks = useKnownPeaks(lib.lifts);
  const fastest = fastestOfKind(lib.lifts, { shapes, chosen }, peaks);
  const kinds = kindsOf(shapes, lib.lifts.filter((l) => l.status === 'done').map(idOf), chosen);
  // one group per kind of lift, once any lift has a kind; the history by day otherwise
  const grouped = useLiftsView((v) => v.by) === 'kind' && kinds.length > 0;
  const [only, setOnly] = useState<string | null>(null);
  const kind = !grouped && only && kinds.includes(only) ? only : null;
  const details = useLiftDetails((d) => d.details);
  const [query, setQuery] = useState('');
  const searchable = lib.lifts.length >= SEARCH_MIN;
  const q = searchable ? query.trim() : '';
  const ofKind = kind ? lib.lifts.filter((l) => kindOf(l) === kind) : lib.lifts;
  // the search reads what the row shows (name, kind, tags, note, load in the lifter's units), with or without the space, with a
  // decimal point or comma
  const shown = q
    ? ofKind.filter((l) => {
        const d = detailsOf(details, idOf(l));
        const text = l.loadKg != null ? formatLoad(l.loadKg, units) : null;
        const load = text ? [text, text.replace(' ', ''), text.replace(',', '.').replace(' ', '')] : [];
        return matchesSearch(q, [d.name, kindOf(l), ...d.tags, d.note, liftDetail(l), ...load]);
      })
    : ofKind;
  const chip = freeVideosLabel(backendEnabled() ? { plan: tier === 'free' ? 'free' : 'paid', freeVideosUsed: used } : lib, backendEnabled() ? freeTotal : undefined);
  const header = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.s3 }}>
      <Title>{t('library.tabs.lifts')}</Title>
      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: space.s3 }}>
        {chip ? (
          <Pressable onPress={nav.onUnlock} testID="free-chip" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: colors.text2, ...type.readout }}>{chip}</Text>
          </Pressable>
        ) : null}
        {/* with Learn a tab the bar has no +: it is here, except on the empty screen, whose first button it is */}
        {learnOpen() && lib.lifts.length > 0 ? <ImportButton onPress={nav.onImport} testID="lifts-import" /> : null}
      </View>
    </View>
  );

  if (lib.lifts.length === 0) {
    return (
      // scrolls, so at the largest text sizes the buttons stay reachable instead of sliding under the tab bar
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space.s3, paddingHorizontal: space.gutter, paddingBottom: space.s6 }}
        testID="lifts-empty"
      >
        {header}
        <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.s5, paddingTop: space.s5 }}>
          <SideOnDiagram />
          <Text style={[display(32), { color: colors.text, textAlign: 'center' }]}>{t('library.lifts.emptyTitle')}</Text>
          <Text style={{ color: colors.text2, ...type.callout, textAlign: 'center' }}>
            {t('library.lifts.emptyBody')}
          </Text>
          <View style={{ alignSelf: 'stretch', gap: space.s3 }}>
            <Btn onPress={nav.onImport} testID="empty-import">
              {t('library.lifts.import')}
            </Btn>
            <Btn kind="secondary" onPress={nav.onRecord} testID="empty-record">
              {t('library.lifts.record')}
            </Btn>
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + space.s3, paddingHorizontal: space.gutter, paddingBottom: space.s6, gap: space.s4 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      testID="lifts"
    >
      {header}
      {searchable ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: control.compactHeight, borderWidth: stroke.hairline, borderColor: colors.hairline, ...shape.control }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('library.search.placeholder')}
            placeholderTextColor={colors.text3}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={t('library.search.placeholder')}
            maxFontSizeMultiplier={textScale.max}
            testID="lift-search"
            // a TextInput takes no lineHeight: on iOS it shifts the caret and the text
            style={{ flex: 1, alignSelf: 'stretch', paddingHorizontal: space.s3, color: colors.text, fontFamily: type.callout.fontFamily, fontSize: type.callout.fontSize }}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel={t('library.search.clear')}
              testID="lift-search-clear"
              style={{ width: control.compactHeight, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ ...type.button, color: colors.text2 }}>×</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {kinds.length > 0 ? (
        <View testID="lifts-view" style={{ flexDirection: 'row', gap: space.s2 }}>
          {(['day', 'kind'] as const).map((by) => (
            <Pressable
              key={by}
              testID={`lifts-by-${by}`}
              accessibilityRole="button"
              accessibilityState={{ selected: grouped === (by === 'kind') }}
              onPress={() => {
                useLiftsView.setState({ by });
                track(EVENTS.LIFTS_GROUPED, { by });
              }}
              style={{ minHeight: control.chipHeight, paddingHorizontal: space.s3, paddingVertical: space.s1, justifyContent: 'center', borderWidth: stroke.hairline, borderColor: grouped === (by === 'kind') ? colors.text : colors.hairline, ...shape.control }}
            >
              <Text style={{ ...type.caption, color: grouped === (by === 'kind') ? colors.text : colors.text2 }}>{t(by === 'day' ? 'library.lifts.byDate' : 'library.lifts.byKind')}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {!grouped && kinds.length > 1 ? (
        <View style={{ marginHorizontal: -space.gutter }}>
          <FadeRow testID="kind-filter" contentContainerStyle={{ gap: space.s2, paddingHorizontal: space.gutter }}>
            {[null, ...kinds].map((k) => (
              <Pressable
                key={k ?? 'all'}
                testID={`kind-${k ?? 'all'}`}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === k }}
                onPress={() => setOnly(k)}
                style={{ minHeight: control.chipHeight, paddingHorizontal: space.s3, paddingVertical: space.s1, justifyContent: 'center', borderWidth: stroke.hairline, borderColor: kind === k ? colors.text : colors.hairline, ...shape.control }}
              >
                <Text style={{ ...type.caption, color: kind === k ? colors.text : colors.text2 }}>{k ?? t('library.lifts.allKinds')}</Text>
              </Pressable>
            ))}
          </FadeRow>
        </View>
      ) : null}
      {q && shown.length === 0 ? (
        <View testID="lifts-no-match" style={{ paddingTop: space.s6, gap: space.s3, alignItems: 'flex-start' }}>
          <Text style={{ ...type.title, color: colors.text }}>{t('library.search.noneTitle')}</Text>
          <Text style={{ ...type.callout, color: colors.text2 }}>{t(kind ? 'library.search.noneInKind' : 'library.search.none', { query: q, kind: kind ?? '' })}</Text>
          <Underlined onPress={() => setQuery('')} testID="lifts-no-match-clear">{t('library.search.clear')}</Underlined>
        </View>
      ) : null}
      {grouped
        ? byKind(shown, kindOf).map((g) => (
            <View key={g.kind ?? 'none'} testID={`kind-group-${g.kind ?? 'none'}`} style={{ gap: space.s2 }}>
              <SmallCaps>{`${g.label} · ${g.lifts.length}`}</SmallCaps>
              {g.kind === null ? (
                <Text testID="kind-sort-hint" style={{ ...type.small, color: colors.text2 }}>
                  {t('library.lifts.noKindHint')}
                </Text>
              ) : null}
              <View>
                {g.lifts.map((l) => (
                  <LiftRow key={l.id} lift={l} nav={nav} peak={peaks[idOf(l)]} fastest={fastest.has(idOf(l))} dated />
                ))}
              </View>
            </View>
          ))
        : byDay(shown).map((g) => (
            <View key={g.day} testID={`day-${g.day}`} style={{ gap: space.s2 }}>
              <SmallCaps>{g.label}</SmallCaps>
              <View>
                {g.lifts.map((l) => (
                  <LiftRow key={l.id} lift={l} nav={nav} peak={peaks[idOf(l)]} fastest={fastest.has(idOf(l))} />
                ))}
              </View>
            </View>
          ))}
    </ScrollView>
      {/* rows scroll under the clock and the battery otherwise */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: colors.bg }} testID="lifts-status-cover" />
    </View>
  );
}

// `dated`: the row sits under its kind, not its day, so it is titled by its date.
// `peak`: the lift's peak bar speed in m/s, when it has one. `fastest`: it is the fastest of its kind, said in words.
function LiftRow({ lift, nav, peak, fastest = false, dated = false }: { lift: Lift; nav: LiftsNav; peak?: number; fastest?: boolean; dated?: boolean }) {
  const units = useOnboarding((s) => s.units);
  const muted = lift.status === 'queued';
  // a tracked lift whose kind was read is titled by it, with the time moved to the line under
  const kind = useLiftNames((n) => (lift.status === 'done' ? liftKind(n.shapes, lift.analysisId ?? lift.id, n.chosen) : null));
  // the lifter's own name for it comes first; tags and the start of the note sit under the row's own lines
  const mine = useLiftDetails((d) => detailsOf(d.details, lift.analysisId ?? lift.id));
  const name = mine.name || (dated ? null : kind);
  const when = dated ? liftTitle(lift, units) : liftTime(lift, units);
  const detail = name ? [when, liftDetail(lift)].filter(Boolean).join(' · ') : liftDetail(lift);
  const thumb =
    lift.status === 'processing' ? (
      <Pulse>
        <View style={{ width: 48, height: 56, backgroundColor: colors.surface }} />
      </Pulse>
    ) : lift.status === 'failed' ? (
      <View style={{ width: 48, height: 56, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.text3, ...type.label, fontFamily: fontFamily.mono }}>?</Text>
      </View>
    ) : (
      <Frame image={lift.thumb} width={48} height={56} opacity={muted ? 0.4 : 1} testID="lift-thumb" />
    );
  return (
    <Row onPress={() => nav.onOpen(lift)} onLongPress={() => nav.onDelete(lift)} testID={`lift-${lift.id}`} divider="top" style={{ gap: space.s4, paddingVertical: space.s3 }}>
      {thumb}
      <View style={{ flex: 1, gap: 2 }}>
        <Text testID={`lift-title-${lift.id}`} style={{ color: muted ? colors.text2 : colors.text, ...type.button }}>
          {name ?? when}
        </Text>
        {detail ? (
          <Text testID={`lift-detail-${lift.id}`} numberOfLines={1} style={{ color: colors.text2, ...type.readout }}>
            {detail}
          </Text>
        ) : null}
        {mine.tags.length > 0 ? (
          <Text testID={`lift-tags-${lift.id}`} numberOfLines={1} style={{ color: colors.text, ...type.caption }}>
            {mine.tags.map((x) => `#${x}`).join('  ')}
          </Text>
        ) : null}
        {mine.note ? (
          <Text testID={`lift-note-${lift.id}`} numberOfLines={1} style={{ color: colors.text2, ...type.small }}>
            {mine.note.replace(/\s+/g, ' ')}
          </Text>
        ) : null}
      </View>
      {lift.status === 'done' && peak ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text testID={`lift-peak-${lift.id}`} style={{ ...type.readout, color: colors.text }}>
            {t('library.lifts.peak', { speed: peak.toFixed(2) })}
          </Text>
          {fastest ? (
            <Text testID={`lift-fastest-${lift.id}`} style={{ ...type.small, color: colors.text2 }}>
              {t('library.lifts.fastest')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {lift.status === 'done' ? (
        <Pressable
          onPress={() => nav.onDetails(lift)}
          accessibilityRole="button"
          accessibilityLabel={t('library.details.open')}
          hitSlop={space.s2}
          testID={`lift-details-${lift.id}`}
          style={{ width: control.chipHeight, height: control.compactHeight, alignItems: 'flex-end', justifyContent: 'center' }}
        >
          <Text style={{ ...type.button, color: colors.text2 }}>···</Text>
        </Pressable>
      ) : null}
      {lift.status === 'queued' ? <Underlined onPress={nav.onUnlock} testID={`unlock-${lift.id}`}>{t('library.lifts.unlock')}</Underlined> : null}
    </Row>
  );
}

function SideOnDiagram() {
  return (
    <Svg width={240} height={160} viewBox="0 0 240 160">
      <Line x1={0} y1={140} x2={240} y2={140} stroke={colors.hairline} />
      <Rect x={24} y={118} width={10} height={22} fill={colors.text} />
      <Rect x={20} y={130} width={18} height={10} fill={colors.hairline} />
      <G fill={colors.text} opacity={0.5}>
        <Circle cx={186} cy={56} r={7} />
        <Path d="M180 64 L192 64 L197 98 L192 128 L184 128 L185 106 L178 106 L175 128 L167 128 L172 98Z" />
        <Path d="M186 64 L208 52 L211 58 L190 70Z" />
        <Rect x={211} y={48} width={6} height={14} />
        <Rect x={164} y={48} width={6} height={14} />
      </G>
      <Line x1={38} y1={130} x2={166} y2={130} stroke={colors.flare} strokeWidth={1.5} />
      <SvgText x={84} y={124} fontFamily={fontFamily.display} fontSize={16} fill={colors.flare}>
        3–4 m
      </SvgText>
    </Svg>
  );
}
