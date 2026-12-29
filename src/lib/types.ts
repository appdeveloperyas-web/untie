export type Ribbon = 'red' | 'blue' | 'pink' | 'green' | 'gold' | 'black';
export type Wish = {
  id: string; title: string; price: number | null; currency: string; shop: string; url: string;
  size: string; colour: string; note: string; position: number;
  hasPhoto: boolean; photoUrl: string | null; removed: boolean; dirty: boolean; photoDirty: boolean;
};
// Where gifts go. A number at a pickup counter or a post office box, never a home.
export type Code = { kind: 'counter' | 'post'; name: string; code: string; street: string; city: string; province: string; postal: string };
export type MyList = { firstName: string; occasion: string; slug: string; friendKey: string; openToAnyone: boolean; codes: Code[]; dirty: boolean };
export type Gift = {
  id: string; state: 'bought' | 'untied'; ribbon: Ribbon; bought_at: string; arrives_on: string | null; thanked: boolean;
  wish_id?: string; title?: string; photo?: string | null; from?: string | null; note?: string | null; stranger?: boolean; untied_at?: string;
};
export type Draft = { title: string; price: string; currency: string; shop: string; url: string; size: string; colour: string; note: string; photo: string | null };
export type Found = { title?: string; price?: number; currency?: string; image?: string; colour?: string; size?: string; shop?: string; blocked?: boolean };
