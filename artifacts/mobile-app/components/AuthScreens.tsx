import React, { useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { useAuth, useSignIn, useSignUp } from '@clerk/expo';
import { Link, router } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import colors from '@/constants/colors';
import { typography } from '@/constants/typography';

const theme = colors.dark;
const meduhaMark = require('../assets/images/meduha-mark.png');

function errorText(error: unknown): string {
  if (!error || typeof error !== 'object') return 'Не удалось выполнить действие. Попробуйте ещё раз.';
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : 'Не удалось выполнить действие. Попробуйте ещё раз.';
}

function AuthPage({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 67) : insets.top;
  const bottomInset = Platform.OS === 'web' ? Math.max(insets.bottom, 34) : insets.bottom;

  return (
    <View style={styles.page}>
      <Pressable
        testID="close-auth"
        accessibilityRole="button"
        accessibilityLabel="Закрыть авторизацию"
        onPress={() => router.replace('/')}
        style={[styles.closeButton, { top: topInset + 12 }]}
      >
        <Feather name="x" size={19} color={theme.foreground} />
      </Pressable>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[styles.scroll, { paddingTop: topInset + 20, paddingBottom: bottomInset + 24 }]}
        bottomOffset={70}
        keyboardDismissMode="interactive"
      >
        <View style={styles.brandRow}>
          <View style={styles.markWrap}><Image source={meduhaMark} style={styles.mark} resizeMode="contain" /></View>
          <Text style={styles.brand}>MEDUHA</Text>
        </View>
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.form}>{children}</View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  testID,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'number-pad';
  testID: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.mutedForeground}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        textContentType={secureTextEntry ? 'password' : keyboardType === 'email-address' ? 'emailAddress' : 'none'}
        style={styles.input}
      />
    </View>
  );
}

function SubmitButton({
  label,
  onPress,
  disabled,
  loading,
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  loading: boolean;
  testID: string;
}) {
  return (
    <Pressable testID={testID} disabled={disabled} onPress={onPress} style={[styles.submit, disabled && styles.submitDisabled]}>
      {loading ? <ActivityIndicator color={theme.primaryForeground} /> : <><Text style={styles.submitText}>{label}</Text><Feather name="arrow-up-right" size={16} color={theme.primaryForeground} /></>}
    </Pressable>
  );
}

function InlineError({ message }: { message: string | null }) {
  return message ? <View style={styles.error}><Feather name="alert-circle" color={theme.destructiveForeground} size={15} /><Text style={styles.errorText}>{message}</Text></View> : null;
}

export function SignInScreen() {
  const { signIn, fetchStatus } = useSignIn();
  const { isSignedIn } = useAuth();
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const loading = fetchStatus === 'fetching';
  const deviceTrust = signIn.status === 'needs_client_trust';

  const complete = async () => {
    await signIn.finalize();
    router.replace('/(tabs)');
  };

  const submit = async () => {
    setMessage(null);
    const { error } = await signIn.password({ emailAddress: emailAddress.trim(), password });
    if (error) return setMessage(errorText(error));
    if (signIn.status === 'complete') await complete();
    else if (signIn.status === 'needs_client_trust') {
      const emailCodeFactor = signIn.supportedSecondFactors.find((factor) => factor.strategy === 'email_code');
      if (emailCodeFactor) await signIn.mfa.sendEmailCode();
    } else setMessage('Нужен дополнительный шаг для входа. Проверьте данные или попробуйте ещё раз.');
  };

  const verifyTrust = async () => {
    setMessage(null);
    const { error } = await signIn.mfa.verifyEmailCode({ code });
    if (error) return setMessage(errorText(error));
    if (signIn.status === 'complete') await complete();
  };

  if (isSignedIn) {
    router.replace('/(tabs)');
    return null;
  }

  if (deviceTrust) {
    return (
      <AuthPage eyebrow="ПРОВЕРКА УСТРОЙСТВА" title="Подтвердите вход" subtitle="Мы отправили код на вашу почту.">
        <Field label="Код из письма" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" testID="sign-in-code" />
        <InlineError message={message} />
        <SubmitButton label="Подтвердить" onPress={verifyTrust} disabled={loading || code.length < 4} loading={loading} testID="verify-sign-in" />
        <Pressable disabled={loading} onPress={() => signIn.mfa.sendEmailCode()} style={styles.textButton}><Text style={styles.textButtonText}>Отправить код ещё раз</Text></Pressable>
      </AuthPage>
    );
  }

  return (
    <AuthPage eyebrow="ДОБРО ПОЖАЛОВАТЬ" title="Снова в студию." subtitle="Войдите, чтобы продолжить создавать и сохранять идеи.">
      <Field label="Email" value={emailAddress} onChangeText={setEmailAddress} placeholder="name@studio.com" keyboardType="email-address" testID="sign-in-email" />
      <Field label="Пароль" value={password} onChangeText={setPassword} placeholder="Ваш пароль" secureTextEntry testID="sign-in-password" />
      <Pressable onPress={() => router.push('/(auth)/forgot-password')} style={styles.textButton}><Text style={styles.textButtonText}>Не помню пароль</Text></Pressable>
      <InlineError message={message} />
      <SubmitButton label="Войти" onPress={submit} disabled={loading || !emailAddress.trim() || !password} loading={loading} testID="sign-in-submit" />
      <View style={styles.footer}><Text style={styles.footerText}>Впервые в Meduha?</Text><Link href="/(auth)/sign-up" style={styles.footerLink}>Создать аккаунт</Link></View>
    </AuthPage>
  );
}

