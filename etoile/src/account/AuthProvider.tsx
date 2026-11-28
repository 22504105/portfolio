import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { isSupabaseConfigured, supabase } from '@/services/supabase';

/**
 * Account state (SPEC §9.2). Email + password through Supabase Auth; the session persists in
 * SecureStore. The rest of the app only sees `user` (id + email) — the provider is the one place
 * that knows about Supabase, so Google / Apple sign-in can be added here later.
 */
export type AccountUser = { id: string; email: string | null };

export type AuthResult = { ok: true } | { ok: false; reason: AuthErrorReason };
export type AuthErrorReason =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'userExists'
  | 'weakPassword'
  | 'rateLimited'
  | 'network'
  | 'notConfigured'
  | 'unknown';

type AuthContextValue = {
  configured: boolean;
  /** False until the stored session has been read (the splash stays up meanwhile). */
  ready: boolean;
  user: AccountUser | null;
  signIn(email: string, password: string): Promise<AuthResult>;
  /** Creates the account; when email confirmation is on, the user signs in after confirming. */
  signUp(email: string, password: string): Promise<AuthResult & { needsConfirmation?: boolean }>;
  sendPasswordReset(email: string): Promise<AuthResult>;
  /** Exchanges the code from an email link (verification or reset) for a session. */
  exchangeCode(code: string): Promise<AuthResult>;
  updatePassword(password: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  /** Calls the delete-account Edge Function, then signs out. */
  deleteAccount(): Promise<AuthResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Set at sign-up, read at the first sign-in: the guest data is copied without asking (SPEC §5.3). */
export const PENDING_SIGNUP_KEY = 'etoile.pendingSignup';

export const REDIRECT_URL = 'etoile://auth-callback';
export const RESET_REDIRECT_URL = 'etoile://reset-password';

function reasonOf(error: unknown): AuthErrorReason {
  const e = error as { message?: string; status?: number; code?: string; name?: string };
  const code = e?.code ?? '';
  const message = (e?.message ?? '').toLowerCase();
  if (code === 'invalid_credentials' || message.includes('invalid login'))
    return 'invalidCredentials';
  if (code === 'email_not_confirmed' || message.includes('not confirmed'))
    return 'emailNotConfirmed';
  if (code === 'user_already_exists' || message.includes('already registered')) return 'userExists';
  if (code === 'weak_password' || message.includes('password should')) return 'weakPassword';
  if (e?.status === 429 || code.includes('rate_limit')) return 'rateLimited';
  if (e?.name === 'AuthRetryableFetchError' || message.includes('network')) return 'network';
  return 'unknown';
}

const notConfigured: AuthResult = { ok: false, reason: 'notConfigured' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [user, setUser] = useState<AccountUser | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const client = supabase();
    let alive = true;
    client.auth
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        const u = data.session?.user;
        setUser(u ? { id: u.id, email: u.email ?? null } : null);
      })
      .catch(() => {})
      .finally(() => alive && setReady(true));
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUser((prev) =>
        prev?.id === u?.id ? prev : u ? { id: u.id, email: u.email ?? null } : null,
      );
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return notConfigured;
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    return error ? { ok: false, reason: reasonOf(error) } : { ok: true };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!isSupabaseConfigured) return notConfigured;
    const { data, error } = await supabase().auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: REDIRECT_URL },
    });
    if (error) return { ok: false as const, reason: reasonOf(error) };
    // Supabase answers an existing email with a user without identities (no enumeration).
    if (data.user && data.user.identities?.length === 0)
      return { ok: false as const, reason: 'userExists' as const };
    if (data.user) await SecureStore.setItemAsync(PENDING_SIGNUP_KEY, data.user.id);
    return { ok: true as const, needsConfirmation: !data.session };
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return notConfigured;
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: RESET_REDIRECT_URL,
    });
    return error ? { ok: false, reason: reasonOf(error) } : { ok: true };
  }, []);

  const exchangeCode = useCallback(async (code: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return notConfigured;
    const { error } = await supabase().auth.exchangeCodeForSession(code);
    return error ? { ok: false, reason: reasonOf(error) } : { ok: true };
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return notConfigured;
    const { error } = await supabase().auth.updateUser({ password });
    return error ? { ok: false, reason: reasonOf(error) } : { ok: true };
  }, []);

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    // Local sign-out: works offline; the refresh token is revoked when online.
    await supabase()
      .auth.signOut({ scope: 'local' })
      .catch(() => {});
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    if (!isSupabaseConfigured) return notConfigured;
    const { error } = await supabase().functions.invoke('delete-account', { method: 'POST' });
    if (error) return { ok: false, reason: reasonOf(error) };
    await supabase()
      .auth.signOut({ scope: 'local' })
      .catch(() => {});
    setUser(null);
    return { ok: true };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      ready,
      user,
      signIn,
      signUp,
      sendPasswordReset,
      exchangeCode,
      updatePassword,
      signOut,
      deleteAccount,
    }),
    [
      ready,
      user,
      signIn,
      signUp,
      sendPasswordReset,
      exchangeCode,
      updatePassword,
      signOut,
      deleteAccount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
