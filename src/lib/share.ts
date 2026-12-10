import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

/** Saves JSON to a temp file and opens the share sheet (native) or downloads it (web). */
export async function shareJsonFile(filename: string, data: unknown) {
  const json = JSON.stringify(data, null, 2);
  if (Platform.OS === 'web') {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(json);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export data', UTI: 'public.json' });
  // The share sheet has finished reading; don't leave decrypted data in the cache.
  setTimeout(() => {
    try {
      if (file.exists) file.delete();
    } catch {}
  }, 60_000);
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'unavailable';

/**
 * Opens the share sheet (or copies to the clipboard on web without Web Share).
 * Never throws: callers only need the outcome to pick a message.
 */
export async function shareText(message: string): Promise<ShareResult> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined') return 'unavailable';
    if ('share' in navigator) {
      try {
        await navigator.share({ text: message });
        return 'shared';
      } catch (e) {
        // User closed the sheet: don't silently copy instead.
        if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
      }
    }
    try {
      await navigator.clipboard.writeText(message);
      return 'copied';
    } catch {
      return 'unavailable';
    }
  }
  try {
    const res = await Share.share({ message });
    return res.action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch {
    return 'unavailable';
  }
}
