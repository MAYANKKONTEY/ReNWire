import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

/**
 * Keeps the screen on while mounted. Unlike `useKeepAwake`, it never rejects when
 * the platform refuses (web without Wake Lock, or unmount before activation).
 */
export function useScreenAwake(tag: string) {
  useEffect(() => {
    let active = false;
    let unmounted = false;
    activateKeepAwakeAsync(tag)
      .then(() => {
        active = true;
        if (unmounted) release();
      })
      .catch(() => {});
    function release() {
      if (!active) return;
      active = false;
      Promise.resolve()
        .then(() => deactivateKeepAwake(tag))
        .catch(() => {});
    }
    return () => {
      unmounted = true;
      release();
    };
  }, [tag]);
}
