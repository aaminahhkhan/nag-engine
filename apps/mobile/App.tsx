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
import { useLifeQuestData } from './src/lib/useLifeQuestData';
import PhoneFrame from './src/components/PhoneFrame';
import HomeScreen from './src/components/HomeScreen';
import AgendaScreen from './src/components/AgendaScreen';
import PromisesScreen from './src/components/PromisesScreen';
import AddTaskModal from './src/components/AddTaskModal';
import OnboardingModal from './src/components/OnboardingModal';
import ProfileSettingsModal from './src/components/ProfileSettingsModal';
import CooldownLockoutOverlay from './src/components/CooldownLockoutOverlay';
import DeveloperHome from './src/components/DeveloperHome';
import { theme } from './src/theme/theme';

type AuthMode = 'sign-in' | 'sign-up';
type AppRoute = 'home' | 'agenda' | 'promises' | 'dev';

function readInitialWebRoute(): AppRoute {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'home';
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  if (hash === '#/dev' || path === '/dev' || path.endsWith('/dev')) return 'dev';
  if (hash === '#/agenda' || path === '/agenda') return 'agenda';
  if (hash === '#/promises' || path === '/promises') return 'promises';
  return 'home';
}

function syncWebHash(route: AppRoute) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const targetHash = route === 'home' ? '' : `#/${route}`;
  if (window.location.hash !== targetHash) {
    if (targetHash) {
      window.location.hash = targetHash;
    } else if (window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
}

function SignedInShell({
  session,
  onSignOut,
}: {
  session: Session;
  onSignOut: () => void;
}) {
  const [route, setRoute] = useState<AppRoute>(readInitialWebRoute);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const data = useLifeQuestData(session, route);

  useEffect(() => {
    void logEvent('screen_viewed', { screen: route }, route);
    syncWebHash(route);
  }, [route]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onHashOrPop = () => {
      setRoute(readInitialWebRoute());
    };
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, []);

  if (route === 'dev') {
    return (
      <View style={styles.devWrapper}>
        {!!data.devClockBanner && (
          <View style={styles.devClockBanner}>
            <Text style={styles.devClockBannerText}>{data.devClockBanner}</Text>
          </View>
        )}
        <DeveloperHome
          session={session}
          onSignOut={onSignOut}
          userStateLive={data.userState}
          profileLive={data.profile}
          promisesLive={data.promises}
          prayersLive={data.prayerOccurrences}
          cooldownRemainingMs={data.cooldownRemainingMs}
          bubblesLive={data.bubbles}
          taskDueDebug={data.taskDueDebug}
          devClockOffsetMinutes={data.devClockOffsetMinutes}
          devClockBanner={data.devClockBanner}
          onSetDevClockOffset={data.setDevClockOffset}
          onSimulateEarlyPrayer={() => {
            setRoute('home');
            data.simulateEarlyPrayer();
          }}
          onDevUnlockPrayers={() => {
            setRoute('home');
            void data.devUnlockPrayers();
          }}
          onTriggerShutdownTest={() => {
            setRoute('home');
            void data.triggerShutdownTest();
          }}
          onSeedThreeTasks={() => {
            setRoute('home');
            void data.seedThreeTasks();
          }}
          onAddScheduledTaskOffset={async (offsetMin, title) => {
            const ok = await data.addScheduledTaskOffset(offsetMin, title);
            if (ok) setRoute('home');
            return ok;
          }}
          onBurstPokeX={(count) => {
            setRoute('home');
            void data.burstPokeX(count);
          }}
          onResetOnboarding={async () => {
            const ok = await data.resetOnboarding();
            if (ok) setRoute('home');
            return ok;
          }}
          onSeedSamplePromises={async () => {
            await data.seedSamplePromises();
            setRoute('promises');
          }}
          onEvaluatePromises={data.evaluatePromisesNow}
          onCloseToday={data.closeTodayNow}
          onRecordPromiseResult={data.recordPromiseResult}
          onEndPromise={data.endPromise}
          onOpenPromises={() => setRoute('promises')}
          onOpenAgenda={() => setRoute('agenda')}
          onBackHome={() => {
            setRoute('home');
            void data.refreshData({ silent: true });
          }}
        />
      </View>
    );
  }

  return (
    <PhoneFrame>
      {!!data.devClockBanner && (
        <View style={styles.devClockBanner}>
          <Text style={styles.devClockBannerText}>{data.devClockBanner}</Text>
        </View>
      )}
      {route === 'agenda' ? (
        <AgendaScreen
          todayDate={data.todayDate}
          userState={data.userState}
          occurrences={data.occurrences}
          now={data.now}
          loading={data.loading}
          busy={data.busy}
          error={data.error}
          bubbles={data.bubbles}
          isTaskLocked={data.isTaskLocked}
          getTaskLockRemainingMs={data.getTaskLockRemainingMs}
          onClearError={data.clearError}
          onRefresh={() => void data.refreshData()}
          onBackHome={() => setRoute('home')}
          onToggleTask={(task) => void data.toggleOccurrence(task)}
          onDeleteTask={(taskId) => void data.deleteTask(taskId)}
          onOpenAddTask={() => setAddModalOpen(true)}
          onPokeX={() => void data.pokeX()}
          onDismissBubbles={data.dismissBubbles}
        />
      ) : route === 'promises' ? (
        <PromisesScreen
          userState={data.userState}
          promises={data.promises}
          tasksDoneToday={data.occurrences.filter((o) => o.status === 'done').length}
          tasksTotalToday={data.occurrences.length}
          prayersDoneToday={data.prayerOccurrences.filter((p) => p.status === 'done').length}
          loading={data.loading}
          busy={data.busy}
          error={data.error}
          bubbles={data.bubbles}
          onClearError={data.clearError}
          onBackHome={() => setRoute('home')}
          onCreatePromise={data.createPromise}
          onVowCheckin={data.checkInVow}
          onEndPromise={(id) => void data.endPromise(id)}
          onPokeX={() => void data.pokeX()}
          onDismissBubbles={data.dismissBubbles}
        />
      ) : (
        <HomeScreen
          displayName={data.displayName}
          userState={data.userState}
          occurrences={data.occurrences}
          prayerOccurrences={data.prayerOccurrences}
          prayerDayLocked={data.prayerDayLocked}
          prayerEarlyAttempts={data.prayerEarlyAttempts}
          hasPrayerLocation={data.hasPrayerLocation}
          prayersEnabled={data.prayersEnabled}
          now={data.now}
          loading={data.loading}
          busy={data.busy}
          error={data.error}
          bubbles={data.bubbles}
          lastTrustDelta={data.lastTrustDelta}
          isTaskLocked={data.isTaskLocked}
          getTaskLockRemainingMs={data.getTaskLockRemainingMs}
          onClearError={data.clearError}
          onRefresh={() => void data.refreshData()}
          onToggleTask={(task) => void data.toggleOccurrence(task)}
          onTogglePrayer={(item) => void data.togglePrayer(item)}
          onOpenAgenda={() => setRoute('agenda')}
          onOpenPromises={() => setRoute('promises')}
          onOpenAddTask={() => setAddModalOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenDev={() => setRoute('dev')}
          onPokeX={() => void data.pokeX()}
          onDismissBubbles={data.dismissBubbles}
        />
      )}

      <AddTaskModal
        visible={addModalOpen}
        busy={data.busy}
        error={data.error}
        onClose={() => setAddModalOpen(false)}
        onSubmit={data.createTask}
      />

      <OnboardingModal
        visible={data.needsOnboarding}
        initialName={data.profile?.display_name ?? ''}
        busy={data.busy}
        error={data.error}
        onSubmit={data.completeOnboarding}
      />

      <ProfileSettingsModal
        visible={settingsOpen}
        profile={data.profile}
        prayersEnabled={data.prayersEnabled}
        busy={data.busy}
        error={data.error}
        onClose={() => setSettingsOpen(false)}
        onSave={data.updateProfileSettings}
        onSignOut={onSignOut}
        onOpenDev={() => setRoute('dev')}
      />

      <CooldownLockoutOverlay
        remainingMs={data.cooldownRemainingMs}
        shutdownsToday={data.shutdownsToday}
      />
    </PhoneFrame>
  );
}

export default function App() {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void initNotifications();
    void requestNotificationPermissions();
    void logEvent('app_opened', { platform: Platform.OS }, 'app');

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
      if (!data.session) {
        void logEvent('screen_viewed', { screen: 'auth' }, 'auth');
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        void logEvent('screen_viewed', { screen: 'auth' }, 'auth');
      }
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
      <PhoneFrame>
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      </PhoneFrame>
    );
  }

  if (session) {
    return <SignedInShell session={session} onSignOut={() => void signOut()} />;
  }

  return (
    <PhoneFrame>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.screen}
      >
        <View style={styles.topRule} />
        <View style={styles.content}>
          <View style={styles.panel}>
            <Text style={styles.eyebrow}>LIFEQUEST</Text>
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
              placeholderTextColor={theme.colors.textMuted}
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
              placeholderTextColor={theme.colors.textMuted}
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
            {!!message && (
              <Text accessibilityLiveRegion="polite" style={styles.message}>
                {message}
              </Text>
            )}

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
        </View>
      </KeyboardAvoidingView>
    </PhoneFrame>
  );
}

