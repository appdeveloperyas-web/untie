import raw from '../../config.json';
export const config = { ...raw, site: raw.site.replace(/\/$/, '') };
export const online = !!(config.supabaseUrl && config.supabaseKey);
export const friendLink = (l: { slug: string; friendKey: string }) => `${config.site}/gift.html#${l.slug}.${l.friendKey}`;
export const tagLink = (l: { slug: string }) => `${config.site}/gift.html#${l.slug}`;
