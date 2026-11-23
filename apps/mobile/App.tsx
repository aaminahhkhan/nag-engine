import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  type AppStateStatus,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './src/lib/supabase';
import { flushEventQueue, logEvent } from './src/lib/events';
import { initNotifications, requestNotificationPermissions, setAppForeground } from './src/lib/notifications';
import DeveloperHome from './src/components/DeveloperHome';

type AuthMode = 'sign-in' | 'sign-up';

export default function App() {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // 1. Initialize notifications & request permission (Android 13+ support)
    void initNotifications();
    void requestNotificationPermissions();

    // 2. Log app opened on startup
    void logEvent('app_opened', { platform: Platform.OS }, 'app');

    // 3. Track app foreground/background lifecycle
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        setAppForeground(true);
        void logEvent('app_opened', { resumed: true }, 'app');
        void flushEventQueue();
      } else if (nextState === 'background' || nextState === 'inactive') {
        setAppForeground(false);
        void logEvent('app_closed', {}, 'app');
      }
    });

    if (!supabase) {
      setReady(true);
      return () => subscription.remove();
    }

    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      setSession(data.session);
      if (error) setMessage(error.message);
      setReady(true);
      void logEvent('screen_viewed', { screen: data.session ? 'home' : 'auth' }, data.session ? 'home' : 'auth');
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      void logEvent('screen_viewed', { screen: nextSession ? 'home' : 'auth' }, nextSession ? 'home' : 'auth');
    });

    return () => {
      active = false;
      subscription.remove();
      data.subscription.unsubscribe();
    };
  }, []);

  async function submitAuth() {
    if (!supabase) return;
    setBusy(true);
    setMessage('');

    const result =
      mode === 'sign-up'
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });

    setBusy(false);
    if (result.error) {
      setMessage(result.error.message);
    } else if (mode === 'sign-up' && !result.data.session) {
      setMessage('Check your email to confirm your account.');
    }
  }

  async function signOut() {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    setBusy(false);
    setMessage(error?.message ?? 'You are signed out.');
  }

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#174d3c" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.screen}
    >
      <View style={styles.topRule} />
      <View style={styles.content}>
        {session ? (
          <DeveloperHome session={session} onSignOut={signOut} />
        ) : (
          <View style={styles.panel}>
            <Text style={styles.eyebrow}>ACCOUNT</Text>
            <Text style={styles.title}>{mode === 'sign-in' ? 'Sign in' : 'Create account'}</Text>
            <Text style={styles.body}>Use your email and password to continue.</Text>

            <Text style={styles.label}>Email</Text>
            <TextInput
              accessibilityLabel="Email"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor="#728079"
              style={styles.input}
              textContentType="emailAddress"
              value={email}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              accessibilityLabel="Password"
              autoCapitalize="none"
              autoComplete={mode === 'sign-up' ? 'new-password' : 'password'}
              onChangeText={setPassword}
              onSubmitEditing={submitAuth}
              placeholder="At least 6 characters"
              placeholderTextColor="#728079"
              secureTextEntry
              style={styles.input}
              textContentType={mode === 'sign-up' ? 'newPassword' : 'password'}
              value={password}
            />

            {!supabase && (
              <Text style={styles.configurationMessage}>
                Add the Supabase URL and public key to apps/mobile/.env.local.
              </Text>
            )}
            {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}

            <Pressable
              accessibilityRole="button"
              disabled={busy || !supabase || !email.trim() || password.length < 6}
              onPress={submitAuth}
              style={({ pressed }) => [
                styles.primaryButton,
                (busy || !supabase || !email.trim() || password.length < 6) && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
                setMessage('');
              }}
              style={styles.modeButton}
            >
              <Text style={styles.modeButtonText}>
                {mode === 'sign-in' ? 'Create an account' : 'Already registered? Sign in'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f3f5ef' },
  topRule: { height: 8, backgroundColor: '#174d3c' },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 36,
  },
  panel: { width: '100%' },
  eyebrow: {
    color: '#b04e34',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  title: { color: '#172c24', fontSize: 32, fontWeight: '700', marginBottom: 8 },
  body: { color: '#53655c', fontSize: 16, lineHeight: 23, marginBottom: 30 },
  label: { color: '#172c24', fontSize: 14, fontWeight: '600', marginBottom: 8, marginTop: 16 },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#b9c5bd',
    borderRadius: 6,
    backgroundColor: '#fff',
    color: '#172c24',
    fontSize: 16,
    paddingHorizontal: 14,
  },
  configurationMessage: { color: '#874029', fontSize: 14, lineHeight: 20, marginTop: 16 },
  message: { color: '#874029', fontSize: 14, lineHeight: 20, marginTop: 14 },
  primaryButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#174d3c',
    borderRadius: 6,
    marginTop: 24,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  modeButton: { alignSelf: 'center', padding: 14, marginTop: 8 },
  modeButtonText: { color: '#174d3c', fontSize: 14, fontWeight: '600' },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f5ef',
  },
});