export function SignUpScreen() {
  const { signUp, fetchStatus } = useSignUp();
  const { isSignedIn } = useAuth();
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const loading = fetchStatus === 'fetching';
  const needsVerification = signUp.status === 'missing_requirements' && signUp.unverifiedFields.includes('email_address') && signUp.missingFields.length === 0;

  const complete = async () => {
    await signUp.finalize();
    router.replace('/(tabs)');
  };

  const submit = async () => {
    setMessage(null);
    const { error } = await signUp.password({ emailAddress: emailAddress.trim(), password });
    if (error) return setMessage(errorText(error));
    const result = await signUp.verifications.sendEmailCode();
    if (result.error) setMessage(errorText(result.error));
  };

  const verify = async () => {
    setMessage(null);
    const { error } = await signUp.verifications.verifyEmailCode({ code });
    if (error) return setMessage(errorText(error));
    if (signUp.status === 'complete') await complete();
  };

  if (isSignedIn) {
    router.replace('/(tabs)');
    return null;
  }

  if (needsVerification) {
    return (
      <AuthPage eyebrow="ОДИН ШАГ" title="Проверьте почту." subtitle={`Код подтверждения отправлен на ${emailAddress || 'ваш email'}.`}>
        <Field label="Код из письма" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" testID="sign-up-code" />
        <InlineError message={message} />
        <SubmitButton label="Подтвердить email" onPress={verify} disabled={loading || code.length < 4} loading={loading} testID="verify-sign-up" />
        <Pressable disabled={loading} onPress={() => signUp.verifications.sendEmailCode()} style={styles.textButton}><Text style={styles.textButtonText}>Отправить код ещё раз</Text></Pressable>
      </AuthPage>
    );
  }

  return (
    <AuthPage eyebrow="ВАША СТУДИЯ" title="Начните с идеи." subtitle="Создайте аккаунт — первые кредиты уже будут ждать внутри.">
      <Field label="Email" value={emailAddress} onChangeText={setEmailAddress} placeholder="name@studio.com" keyboardType="email-address" testID="sign-up-email" />
      <Field label="Пароль" value={password} onChangeText={setPassword} placeholder="Не менее 8 символов" secureTextEntry testID="sign-up-password" />
      <InlineError message={message} />
      <SubmitButton label="Создать аккаунт" onPress={submit} disabled={loading || !emailAddress.trim() || password.length < 8} loading={loading} testID="sign-up-submit" />
      <View nativeID="clerk-captcha" />
      <View style={styles.footer}><Text style={styles.footerText}>Уже есть аккаунт?</Text><Link href="/(auth)/sign-in" style={styles.footerLink}>Войти</Link></View>
    </AuthPage>
  );
}

