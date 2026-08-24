import React, { useCallback, useState } from 'react';
import * as AuthSession from 'expo-auth-session';
import { Feather } from '@expo/vector-icons';
import { useSignIn } from '@clerk/expo';
import { useSSO } from '@clerk/expo/experimental';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import colors from '@/constants/colors';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { typography } from '@/constants/typography';
import { type Href, Link, router, useLocalSearchParams } from 'expo-router';

const theme = colors.dark;

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const { signIn, errors, fetchStatus } = useSignIn();
  const { startSSOFlow } = useSSO();
  const authParams = useLocalSearchParams<{ returnTo?: string; mode?: string; prompt?: string }>();
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [formError, setFormError] = useState('');
  const isBusy = fetchStatus === 'fetching';

  const returnToStudio = useCallback(() => {
    const returnTo = firstParam(authParams.returnTo);
    const mode = firstParam(authParams.mode);
    const prompt = firstParam(authParams.prompt);
    router.replace({
      pathname: '/',
      params: {
        ...(returnTo ? { resume: returnTo } : {}),
        ...(mode ? { mode } : {}),
        ...(prompt ? { prompt } : {}),
      },
    });
  }, [authParams.mode, authParams.prompt, authParams.returnTo]);

  const finish = useCallback(async () => {
    await signIn.finalize();
    returnToStudio();
  }, [returnToStudio, signIn]);

  const handleSubmit = async () => {
    if (!emailAddress.trim() || !password) return;
    setFormError('');
    try {
      const { error } = await signIn.password({
        emailAddress: emailAddress.trim(),
        password,
      });
      if (error) {
        setFormError(safeErrorMessage(error, 'Не удалось войти. Проверьте данные и попробуйте ещё раз.'));
        return;
      }

      if (signIn.status === 'complete') {
        await finish();
        return;
      }

      if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
        const emailFactor = signIn.supportedSecondFactors?.find(
          (factor) => factor.strategy === 'email_code',
        );
        if (signIn.status === 'needs_client_trust' || emailFactor) {
          await signIn.mfa.sendEmailCode();
          setNeedsCode(true);
          return;
        }
      }
      setFormError('Нужно завершить дополнительную проверку входа.');
    } catch (error) {
      setFormError(safeErrorMessage(error, 'Не удалось войти. Попробуйте ещё раз.'));
    }
  };

  const handleVerify = async () => {
    if (!code.trim()) return;
    setFormError('');
    try {
      const { error } = await signIn.mfa.verifyEmailCode({ code: code.trim() });
      if (error) {
        setFormError('Код не подошёл. Проверьте его и попробуйте ещё раз.');
        return;
      }
      if (signIn.status === 'complete') {
        await finish();
      } else {
        setFormError('Не удалось завершить проверку. Запросите новый код.');
      }
    } catch {
      setFormError('Код не подошёл. Проверьте его и попробуйте ещё раз.');
    }
  };

  const handleGoogle = async () => {
    setFormError('');
    try {
      const { createdSessionId } = await startSSOFlow({
        strategy: 'oauth_google',
        redirectUrl: AuthSession.makeRedirectUri({ scheme: 'meduha' }),
      });
      if (createdSessionId) {
        returnToStudio();
      } else {
        setFormError('Google попросил дополнительные данные. Вернитесь и попробуйте снова.');
      }
    } catch {
      setFormError('Не удалось войти через Google. Попробуйте ещё раз.');
    }
  };

  const identifierError = errors.fields.identifier?.message;
  const passwordError = errors.fields.password?.message;
  const codeError = errors.fields.code?.message;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Pressable
        testID="close-auth"
        accessibilityRole="button"
        accessibilityLabel="Закрыть авторизацию"
        onPress={() => router.replace('/')}
        style={[styles.closeButton, { top: insets.top + 24 }]}
      >
        <Feather name="x" size={19} color={theme.foreground} />
      </Pressable>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={styles.content}
        bottomOffset={80}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <View style={styles.markWrap}>
            <Image source={mark} style={styles.mark} resizeMode="contain" />
          </View>
          <Text style={styles.brandName}>Meduha</Text>
          <Text style={styles.eyebrow}>CREATOR STUDIO</Text>
        </View>

        {needsCode ? (
          <>
            <Text style={styles.title}>Подтвердите вход</Text>
            <Text style={styles.subtitle}>Мы отправили код на вашу почту. Введите его, чтобы продолжить.</Text>
            <TextInput
              testID="sign-in-code"
              value={code}
              onChangeText={setCode}
              style={styles.input}
              placeholder="Код из письма"
              placeholderTextColor={theme.mutedForeground}
              keyboardType="number-pad"
              autoFocus
              maxLength={8}
            />
            {codeError ? <Text style={styles.fieldError}>{codeError}</Text> : null}
            {formError ? <Text style={styles.error}>{formError}</Text> : null}
            <Pressable
              testID="verify-sign-in"
              onPress={handleVerify}
              disabled={isBusy || !code.trim()}
              style={({ pressed }) => [styles.primaryButton, (isBusy || !code.trim()) && styles.disabled, pressed && styles.pressed]}
            >
              {isBusy ? <ActivityIndicator color={theme.primaryForeground} /> : <Text style={styles.primaryButtonText}>Подтвердить</Text>}
            </Pressable>
            <Pressable
              onPress={async () => {
                setFormError('');
                try {
                  await signIn.mfa.sendEmailCode();
                } catch {
                  setFormError('Не удалось отправить новый код. Попробуйте позже.');
                }
              }}
              disabled={isBusy}
              style={styles.textButton}
            >
              <Text style={styles.link}>Отправить код ещё раз</Text>
            </Pressable>
            <Pressable onPress={() => { setNeedsCode(false); setCode(''); setFormError(''); }} style={styles.textButton}>
              <Text style={styles.mutedButton}>Назад к входу</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.title}>С возвращением</Text>
            <Text style={styles.subtitle}>Войдите, чтобы продолжить работу над своими историями.</Text>
            <Text style={styles.label}>Почта</Text>
            <TextInput
              testID="sign-in-email"
              value={emailAddress}
              onChangeText={setEmailAddress}
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor={theme.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
            />
            {identifierError ? <Text style={styles.fieldError}>{identifierError}</Text> : null}
            <Text style={styles.label}>Пароль</Text>
            <TextInput
              testID="sign-in-password"
              value={password}
              onChangeText={setPassword}
              style={styles.input}
               placeholder="Не менее 8 символов"
              placeholderTextColor={theme.mutedForeground}
              secureTextEntry
              textContentType="password"
            />
            {password.length > 0 && password.length < 8 ? <Text style={styles.fieldError}>Пароль должен содержать минимум 8 символов.</Text> : null}
            {passwordError ? <Text style={styles.fieldError}>{passwordError}</Text> : null}
            {formError ? <Text style={styles.error}>{formError}</Text> : null}
            <Pressable
              testID="sign-in-submit"
              onPress={handleSubmit}
              disabled={isBusy || !emailAddress.trim() || password.length < 8}
              style={({ pressed }) => [styles.primaryButton, (isBusy || !emailAddress.trim() || password.length < 8) && styles.disabled, pressed && styles.pressed]}
            >
              {isBusy ? <ActivityIndicator color={theme.primaryForeground} /> : <Text style={styles.primaryButtonText}>Войти</Text>}
            </Pressable>
            <View style={styles.divider}><View style={styles.line} /><Text style={styles.dividerText}>или</Text><View style={styles.line} /></View>
            <Pressable testID="sign-in-google" onPress={handleGoogle} disabled={isBusy} style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}>
              <Feather name="globe" size={17} color={theme.foreground} />
              <Text style={styles.googleText}>Продолжить с Google</Text>
            </Pressable>
          </>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>Нет аккаунта?</Text>
          <Link href={{ pathname: '/(auth)/sign-up', params: authRouteParams(authParams) } as Href} asChild>
            <Pressable><Text style={styles.link}>Зарегистрироваться</Text></Pressable>
          </Link>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  closeButton: { position: 'absolute', right: 20, zIndex: 2, width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 28 },
  brand: { alignItems: 'center', paddingTop: 52, paddingBottom: 42 },
  markWrap: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border },
  mark: { width: 31, height: 31, tintColor: theme.success },
  brandName: { marginTop: 12, color: theme.foreground, fontFamily: 'Inter_700Bold', fontSize: typography.titleSmall, letterSpacing: -0.5 },
  eyebrow: { marginTop: 5, color: theme.mutedForeground, fontFamily: 'Inter_600SemiBold', fontSize: typography.micro, letterSpacing: 1.5 },
  title: { color: theme.foreground, fontFamily: 'Inter_700Bold', fontSize: typography.titleLarge, letterSpacing: -1, lineHeight: 34 },
  subtitle: { marginTop: 10, color: theme.mutedForeground, fontFamily: 'Inter_400Regular', fontSize: typography.body, lineHeight: 20 },
  label: { marginTop: 24, marginBottom: 7, color: theme.secondaryForeground, fontFamily: 'Inter_600SemiBold', fontSize: typography.caption },
  input: { minHeight: 52, paddingHorizontal: 15, borderRadius: 15, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.elevated, color: theme.foreground, fontFamily: 'Inter_400Regular', fontSize: typography.bodyLarge },
  fieldError: { marginTop: 6, color: theme.accentForeground, fontFamily: 'Inter_400Regular', fontSize: typography.caption },
  error: { marginTop: 12, color: theme.accentForeground, fontFamily: 'Inter_500Medium', fontSize: typography.body, lineHeight: 17 },
  primaryButton: { minHeight: 52, marginTop: 20, borderRadius: 16, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: theme.primaryForeground, fontFamily: 'Inter_600SemiBold', fontSize: typography.body },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.78 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: theme.border },
  dividerText: { color: theme.mutedForeground, fontFamily: 'Inter_400Regular', fontSize: typography.caption },
  googleButton: { minHeight: 52, marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  googleText: { color: theme.foreground, fontFamily: 'Inter_600SemiBold', fontSize: typography.body },
  textButton: { alignSelf: 'center', marginTop: 17 },
  link: { color: theme.tint, fontFamily: 'Inter_600SemiBold', fontSize: typography.body },
  mutedButton: { color: theme.mutedForeground, fontFamily: 'Inter_500Medium', fontSize: typography.body },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 'auto', paddingTop: 34 },
  footerText: { color: theme.mutedForeground, fontFamily: 'Inter_400Regular', fontSize: typography.body },
});

const mark = require('../../assets/images/meduha-mark.png');

function safeErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object') return fallback;
  const code = (error as { code?: string }).code;
  if (code === 'form_identifier_not_found' || code === 'form_password_incorrect') {
    return 'Проверьте почту и пароль.';
  }
  if (code === 'too_many_requests') {
    return 'Слишком много попыток. Попробуйте ещё раз немного позже.';
  }
  return fallback;
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function authRouteParams(params: { returnTo?: string | string[]; mode?: string | string[]; prompt?: string | string[] }) {
  const returnTo = firstParam(params.returnTo);
  const mode = firstParam(params.mode);
  const prompt = firstParam(params.prompt);
  return {
    ...(returnTo ? { returnTo } : {}),
    ...(mode ? { mode } : {}),
    ...(prompt ? { prompt } : {}),
  };
}
