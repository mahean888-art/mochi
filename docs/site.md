# The project website

`site/` is the website for the project: the game, the deliverables and where the work stands.
It is one static page. Every machine on it is drawn by the frozen engine, so each visit shows new ones.

| File | What it is |
| --- | --- |
| `web/site.src.html` | The page source |
| `scripts/build-site.mjs` | Writes `site/index.html` with the engine inlined, and `site/favicon.svg` |
| `scripts/site-images.cjs` | Makes `site/img/workshop.webp` and `site/og.jpg` (needs Playwright and Pillow) |
| `site/fonts/` | DynaPuff and Figtree, under the SIL Open Font License |

Build with `npm run build:site`. `npm test` fails if `site/` is out of date.

## Hosting

A Vercel project with Root Directory `site` and Framework Preset Other serves the folder as it is.

## While the study runs

The page must not say which features are expected to be chosen, or how finals are compared.
Results, the paper, the bestiary and the pre-registration go up after the study closes.
The Play buttons open the game with `?demo`, which gives each visitor a demo code kept apart from the study.
