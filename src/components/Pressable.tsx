import { forwardRef } from 'react';
import { Pressable as NativePressable, type PressableProps, type View } from 'react-native';
import { tapped } from '../lib/analytics';

// The app's Pressable: the same control, and a press or long press on one that has a testID is counted
// (analytics `tapped`).
export const Pressable = forwardRef<View, PressableProps>(function Pressable({ onPress, onLongPress, testID, ...rest }, ref) {
  return (
    <NativePressable
      ref={ref}
      testID={testID}
      onPress={
        onPress &&
        ((e) => {
          tapped(testID);
          onPress(e);
        })
      }
      onLongPress={
        onLongPress &&
        ((e) => {
          tapped(testID, true);
          onLongPress(e);
        })
      }
      {...rest}
    />
  );
});
