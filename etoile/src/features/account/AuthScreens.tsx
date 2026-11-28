import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth, type AuthErrorReason } from '@/account/AuthProvider';
import { Screen } from '@/components/layout/Screen';
import { TopBar } from '@/components/layout/TopBar';
import { Button, EmptyState, Text, TextField, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { makeStyles } from '@/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

function errorText(reason: AuthErrorReason): string {
  return t(`account.errors.${reason}`);
}

function NotConfigured() {
  return (
    <Screen header={<TopBar title={t('account.title')} />} testID="screen-account-unconfigured">
      <EmptyState title={t('account.notConfiguredTitle')} body={t('account.notConfiguredBody')} />
    </Screen>
  );
}

/** Sign in (approved design 27-sign-in). */
export function SignInScreen() {
  const styles = useStyles();
  const auth = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!auth.configured) return <NotConfigured />;

  const submit = async () => {
    if (!EMAIL.test(email.trim())) return setError(t('account.errors.email'));
    if (!password) return setError(t('account.errors.password'));
    setBusy(true);
    const r = await auth.signIn(email, password);
    setBusy(false);
    if (!r.ok) return setError(errorText(r.reason));
    toast({ message: t('account.signedIn') });
    router.dismissTo('/profile');
  };

  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-sign-in">
      <Text variant="display" accessibilityRole="header">
        {t('account.welcomeBack')}
      </Text>
      <TextField
        label={t('account.email')}
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setError(null);
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        testID="auth-email"
      />
      <TextField
        label={t('account.password')}
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setError(null);
        }}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        testID="auth-password"
      />
      <Pressable
        onPress={() => router.push('/account/forgot')}
        accessibilityRole="link"
        style={styles.end}>
        <Text variant="label" color="textSecondary">
          {t('account.forgot')}
        </Text>
      </Pressable>
      {error ? (
        <Text variant="label" color="error" accessibilityLiveRegion="polite" testID="auth-error">
          {error}
        </Text>
      ) : null}
      <Button
        label={t('account.signIn')}
        onPress={submit}
        loading={busy}
        fullWidth
        testID="auth-submit"
      />
      <Pressable
        onPress={() => router.replace('/account/sign-up')}
        accessibilityRole="link"
        style={styles.center}>
        <Text variant="label" color="textSecondary">
          {t('account.noAccount')}{' '}
          <Text variant="label" color="primary">
            {t('account.createOne')}
          </Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

/** Create an account; the guest's data is copied into it at the first sign-in (SPEC §5.3). */
export function SignUpScreen() {
  const styles = useStyles();
  const auth = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  if (!auth.configured) return <NotConfigured />;

  const submit = async () => {
    if (!EMAIL.test(email.trim())) return setError(t('account.errors.email'));
    if (password.length < MIN_PASSWORD)
      return setError(t('account.errors.short', { count: MIN_PASSWORD }));
    setBusy(true);
    const r = await auth.signUp(email, password);
    setBusy(false);
    if (!r.ok) return setError(errorText(r.reason));
    if (r.needsConfirmation) setSent(true);
    else {
      toast({ message: t('account.signedIn') });
      router.dismissTo('/profile');
    }
  };

  if (sent) {
    return (
      <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-sign-up-sent">
        <EmptyState
          title={t('account.checkEmailTitle')}
          body={t('account.checkEmailBody', { email: email.trim() })}
        />
        <Button
          label={t('account.signIn')}
          variant="secondary"
          onPress={() => router.replace('/account/sign-in')}
          style={styles.center}
        />
      </Screen>
    );
  }

  return (
    <Screen header={<TopBar title={t('screens.profile.eyebrow')} />} testID="screen-sign-up">
      <Text variant="display" accessibilityRole="header">
        {t('account.createTitle')}
      </Text>
      <Text variant="label" color="textSecondary">
        {t('account.createBody')}
      </Text>
      <TextField
        label={t('account.email')}
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setError(null);
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        testID="auth-email"
      />
      <TextField
        label={t('account.password')}
        hint={t('account.passwordHint', { count: MIN_PASSWORD })}
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setError(null);
        }}
        secureTextEntry
        autoComplete="new-password"
        testID="auth-password"
      />
      {error ? (
        <Text variant="label" color="error" accessibilityLiveRegion="polite" testID="auth-error">
          {error}
        </Text>
      ) : null}
      <Button
        label={t('account.create')}
        onPress={submit}
        loading={busy}
        fullWidth
        testID="auth-submit"
      />
      <Pressable
        onPress={() => router.replace('/account/sign-in')}
        accessibilityRole="link"
        style={styles.center}>
        <Text variant="label" color="textSecondary">
          {t('account.haveAccount')}{' '}
          <Text variant="label" color="primary">
            {t('account.signIn')}
          </Text>
        </Text>
      </Pressable>
    </Screen>
  );
}

