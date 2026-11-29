import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QuickCreateSheet } from '@/components/layout/QuickCreateSheet';
import { AuthProvider, useAuth } from '@/account/AuthProvider';
import { DatabaseProvider } from '@/db/DatabaseProvider';
import { PreferencesBridge } from '@/db/PreferencesBridge';
import { RecurringBridge } from '@/features/finance/RecurringBridge';
import { LockProvider } from '@/features/lock/LockProvider';
import { NotificationsBridge } from '@/features/notifications/NotificationsBridge';
import { GuestDataBridge } from '@/sync/GuestDataBridge';
import { SyncProvider } from '@/sync/SyncProvider';
import { ToastProvider } from '@/components/ui';
import { ThemeProvider, useEtoileFonts, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedApp() {
  const theme = useTheme();

  // Native window background follows the theme (no white flash behind screens).
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => {});
  }, [theme.colors.bg]);

  const navigationTheme = useMemo(() => {
    const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.bg,
        card: theme.colors.surface,
        text: theme.colors.text,
        border: theme.colors.border,
      },
    };
  }, [theme]);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <ToastProvider bottomOffset={72}>
        <SyncProvider>
          <LockProvider>
            <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: theme.colors.bg },
              }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="onboarding"
                options={{ gestureEnabled: false, animation: 'fade' }}
              />
              <Stack.Screen name="profile" />
              <Stack.Screen name="search" />
              <Stack.Screen name="create/[kind]" options={{ presentation: 'modal' }} />
              <Stack.Screen name="task/[id]/edit" options={{ presentation: 'modal' }} />
              <Stack.Screen name="event/[id]/edit" options={{ presentation: 'modal' }} />
              <Stack.Screen name="project/[id]/edit" options={{ presentation: 'modal' }} />
              <Stack.Screen name="goal/[id]/edit" options={{ presentation: 'modal' }} />
              <Stack.Screen name="habit/[id]/edit" options={{ presentation: 'modal' }} />
              <Stack.Screen name="transaction/[id]" options={{ presentation: 'modal' }} />
            </Stack>
            <QuickCreateSheet />
            <GuestDataBridge />
          </LockProvider>
        </SyncProvider>
      </ToastProvider>
    </NavigationThemeProvider>
  );
}

/** Opens the signed-in account's file, or the guest file, once the stored session is known. */
function AccountDatabase() {
  const { ready, user } = useAuth();
  if (!ready) return null; // the native splash stays up meanwhile
  return (
    <DatabaseProvider
      key={user?.id ?? 'guest'}
      owner={user ? { kind: 'user', userId: user.id } : { kind: 'guest' }}>
      <RecurringBridge />
      <NotificationsBridge />
      <PreferencesBridge>
        <ThemedApp />
      </PreferencesBridge>
    </DatabaseProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useEtoileFonts();
  const ready = fontsLoaded || fontError !== null;

  // Keep the native splash until fonts are ready; PreferencesBridge hides it once the stored
  // theme and language are applied, so the first frame already has the user's look.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AuthProvider>
            <AccountDatabase />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
