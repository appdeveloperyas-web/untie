import type { Ribbon } from './types';
export const C = { ink: '#1d1d1f', soft: '#6e6e73', faint: '#aeaeb2', line: 'rgba(0,0,0,0.1)', bg: '#f5f5f7', card: '#ffffff', blue: '#0066cc', ribbon: '#dd1026' } as const;
export const RIBBON: Record<Ribbon, string> = { red: '#dd1026', blue: '#2f63d8', pink: '#f49ab8', green: '#1d7a55', gold: '#d9a13f', black: '#26262a' };
export const GUT = 20;
