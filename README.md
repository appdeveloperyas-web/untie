# Untie

A gift wish list for iPhone. Save anything you love through a shop's Share button, share one link, and let people buy it on the shop's own site. A bought gift gets a ribbon, and you see what is on its way.

| Part | Where |
| --- | --- |
| iPhone app (Expo SDK 58) | `src/` |
| 3D paper and ribbon (three.js) | `shared/`, packed into `src/generated/` |
| Page that buyers open in a browser | `public/gift.html`, `public/buyer/` |
| Privacy, terms and help pages | `pages/`, filled into `public/` |
| Database, account deletion, notifications and metrics | `supabase/` |
| App Store text and pictures | `store/` |

## Run it

```
npm ci
npm run stage     # packs the 3D stage and fills in config.json
npm run ios       # needs a Mac, or open it on an iPhone with a development build
npm test          # database rules, delivery codes, notifications, purchase detection, shop page reader, Apple token
npm run ready     # lists what is still missing for the App Store
```

`config.json` holds only public values. Secret keys belong in Supabase, never in this folder.

## How a purchase becomes a ribbon

In the app, the shop opens in a web view (`src/app/buy.tsx`). A small script on the phone (`src/lib/bought.ts`) recognises the shop's "your order is confirmed" page and ties a red ribbon at once. In a plain browser no website can see another one, so there the buyer is asked "Did you buy it?".

Tying the ribbon also rings the owner's iPhone, if she asked for that. The database calls the `gift-news` function, which sends one message through Expo's push service. The message names the gift, unless she asked for a surprise.

## Decisions worth knowing

- The list is saved on the phone first. Syncing can fail without losing anything.
- Two paths, friends and everyone else. Each has its own switches: home address, gift cards, messages, surprise. The home address starts hidden from everyone else. The database enforces the switches, not the screen.
- The home address is given only to someone who is holding a wish, never with the list. Where it is hidden they get a delivery code (a pickup counter or a post office box).
- With Keep it a surprise on, the owner's app never receives which wish was bought until she unties it.
- Nothing has to be set up. Friends can bring the gift, and anyone can give the shop's own gift card. Untie never takes a payment. Card codes are encrypted in Supabase Vault and shown only to the owner, only after she pulls the ribbon.
- Daily totals are counted without storing who opened or bought.

three.js is used under the MIT licence, Inter under the SIL Open Font Licence.
