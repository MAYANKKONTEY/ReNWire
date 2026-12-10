import { router } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { Button, Screen } from '@/components/ui';

export default function NotFound() {
  return (
    <Screen>
      <EmptyState mood="think" title="Page not found" body="Wren looked everywhere. This page doesn’t exist.">
        <Button label="Go home" onPress={() => router.replace('/')} />
      </EmptyState>
    </Screen>
  );
}