const styles = StyleSheet.create({
  devWrapper: {
    flex: 1,
    backgroundColor: theme.colors.sceneByTime.morning,
  },
  screen: { flex: 1 },
  topRule: { height: 8, backgroundColor: theme.colors.primary },
  content: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.xl,
  },
  panel: { width: '100%' },
  eyebrow: {
    color: theme.colors.accent,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
    letterSpacing: 1.2,
    marginBottom: theme.spacing.sm,
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.xxl,
    fontWeight: theme.typography.weight.bold,
    marginBottom: theme.spacing.xs,
  },
  body: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.base,
    lineHeight: theme.typography.lineHeight.relaxed,
    marginBottom: theme.spacing.lg,
  },
  label: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
    marginBottom: theme.spacing.xs,
    marginTop: theme.spacing.md,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surface,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    paddingHorizontal: theme.spacing.md,
  },
  configurationMessage: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.md,
    lineHeight: theme.typography.lineHeight.normal,
    marginTop: theme.spacing.md,
  },
  message: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.md,
    lineHeight: theme.typography.lineHeight.normal,
    marginTop: theme.spacing.md,
  },
  primaryButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.sm,
    marginTop: theme.spacing.lg,
    paddingHorizontal: theme.spacing.md,
  },
  primaryButtonText: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.bold,
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  modeButton: { alignSelf: 'center', padding: theme.spacing.md, marginTop: theme.spacing.xs },
  modeButtonText: {
    color: theme.colors.primary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devClockBanner: {
    backgroundColor: '#9c3622',
    paddingVertical: 5,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devClockBannerText: {
    color: '#fff6f0',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
});
