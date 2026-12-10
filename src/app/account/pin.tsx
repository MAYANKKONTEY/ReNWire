import { useState } from 'react';

import { Button, ErrorText, Field, Screen, T } from '@/components/ui';
import { isValidPin, setPin } from '@/lib/appLock';
import { goBack } from '@/lib/nav';
import { useLock } from '@/store/lock';

export default function SetPin() {
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (pin !== confirm) return setError('PINs don’t match');
    setBusy(true);
    try {
      await setPin(pin);
      useLock.getState().setEnabled(true);
      goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save PIN');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen footer={<Button label="Save PIN" onPress={save} loading={busy} disabled={!isValidPin(pin) || confirm.length < 4} />}>
      <Button kind="ghost" label="‹ Back" onPress={() => goBack()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
      <T v="title">Set a PIN</T>
      <T v="dim">4–6 digits. You’ll need it to open the app.</T>
      <Field label="PIN" value={pin} onChangeText={(v) => setPinValue(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} />
      <Field label="Confirm PIN" value={confirm} onChangeText={(v) => setConfirm(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} />
      <ErrorText error={error} />
      <T v="small">Forgot it later? You can sign out from the lock screen and sign back in.</T>
    </Screen>
  );
}
