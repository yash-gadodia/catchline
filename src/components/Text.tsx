import { Text as NativeText, type TextProps } from 'react-native';
import { textScale } from '../design/tokens';
import { tapped } from '../lib/analytics';

// The app's one Text. Dynamic Type grows it up to textScale.max; past that (iOS's accessibility sizes reach about
// 3x) rows, chips, the tab bar and the paywall card clipped into slivers or ran into each other. A caller can still
// pass its own maxFontSizeMultiplier.
export default function Text({ onPress, ...props }: TextProps) {
  // a link: a press on a Text that has a testID is counted like a button's
  const press =
    onPress &&
    ((e: Parameters<NonNullable<TextProps['onPress']>>[0]) => {
      tapped(props.testID);
      onPress(e);
    });
  return <NativeText maxFontSizeMultiplier={textScale.max} onPress={press} {...props} />;
}
