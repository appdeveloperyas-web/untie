// Holds what the Share button handed over until the add screen picks it up.
export type Incoming = { url: string; title?: string; photo?: string; meta?: Record<string, string | undefined> };
let box: Incoming | null = null; export const drop = (i: Incoming) => { box = i; }; export const pickUp = () => { const b = box; box = null; return b; };
