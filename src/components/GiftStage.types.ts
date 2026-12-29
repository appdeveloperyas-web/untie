import type { Ribbon } from '@/lib/types';
export type Scene = { mode: 'wish'; photo: string | null } | { mode: 'way'; ribbon: Ribbon; progress: number } | { mode: 'untie'; ribbon: Ribbon } | { mode: 'tag'; name: string; qr: string[] } | { mode: 'open'; photo: string | null };
export type Command = { do: 'reveal'; photo: string | null } | { do: 'back' } | { do: 'pull' };
export type StageEvent = { type: 'ready' } | { type: 'untied' } | { type: 'revealed' } | { type: 'nogl' } | { type: 'nophoto' } | { type: 'tap'; kind: 'light' | 'success' } | { type: 'stops'; stops: { x: number; y: number }[] };
export type StageHandle = { send(c: Command): void };
export type StageProps = { scene: Scene; onEvent?(e: StageEvent): void };
