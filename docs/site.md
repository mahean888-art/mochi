# The project website

The home page of the web link is the project website: the game, the deliverables and where the work stands.
The game itself is at `/play/`, unchanged. The website links to it with `?demo` and shows a small live preview.
Every machine on the website is drawn by the frozen engine, so each visit shows new ones.

| File | What it is |
| --- | --- |
| `web/site.src.html` | The website source |
| `scripts/build-site.mjs` | Writes `public/index.html` with the engine inlined, and `public/favicon.svg` |
| `scripts/build.mjs --public` | Writes the game to `public/play/index.html` |
| `scripts/site-images.cjs` | Makes `public/og.jpg` (needs Playwright and Pillow) |
| `web/mark.svg` | The site's logo, copied to `public/favicon.svg` |
| `public/fonts/` | DynaPuff and Figtree, under the SIL Open Font License |

Build with `npm run build:site` and `npm run build:public`. `npm test` fails if either is out of date.

## Hosting

The Vercel project has Root Directory `public` and serves it as it is.

## Links sent before the move

Participant links of the form `/?code=P01-XXXX`, demo links with `?demo`, and `/#control-room`
are forwarded to `/play/` with the same code, so no link that was sent stops working.

## While the study runs

The page must not say which features are expected to be chosen, or how finals are compared.
Results, the paper, the bestiary and the pre-registration go up after the study closes.
