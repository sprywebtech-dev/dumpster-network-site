# Dumpster network

Eight dumpster rental websites built from one Astro codebase, plus one price admin page for the client.

| Key | Website | Local preview |
| --- | --- | --- |
| – | Price admin | http://localhost:4500 |
| bettendorf | dumpsterrentalbettendorfiowa.com | http://localhost:4501 |
| davenport | dumpsterrentaldavenportiowa.com | http://localhost:4502 |
| rockisland | largedumpsterrentalrockisland.com | http://localhost:4503 |
| moline | dumpsterrentalmoline.com | http://localhost:4504 |
| eldridge | dumpsterrentaleldridgeia.com | http://localhost:4505 |
| silvis | dumpsterrentalsilvisil.com | http://localhost:4506 |
| milan | dumpsterrentalmilanil.com | http://localhost:4507 |
| walcott | dumpsterrentalwalcottia.com | http://localhost:4508 |

## Look at everything on this computer

    npm run build      # all eight sites (npm run build moline builds one)
    npm run preview    # all eight sites and the price admin; Ctrl+C stops them

The local admin password is in `admin/.dev.vars` (made on the first run, never committed).
`npm run dev moline` gives one site with live reload while editing.

## Common jobs

- **New admin password:** Cloudflare → `dumpster-price-admin` → Settings → Variables and Secrets → `ADMIN_PASSWORD`
  (at least 12 characters). This signs everyone out.
- **"The security check did not go through":** check that `TURNSTILE_SECRET` is set and that the Turnstile widget
  "Dumpster price admin" allows `landrumsites.com`. Sign-in works only at that address.
- **Publish a change:** pushing to `main` rebuilds all eight sites and the admin. Saved prices are not affected.
- **Back up the prices:** `npx wrangler d1 export dumpster-prices --remote -c admin/wrangler.jsonc --output exports/prices.sql`

## Prices

The client changes prices in the price admin, https://landrumsites.com. Prices live in one database (`dumpster-prices`) and are filled into the city
pages when a visitor opens them, so a saved price shows at once without a rebuild. A missing or empty price shows "Call".
Each admin box holds the full text customers see (up to 300 characters); the site adds no wording of its own.
"Recent changes" lists the last 100 edits, each with a "Put back" button.

`src/sites/<key>/prices.json` holds the **starting** prices copied from WordPress. Changing it does not change live prices.

## Instructions for the client

https://landrumsites.com/help (`admin/public/help.html`) has the how-to video and the same steps in writing. It opens from
"How-to video" at the top of the price admin and needs no password, so it also helps someone who cannot sign in: keep
anything private off it. **When the admin changes, update that page and the video** (`admin/public/how-to.mp4`, cover picture
`how-to.jpg`). The video is made by the scripts in `exports/how-to-video/` (not in Git; see the notes at the top of each).

## Content

Everything for one website is in `src/sites/<key>/`: `site.json` (name, phone, colours, options), `home.md`, `cities/`,
`posts/`, `images/`. The design is shared by all eight, in `src/components/`, `src/layouts/` and `src/styles/`.

**New city page:** add `cities/<slug>.md` and an entry in `prices.json`, then run `node scripts/make-price-data.mjs` so the
admin lists it. Its prices show "Call" until they are set in the admin.

## How it runs on Cloudflare

- `worker/site.js`: fills in prices on `/service-city/*`. The sites only read the database.
- `admin/`: the price admin Worker (`dumpster-price-admin`), the only one that writes prices. Secrets: `ADMIN_PASSWORD`
  and `TURNSTILE_SECRET` (Cloudflare Turnstile on the sign-in form; its public site key is in `admin/wrangler.jsonc`).
  `/how-to.mp4` goes through `admin/worker.js` because iPhones need a video that can be sent in parts.
- `wrangler/<key>.jsonc`: settings for each site, written by `scripts/make-wrangler.mjs`.
- `migrations/`: database tables (0001) and starting prices (0002).
