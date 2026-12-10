import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import { forgetDataKey } from '@/lib/keyStore';
import { cancelAllReminders } from '@/lib/notifications';
import { clearCache } from '@/lib/offlineCache';
import { flushOutbox } from '@/lib/outbox';
import { must, supabase } from '@/lib/supabase';

interface SessionState {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  isAnonymous: boolean;
  /** invite token captured from a deep link before sign-in */
  pendingInviteToken: string | null;
  init: () => () => void;
  continuePrivately: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<'signed_in' | 'confirm_email'>;
  linkEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setPendingInvite: (token: string | null) => void;
}

function apply(session: Session | null) {
  return {
    session,
    userId: session?.user.id ?? null,
    isAnonymous: Boolean(session?.user.is_anonymous),
  };
}

export const useSession = create<SessionState>()((set, get) => ({
  ready: false,
  session: null,
  userId: null,
  isAnonymous: false,
  pendingInviteToken: null,

  init: () => {
    supabase.auth
      .getSession()
      .then(({ data }) => set({ ...apply(data.session), ready: true }))
      .catch(() => set({ ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Avoid re-renders on token refresh when the user is unchanged.
      if (session?.user.id === get().userId && session?.user.is_anonymous === get().isAnonymous) {
        set({ session });
        return;
      }
      set({ ...apply(session), ready: true });
    });
    return () => data.subscription.unsubscribe();
  },

  // Anonymous auth: no email needed. Data is tied to this device until an email is linked.
  continuePrivately: async () => {
    must(await supabase.auth.signInAnonymously());
  },

  signIn: async (email, password) => {
    must(await supabase.auth.signInWithPassword({ email: email.trim(), password }));
  },

  signUp: async (email, password) => {
    const data = must(await supabase.auth.signUp({ email: email.trim(), password }));
    return data.session ? 'signed_in' : 'confirm_email';
  },

  // Upgrade an anonymous account to email+password without losing data.
  linkEmail: async (email, password) => {
    must(await supabase.auth.updateUser({ email: email.trim(), password }));
  },

  signOut: async () => {
    const uid = get().userId;
    if (uid) {
      await flushOutbox(uid).catch(() => {});
      await forgetDataKey(uid, { wipeDevice: false });
      // Offline snapshot is per user; never leave it behind on a shared device.
      await clearCache(uid).catch(() => {});
    }
    await cancelAllReminders().catch(() => {});
    // Offline, the server call fails: still end the session on this device.
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
    set({ ...apply(null) });
  },

  setPendingInvite: (token) => set({ pendingInviteToken: token }),
}));
