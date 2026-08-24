import React from 'react';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@clerk/expo';

export default function AuthLayout() {
  const { isSignedIn } = useAuth();
  const authParams = useLocalSearchParams<{ returnTo?: string; mode?: string; prompt?: string }>();
  if (isSignedIn) {
    const returnTo = firstParam(authParams.returnTo);
    const mode = firstParam(authParams.mode);
    const prompt = firstParam(authParams.prompt);
    return (
      <Redirect
        href={{
          pathname: '/',
          params: {
            ...(returnTo ? { resume: returnTo } : {}),
            ...(mode ? { mode } : {}),
            ...(prompt ? { prompt } : {}),
          },
        }}
      />
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: '#090a0a' },
      }}
    />
  );
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
