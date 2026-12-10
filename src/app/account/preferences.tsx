import { Platform } from 'react-native';

import { Mascot } from '@/components/Mascot';
import { Button, Card, Chip, Divider, Row, Screen, Stack, T, ToggleRow } from '@/components/ui';
import { BREATH_PATTERNS, type BreathPatternKey, SOS_MINUTE_OPTIONS } from '@/domain/sos';
import { goBack } from '@/lib/nav';
import { notificationsSupported, resyncReminders } from '@/lib/notifications';
import { useData } from '@/store/data';
import { REMINDER_LEAD_OPTIONS, usePrefs } from '@/store/prefs';
import { space } from '@/theme';

/** Device-only preferences: look & feel, SOS session, reminders. */
export default function Preferences() {
  const prefs = usePrefs();
  const plans = useData((s) => s.plans);
  const discreetMode = useData((s) => s.profile?.discreetMode ?? false);

  const setLead = (reminderLead: number) => {
    prefs.set({ reminderLead });
    // Reschedule existing reminders at the new lead time.
    resyncReminders(plans, discreetMode, reminderLead).catch(() => {});
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Preferences</T>
        <Button kind="ghost" label="Done" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>
      <T v="small">Saved on this device only.</T>

      <Card>
        <T v="label">Look & feel</T>
        <Row style={{ gap: space.md, alignItems: 'center' }}>
          {prefs.showMascot ? <Mascot mood="happy" size={56} animate={false} style={{ alignSelf: 'center' }} /> : null}
          <Stack gap={2} style={{ flex: 1 }}>
            <ToggleRow
              label="Show Wren"
              hint="Your cartoon buddy on milestones, SOS and empty screens."
              value={prefs.showMascot}
              onChange={(showMascot) => prefs.set({ showMascot })}
            />
          </Stack>
        </Row>
        {Platform.OS !== 'web' ? (
          <>
            <Divider />
            <ToggleRow label="Vibration on tap" value={prefs.haptics} onChange={(haptics) => prefs.set({ haptics })} />
          </>
        ) : null}
      </Card>

      <Card>
        <T v="label">SOS session</T>
        <T v="small">How long to surf the urge</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {SOS_MINUTE_OPTIONS.map((m) => (
            <Chip key={m} label={`${m} min`} selected={prefs.sosMinutes === m} onPress={() => prefs.set({ sosMinutes: m })} />
          ))}
        </Row>
        <Divider />
        <T v="small">Breathing rhythm</T>
        <Stack gap={space.xs}>
          {(Object.keys(BREATH_PATTERNS) as BreathPatternKey[]).map((k) => (
            <Row key={k} style={{ justifyContent: 'space-between' }}>
              <Chip label={BREATH_PATTERNS[k].label} selected={prefs.breathPattern === k} onPress={() => prefs.set({ breathPattern: k })} />
              <T v="small" style={{ flex: 1, textAlign: 'right' }}>
                {BREATH_PATTERNS[k].hint}
              </T>
            </Row>
          ))}
        </Stack>
      </Card>

      <Card>
        <T v="label">Reminders</T>
        <T v="small">{notificationsSupported ? 'Nudge me before a risky time' : 'Reminders work in the iOS and Android apps.'}</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {REMINDER_LEAD_OPTIONS.map((m) => (
            <Chip key={m} label={`${m} min before`} selected={prefs.reminderLead === m} onPress={() => setLead(m)} disabled={!notificationsSupported} />
          ))}
        </Row>
      </Card>

      <Button
        kind="ghost"
        label="Reset to defaults"
        onPress={() => {
          prefs.reset();
          resyncReminders(plans, discreetMode, usePrefs.getState().reminderLead).catch(() => {});
        }}
      />
    </Screen>
  );
}
