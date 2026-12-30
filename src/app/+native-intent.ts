import { getShareExtensionKey } from 'expo-share-intent';
// Opening from the Share button lands on the list; _layout then opens the add screen on top of it. A list link, tapped or scanned, opens that list.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) { try { if (path.includes(`dataUrl=${getShareExtensionKey()}`)) return '/'; const list = path.match(/\/?gift\.html#([a-z0-9.%-]+)$/i); return list ? `/buy?l=${encodeURIComponent(decodeURIComponent(list[1]))}` : path; } catch { return '/'; } }
