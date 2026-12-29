# Untie

A gift wish list for iPhone. Save anything you love through a shop's Share button, share one link, and let people buy it on the shop's own site. A bought gift gets a ribbon. You see it coming, but not what it is, until you pull the ribbon.

| Part | Where |
| --- | --- |
| iPhone app (Expo SDK 58) | `src/` |
| 3D paper and ribbon (three.js) | `shared/`, packed into `src/generated/` |
| Page that buyers open in a browser | `public/gift.html`, `public/buyer/` |
| Privacy, terms and help pages | `pages/`, filled into `public/` |
| Database, account deletion and metrics | `supabase/` |
| App Store text and pictures | `store/` |

## Run it

```
npm ci
npm run stage     # packs the 3D stage and fills in config.json
npm run ios       # needs a Mac, or open it on an iPhone with a development build
npm test          # database rules, delivery codes, shop page reader, Apple token
npm run ready     # lists what is still missing for the App Store
```

`config.json` holds only public values. Secret keys belong in Supabase, never in this folder.

## How a purchase becomes a ribbon

The buyer pays on the shop's site, comes back to the list, and is asked "Did you buy it?". Yes ties the ribbon. Untie cannot see the shop's order, so this answer is the only signal in version 1.

## Decisions worth knowing

- The list is saved on the phone first. Syncing can fail without losing anything.
- The owner's app never receives which wish was bought until she unties it. The database enforces this, not the screen.
- There is no home address anywhere. Gifts go to a delivery code: a number at a pickup counter or a post office box. The database refuses an ordinary address, and a code is given only to someone who is holding a wish.
- Daily totals are counted without storing who opened or bought.

three.js is used under the MIT licence, Inter under the SIL Open Font Licence.