export function ForgotPasswordScreen() {
  const { signIn, fetchStatus } = useSignIn();
  const [emailAddress, setEmailAddress] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
  const loading = fetchStatus === 'fetching';

  const send = async () => {
    setMessage(null);
    const start = await signIn.create({ identifier: emailAddress.trim() });
    if (start.error) return setMessage(errorText(start.error));
    const result = await signIn.resetPasswordEmailCode.sendCode();
    if (result.error) return setMessage(errorText(result.error));
    setStep('code');
  };
  const verify = async () => {
    setMessage(null);
    const result = await signIn.resetPasswordEmailCode.verifyCode({ code });
    if (result.error) return setMessage(errorText(result.error));
    if (signIn.status === 'needs_new_password') setStep('password');
  };
  const savePassword = async () => {
    setMessage(null);
    const result = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
    if (result.error) return setMessage(errorText(result.error));
    if (signIn.status === 'complete') {
      await signIn.finalize();
      router.replace('/(tabs)');
    }
  };

  const copy = step === 'email'
    ? { title: 'Вернём доступ.', subtitle: 'Укажите email — пришлём код для нового пароля.' }
    : step === 'code'
      ? { title: 'Проверьте почту.', subtitle: 'Введите код из письма, чтобы продолжить.' }
      : { title: 'Новый пароль.', subtitle: 'Выберите надёжный пароль для вашей студии.' };
  return (
    <AuthPage eyebrow="ВОССТАНОВЛЕНИЕ ДОСТУПА" title={copy.title} subtitle={copy.subtitle}>
      {step === 'email' ? <Field label="Email" value={emailAddress} onChangeText={setEmailAddress} placeholder="name@studio.com" keyboardType="email-address" testID="reset-email" /> : null}
      {step === 'code' ? <Field label="Код из письма" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" testID="reset-code" /> : null}
      {step === 'password' ? <Field label="Новый пароль" value={password} onChangeText={setPassword} placeholder="Не менее 8 символов" secureTextEntry testID="reset-password" /> : null}
      <InlineError message={message} />
      <SubmitButton
        label={step === 'email' ? 'Получить код' : step === 'code' ? 'Проверить код' : 'Сохранить пароль'}
        onPress={step === 'email' ? send : step === 'code' ? verify : savePassword}
        disabled={loading || (step === 'email' ? !emailAddress.trim() : step === 'code' ? code.length < 4 : password.length < 8)}
        loading={loading}
        testID="reset-submit"
      />
      {step === 'code' ? <Pressable disabled={loading} onPress={() => signIn.resetPasswordEmailCode.sendCode()} style={styles.textButton}><Text style={styles.textButtonText}>Отправить код ещё раз</Text></Pressable> : null}
      <Pressable onPress={() => router.replace('/(auth)/sign-in')} style={styles.textButton}><Text style={styles.textButtonText}>Вернуться ко входу</Text></Pressable>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.background },
  closeButton: { position: 'absolute', right: 20, zIndex: 2, width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card },
  scroll: { flexGrow: 1, paddingHorizontal: 24 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  markWrap: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: theme.secondary },
  mark: { width: 19, height: 19, tintColor: theme.success },
  brand: { color: theme.foreground, letterSpacing: 2, fontSize: typography.micro, fontFamily: 'Inter_700Bold' },
  hero: { marginTop: 48 },
  eyebrow: { color: theme.success, letterSpacing: 1.2, fontSize: typography.micro, fontFamily: 'Inter_600SemiBold' },
  title: { marginTop: 10, color: theme.foreground, fontSize: typography.display, lineHeight: 36, letterSpacing: -1.5, fontFamily: 'Inter_700Bold' },
  subtitle: { marginTop: 12, maxWidth: 300, color: theme.mutedForeground, fontSize: typography.bodyLarge, lineHeight: 21, fontFamily: 'Inter_400Regular' },
  form: { marginTop: 38, gap: 15 },
  field: { gap: 7 },
  label: { color: theme.secondaryForeground, fontSize: typography.caption, fontFamily: 'Inter_600SemiBold' },
  input: { minHeight: 52, paddingHorizontal: 15, borderWidth: 1, borderColor: theme.input, borderRadius: 16, backgroundColor: theme.elevated, color: theme.foreground, fontSize: typography.bodyLarge, fontFamily: 'Inter_400Regular' },
  submit: { minHeight: 54, marginTop: 8, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: theme.primary },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: theme.primaryForeground, fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  textButton: { alignSelf: 'flex-start', paddingVertical: 4 },
  textButtonText: { color: theme.success, fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 13, backgroundColor: theme.destructive },
  errorText: { flex: 1, color: theme.destructiveForeground, fontSize: typography.caption, lineHeight: 16, fontFamily: 'Inter_500Medium' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 },
  footerText: { color: theme.mutedForeground, fontSize: typography.body, fontFamily: 'Inter_400Regular' },
  footerLink: { color: theme.success, fontSize: typography.body, fontFamily: 'Inter_600SemiBold' },
});