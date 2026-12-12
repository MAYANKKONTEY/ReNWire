import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Button, Card, Divider, ErrorText, Field, ListItem, Screen, T } from '@/components/ui';
import { InstallCard } from '@/components/WebApp';
import { useData } from '@/store/data';
import { useSession } from '@/store/session';

const confirm = (title: string, msg: string, ok: () => void) => {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) ok();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'OK', style: 'destructive', onPress: ok },
  ]);
};

export default function SettingsTab() {
  const profile = useData((s) => s.profile);
  const updateProfile = useData((s) => s.updateProfile);
  const { isAnonymous, signOut, linkEmail } = useSession();
  const [name, setName] = useState(profile?.displayName ?? '');
  const [currency, setCurrency] = useState(profile?.currency ?? 'USD');
  const [why, setWhy] = useState(profile?.whyNote ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function saveProfile() {
    setErr(null);
    try {
      const whyChanged = why.trim() !== (profile?.whyNote ?? '').trim();
      await updateProfile({ displayName: name, currency: currency.trim().toUpperCase(), ...(whyChanged ? { whyNote: why } : {}) });
      setMsg('Saved');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save');
    }
  }

  return (
    <Screen edges={['top']} contentStyle={{ paddingBottom: 120 }}>
      <T v="title">Settings</T>

      <Card>
        <ListItem label="Habits & priority" hint="Ranking, switch focus, costs" onPress={() => router.push('/account/habits')} />
        <Divider />
        <ListItem label="Accountability partner" hint="Invite someone to see your score" onPress={() => router.push('/partner')} />
        <Divider />
        <ListItem label="People I support" onPress={() => router.push('/partner/supporting')} />
        <Divider />
        <ListItem label="Privacy & security" hint="App lock, discreet mode, encryption, export, delete" onPress={() => router.push('/account/privacy')} />
        <Divider />
        <ListItem label="Preferences" hint="Wren, SOS length, breathing rhythm, reminder timing" onPress={() => router.push('/account/preferences')} />
      </Card>

      <InstallCard />

      <Card>
        <Field label="My reason (shown during SOS)" multiline value={why} onChangeText={setWhy} maxLength={1500} hint="Encrypted on this device before it’s saved." />
        <Field label="Name (shown to partners)" value={name} onChangeText={setName} maxLength={40} />
        <Field label="Currency (ISO code)" value={currency} onChangeText={setCurrency} maxLength={3} autoCapitalize="characters" />
        <ErrorText error={err} />
        <Button kind="secondary" label={msg ?? 'Save'} onPress={saveProfile} />
      </Card>

      {isAnonymous ? (
        <Card tone="warn">
          <T v="heading">Back up your account</T>
          <T v="dim">You’re using a private account tied to this device. Add an email so you can sign in elsewhere. (Also save your recovery key in Privacy.)</T>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry hint="At least 8 characters" />
          <Button
            kind="secondary"
            label="Add email"
            disabled={!/^\S+@\S+\.\S+$/.test(email) || password.length < 8}
            onPress={async () => {
              setErr(null);
              try {
                await linkEmail(email, password);
                setMsg('Check your inbox to confirm.');
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Could not add email');
              }
            }}
          />
        </Card>
      ) : null}

      <Button
        kind="ghost"
        label="Sign out"
        onPress={() =>
          confirm(
            'Sign out?',
            isAnonymous ? 'This is a private account with no email. If you sign out you will lose access to it.' : 'You can sign back in any time.',
            () => signOut(),
          )
        }
      />
    </Screen>
  );
}
