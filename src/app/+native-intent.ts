import { getShareExtensionKey } from 'expo-share-intent';
// Opening from the Share button lands on the list; _layout then opens the add screen on top of it.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) { try { return path.includes(`dataUrl=${getShareExtensionKey()}`) ? '/' : path; } catch { return '/'; } }
