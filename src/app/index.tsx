import { Redirect } from 'expo-router';

import { useData } from '@/store/data';
import { useSession } from '@/store/session';

/** Entry: route by auth + onboarding state (guards in _layout enforce the same). */
export default function Index() {
  const signedIn = useSession((s) => !!s.userId);
  const onboarded = useData((s) => !!s.profile?.onboardingCompletedAt);
  if (!signedIn) return <Redirect href="/welcome" />;
  if (!onboarded) return <Redirect href="/onboarding" />;
  return <Redirect href="/today" />;
}
