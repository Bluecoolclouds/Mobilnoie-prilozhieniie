import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { useAuth } from '@clerk/expo';

export default function TabLayout() {
  const { isSignedIn } = useAuth();
  if (!isSignedIn) return <Redirect href="/(auth)/sign-in" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none' },
      }}
    >
      <Tabs.Screen name="index" />
    </Tabs>
  );
}
