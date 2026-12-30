// The web build has no notifications. It only shows the screens, for pictures and checks.
let on = !!(globalThis as any).__UNTIE_SEED__?.news;
export const canNews = () => !!(globalThis as any).__UNTIE_SEED__;
export const newsOn = async () => on;
export const shouldAsk = async () => canNews() && !on;
export const asked = async () => { };
export const turnOn = async (): Promise<'on' | 'blocked'> => { on = true; return 'on'; };
export const turnOff = async () => { on = false; };
export const leave = async () => { };
export const useNews = (_on: boolean, _sync: () => Promise<boolean>) => { };
