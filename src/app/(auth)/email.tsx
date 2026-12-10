import { useState } from 'react';

import { Button, Chip, ErrorText, Field, Row, Screen, T } from '@/components/ui';
import { goBack } from '@/lib/nav';
import { useSession } from '@/store/session';

export default function EmailAuth() {
  const { signIn, signUp } = useSession();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const valid = /^\S+@\S+\.\S+$/.test(email.trim()) && password.length >= 8;

  async function submit() {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'signin') await signIn(email, password);
      else if ((await signUp(email, password)) === 'confirm_email') setInfo('Check your inbox to confirm your email, then sign in.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} disabled={!valid} loading={busy} />}>
      <Button kind="ghost" label="‹ Back" onPress={() => goBack()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
      <T v="title">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</T>
      <Row>
        <Chip label="Sign in" selected={mode === 'signin'} onPress={() => setMode('signin')} />
        <Chip label="Create account" selected={mode === 'signup'} onPress={() => setMode('signup')} />
      </Row>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
        textContentType={mode === 'signin' ? 'password' : 'newPassword'}
        hint={mode === 'signup' ? 'At least 8 characters.' : undefined}
      />
      <ErrorText error={error} />
      {info ? <T v="dim">{info}</T> : null}
    </Screen>
  );
}
