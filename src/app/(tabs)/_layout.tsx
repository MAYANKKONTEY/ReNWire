import { Tabs } from 'expo-router/js-tabs';
import { Platform, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { SOSButton } from '@/components/SOSButton';
import { BottomSpaceContext } from '@/components/ui';
import { colors } from '@/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'today', title: 'Today', icon: 'today' },
  { name: 'insights', title: 'Insights', icon: 'insights' },
  { name: 'plan', title: 'Plan', icon: 'plan' },
  { name: 'progress', title: 'Progress', icon: 'progress' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
];

/** Room under scroll content so the floating SOS button never hides the last item. */
const SOS_CLEARANCE = 88;

export default function TabsLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BottomSpaceContext.Provider value={SOS_CLEARANCE}>
        <Tabs
          screenOptions={{
            headerShown: false,
            // Web has no safe-area inset to add, and the default height clips label descenders.
            tabBarStyle: [{ backgroundColor: colors.bg, borderTopColor: colors.border }, Platform.OS === 'web' && { height: 66, paddingBottom: 8 }],
            tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
            tabBarActiveTintColor: colors.text,
            tabBarInactiveTintColor: colors.textFaint,
            sceneStyle: { backgroundColor: colors.bg },
          }}>
          {TABS.map((t) => (
            <Tabs.Screen
              key={t.name}
              name={t.name}
              options={{ title: t.title, tabBarIcon: ({ color }) => <Icon name={t.icon} color={String(color ?? colors.textFaint)} size={24} /> }}
            />
          ))}
        </Tabs>
      </BottomSpaceContext.Provider>
      <SOSButton />
    </View>
  );
}
