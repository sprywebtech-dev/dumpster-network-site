# Dumpster network (8 sites, one codebase)

Converted from WordPress (Breakdance + ACF) in December 2026. Read `README.md` first.

- **Keep all pages and content** (the client’s wish). The oddities found in the originals were fixed on the user’s request (2026-12-25): typos, headings, and duplicate or price-quoting page texts and blog posts rewritten per site. The text as it was: `exports/original-content-2026-12-25/`.
- Phone only: no forms, no email, so no Brevo, Turnstile or leads database.
- Live prices are in D1, not in `prices.json`. "Call" is the default for any price not given.
- **Never change a price amount.** The client manages them in the price admin (user’s decision, 2026-12-25).
- Page text quotes no dollar amounts, only "the prices on this page", so it cannot disagree with the admin.
- The third dumpster box was headed "20 Cubic Yard" on the originals; it is the 30 yard (22 x 8 x 6 ft, confirmed by the user).
- `src/sites/*/site.json` options (`postUrlHasCategory`, `stackCitiesOnPhones`, ...) record real differences between the originals.
- **Live on the real domains since 2026-12-26.** Price admin: https://landrumsites.com. Each site has two custom domains (root and `www`), a www-to-root redirect rule and Always Use HTTPS, all set in Cloudflare, not in this repo.
- The old WordPress network was at 154.13.94.225 (root A record; `www` was a CNAME to the root), in case a domain ever has to go back.
