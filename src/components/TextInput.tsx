import { forwardRef } from 'react';
import { TextInput as NativeTextInput, type TextInputProps } from 'react-native';
import { fieldEdited } from '../lib/analytics';

// The app's TextInput: leaving a field that has a testID is counted (analytics `field_edited`), with whether it
// holds anything and never the text.
export const TextInput = forwardRef<NativeTextInput, TextInputProps>(function TextInput({ onEndEditing, testID, ...rest }, ref) {
  return (
    <NativeTextInput
      ref={ref}
      testID={testID}
      onEndEditing={(e) => {
        fieldEdited(testID, e.nativeEvent.text.trim().length > 0);
        onEndEditing?.(e);
      }}
      {...rest}
    />
  );
});