/** Password reset request (approved design 27-reset-password). */
export function ForgotPasswordScreen() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  if (!auth.configured) return <NotConfigured />;

  const submit = async () => {
    if (!EMAIL.test(email.trim())) return setError(t('account.errors.email'));
    setBusy(true);
    const r = await auth.sendPasswordReset(email);
    setBusy(false);
    // Same answer whether or not the address has an account (no enumeration).
    if (!r.ok && r.reason !== 'unknown') return setError(errorText(r.reason));
    setSent(true);
  };

  return (
    <Screen header={<TopBar title={t('account.signIn')} />} testID="screen-forgot">
      <Text variant="display" accessibilityRole="header">
        {t('account.resetTitle')}
      </Text>
      {sent ? (
        <Text variant="body" color="textSecondary" testID="forgot-sent">
          {t('account.resetSent', { email: email.trim() })}
        </Text>
      ) : (
        <>
          <Text variant="label" color="textSecondary">
            {t('account.resetBody')}
          </Text>
          <TextField
            label={t('account.email')}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            testID="auth-email"
          />
          {error ? (
            <Text variant="label" color="error" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button
            label={t('account.sendLink')}
            onPress={submit}
            loading={busy}
            fullWidth
            testID="auth-submit"
          />
        </>
      )}
    </Screen>
  );
}

/**
 * Opened from the reset email (`etoile://reset-password?code=…`) or from Profile → Change
 * password when signed in: exchanges the code for a session, then sets the new password.
 */
export function NewPasswordScreen() {
  const auth = useAuth();
  const toast = useToast();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [stage, setStage] = useState<'exchanging' | 'form' | 'failed'>(
    code ? 'exchanging' : 'form',
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!code || !auth.configured) return;
    auth.exchangeCode(code).then((r) => setStage(r.ok ? 'form' : 'failed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [code]);

  if (!auth.configured) return <NotConfigured />;
  if (stage === 'exchanging') {
    return (
      <Screen header={<TopBar />} testID="screen-new-password">
        <Text variant="body" color="textSecondary">
          {t('account.checkingLink')}
        </Text>
      </Screen>
    );
  }
  if (stage === 'failed' || (!code && !auth.user)) {
    return (
      <Screen header={<TopBar />} testID="screen-new-password">
        <EmptyState title={t('account.linkExpiredTitle')} body={t('account.linkExpiredBody')} />
        <Button
          label={t('account.sendLink')}
          variant="secondary"
          onPress={() => router.replace('/account/forgot')}
        />
      </Screen>
    );
  }

  const submit = async () => {
    if (password.length < MIN_PASSWORD)
      return setError(t('account.errors.short', { count: MIN_PASSWORD }));
    setBusy(true);
    const r = await auth.updatePassword(password);
    setBusy(false);
    if (!r.ok) return setError(errorText(r.reason));
    toast({ message: t('account.passwordChanged') });
    router.dismissTo('/profile');
  };

  return (
    <Screen header={<TopBar />} testID="screen-new-password">
      <Text variant="display" accessibilityRole="header">
        {t('account.newPasswordTitle')}
      </Text>
      <TextField
        label={t('account.newPassword')}
        hint={t('account.passwordHint', { count: MIN_PASSWORD })}
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setError(null);
        }}
        secureTextEntry
        autoComplete="new-password"
        testID="auth-password"
      />
      {error ? (
        <Text variant="label" color="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button
        label={t('forms.save')}
        onPress={submit}
        loading={busy}
        fullWidth
        testID="auth-submit"
      />
    </Screen>
  );
}

/** Email verification link (`etoile://auth-callback?code=…`): signs the user in. */
export function AuthCallbackScreen() {
  const auth = useAuth();
  const toast = useToast();
  const { code, error_description } = useLocalSearchParams<{
    code?: string;
    error_description?: string;
  }>();
  const [failed, setFailed] = useState(!!error_description || !code);

  useEffect(() => {
    if (!code || !auth.configured) return;
    auth.exchangeCode(code).then((r) => {
      if (!r.ok) return setFailed(true);
      toast({ message: t('account.emailConfirmed') });
      router.replace('/profile');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [code]);

  return (
    <Screen header={<TopBar />} testID="screen-auth-callback">
      {failed ? (
        <>
          <EmptyState title={t('account.linkExpiredTitle')} body={t('account.confirmFailedBody')} />
          <Button
            label={t('account.signIn')}
            variant="secondary"
            onPress={() => router.replace('/account/sign-in')}
          />
        </>
      ) : (
        <View>
          <Text variant="body" color="textSecondary">
            {t('account.checkingLink')}
          </Text>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  end: { alignSelf: 'flex-end', minHeight: t.touchTarget, justifyContent: 'center' },
  center: { alignSelf: 'center', minHeight: t.touchTarget, justifyContent: 'center' },
}));
