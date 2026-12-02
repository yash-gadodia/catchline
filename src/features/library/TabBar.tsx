import { View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import Text from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space } from '../../design/tokens';
import { fontFamily, type } from '../../design/typography';
import { t } from '../../i18n';
import { ImportButton } from './ui';

export type TabName = 'index' | 'learn' | 'me';

const LIFTS = { name: 'index' as const, label: () => t('library.tabs.lifts') };
const LEARN = { name: 'learn' as const, label: () => t('library.tabs.learn') };
const YOU = { name: 'me' as const, label: () => t('library.tabs.you') };

export default function TabBar({
  active,
  learn = false,
  onTab,
  onImport,
}: {
  active: TabName;
  // the Learn tab, once it has lifts to show: three tabs, and the + moves from the centre to the trailing end, on
  // the screen gutter, under the thumb (between three tabs it sat off centre; at the top of Lifts it was a reach)
  learn?: boolean;
  onTab: (name: TabName) => void;
  onImport: () => void;
}) {
  const insets = useSafeAreaInsets();
  const tab = (t: { name: TabName; label: () => string }) => {
    const on = t.name === active;
    return (
      <Pressable
        key={t.name}
        onPress={() => onTab(t.name)}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        testID={`tab-${t.name}`}
        style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: on ? colors.text : colors.text2, ...type.caption, fontFamily: fontFamily.bodyMedium }}>
          {t.label()}
        </Text>
      </Pressable>
    );
  };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: colors.hairline,
        backgroundColor: colors.bg,
        paddingTop: 8,
        paddingBottom: Math.max(insets.bottom, 12),
        paddingHorizontal: 8,
      }}
    >
      {tab(LIFTS)}
      {learn ? null : (
        <View style={{ flex: 1, alignItems: 'center' }}>
          <ImportButton onPress={onImport} testID="tab-import" />
        </View>
      )}
      {learn ? tab(LEARN) : null}
      {tab(YOU)}
      {learn ? (
        <View style={{ marginLeft: space.s2, marginRight: space.s4 }}>
          <ImportButton onPress={onImport} testID="tab-import" />
        </View>
      ) : null}
    </View>
  );
}
