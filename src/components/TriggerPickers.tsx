import { ACTIVITIES, LOCATIONS, MOODS, type ActivityKey, type LocationKey, type MoodKey } from '@/domain/habits';
import { space } from '@/theme';
import { ChipGroup, Stack, T } from './ui';

export interface TriggerValue {
  mood: MoodKey | null;
  location: LocationKey | null;
  activity: ActivityKey | null;
}

export function TriggerPickers({ value, onChange }: { value: TriggerValue; onChange: (v: TriggerValue) => void }) {
  return (
    <>
      <Stack gap={space.sm}>
        <T v="label">Feeling</T>
        <ChipGroup options={MOODS} value={value.mood} onChange={(v) => onChange({ ...value, mood: v as MoodKey | null })} />
      </Stack>
      <Stack gap={space.sm}>
        <T v="label">Where</T>
        <ChipGroup options={LOCATIONS} value={value.location} onChange={(v) => onChange({ ...value, location: v as LocationKey | null })} />
      </Stack>
      <Stack gap={space.sm}>
        <T v="label">Doing</T>
        <ChipGroup options={ACTIVITIES} value={value.activity} onChange={(v) => onChange({ ...value, activity: v as ActivityKey | null })} />
      </Stack>
    </>
  );
}
