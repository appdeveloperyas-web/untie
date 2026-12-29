import { useEffect } from 'react'; import type { Found } from '@/lib/types';
export function PageReader({ onDone }: { url: string; onDone(f: Found | null): void }) { useEffect(() => { onDone(null); }, []); return null; }
