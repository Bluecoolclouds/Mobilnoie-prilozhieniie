import {
  KeyboardAvoidingView as NativeKeyboardAvoidingView,
  Platform,
  ScrollView,
  ScrollViewProps,
  type KeyboardAvoidingViewProps as NativeKeyboardAvoidingViewProps,
} from 'react-native';
import {
  KeyboardAvoidingView as KeyboardControllerAvoidingView,
  KeyboardAwareScrollView,
  KeyboardAwareScrollViewProps,
} from 'react-native-keyboard-controller';

type Props = KeyboardAwareScrollViewProps & ScrollViewProps;
type KeyboardAvoidingViewCompatProps = {
  children?: React.ReactNode;
  style?: NativeKeyboardAvoidingViewProps['style'];
  behavior?: 'height' | 'padding' | 'translate-with-padding';
  keyboardVerticalOffset?: number;
};

export function KeyboardAvoidingViewCompat({
  children,
  behavior,
  ...props
}: KeyboardAvoidingViewCompatProps) {
  if (Platform.OS === 'web') {
    return (
      <NativeKeyboardAvoidingView
        {...props}
        behavior={behavior === 'translate-with-padding' ? undefined : behavior}
      >
        {children}
      </NativeKeyboardAvoidingView>
    );
  }
  return (
    <KeyboardControllerAvoidingView {...props} behavior={behavior}>
      {children}
    </KeyboardControllerAvoidingView>
  );
}

export function KeyboardAwareScrollViewCompat({
  children,
  keyboardShouldPersistTaps = 'handled',
  ...props
}: Props) {
  if (Platform.OS === 'web') {
    return (
      <ScrollView
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        {...props}
      >
        {children}
      </ScrollView>
    );
  }
  return (
    <KeyboardAwareScrollView
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      {...props}
    >
      {children}
    </KeyboardAwareScrollView>
  );
}
