import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Card, ErrorText, Field, Screen, T } from '@/components/ui';
import { recoveryCode } from '@/lib/keyStore';
import { goBack } from '@/lib/nav';
import { useData } from '@/store/data';
import { font } from '@/theme';

export default function RecoveryKey() {
  const { mode } = useLocalSearchParams<{ mode?: 'show' | 'import' }>();
  const importKey = useData((s) => s.importKey);
  const [revealed, setRevealed] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  if (mode === 'import') {
    return (
      <Screen
        footer={
          <Button
            label="Unlock my data"
            loading={busy}
            disabled={code.replace(/[\s-]/g, '').length < 54}
            onPress={async () => {
              setBusy(true);
              setError(null);
              try {
                await importKey(code);
                goBack();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Invalid key');
              } finally {
                setBusy(false);
              }
            }}
          />
        }>
        <Button kind="ghost" label="‹ Back" onPress={() => goBack()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
        <T v="title">Enter recovery key</T>
        <T v="dim">Find it on your other device under Settings › Privacy › Show my recovery key.</T>
        <Field label="Recovery key" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} multiline style={{ fontFamily: font.mono }} />
        <ErrorText error={error} />
      </Screen>
    );
  }

  const value = recoveryCode();
  return (
    <Screen>
      <Button kind="ghost" label="‹ Back" onPress={() => goBack()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
      <T v="title">Your recovery key</T>
      <T v="dim">
        This key unlocks your encrypted notes and plans on a new device. We can’t recover it for you. Write it down or save it in a password manager — don’t screenshot it.
      </T>
      {value ? (
        <Card>
          {revealed ? (
            <T selectable style={{ fontFamily: font.mono, fontSize: 18, letterSpacing: 1, lineHeight: 28 }}>
              {value}
            </T>
          ) : (
            <Button kind="secondary" label="Reveal" onPress={() => setRevealed(true)} />
          )}
          {revealed ? (
            <Button
              kind="secondary"
              label={copied ? 'Copied — clear your clipboard later' : 'Copy'}
              onPress={async () => {
                await Clipboard.setStringAsync(value);
                setCopied(true);
              }}
            />
          ) : null}
        </Card>
      ) : (
        <ErrorText error="No key on this device. Enter your recovery key instead." />
      )}
    </Screen>
  );
}
