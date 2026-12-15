# AGENTS.md

Listen Faster (listenfaster.com/main/): an Eleventy v2 + Nunjucks site for daily one-minute audio posts ("minutes"), blog posts and a discography. This file is the guidance for every coding agent; `CLAUDE.md` imports it.

## Guardrails

- **Deploys are the owner's call.** `./deploy.sh` rsyncs straight to production. Build and serve locally; leave deploying to the owner.
- **Podcast artwork settings are fixed.** The `magick` command that makes `episode_images/` in `make_images.sh` was tuned by trial to pass Apple Podcasts and Overcast; keep it exactly as it is.
- **`_site/` is build output**; change the sources.

## Setup and commands

Media is not in git: `img/`, `thumbs/`, `display/`, `episode_images/`, `snd/` and `assets/` are gitignored, and the only off-machine copy is the Dropbox backup. A fresh clone needs `npm install`, then `./backup-from-dropbox.sh` (add `--rclone` on Linux) to restore media.

- `./serve-fast.sh`: dev server at http://localhost:8080/main/, full rebuild in ~2s. The usual loop.
- `./serve.sh`: clean build plus prep (derived images, MP3 metadata), then the dev server.
- `./make_images.sh`: from `img/` originals, makes `thumbs/` (100px), `display/` (1600px WebP) and `episode_images/` (podcast JPEGs); remakes any output older than its original. Needs ImageMagick (`magick`).
- `uv run update_mp3_metadata.py`: writes MP3 `duration`/`length` into front matter (deps are inline; no venv).
- `npx @11ty/eleventy`: one-off build. It copies `snd/` (GBs of audio) into `_site/`; the dev server serves passthrough files from source instead, so prefer it for checking work.

There are no tests or linters (`npm test` fails on purpose). Verify changes in the dev server, on desktop and phone widths, in light and dark mode.

## Content

Writing or editing posts: shortcodes, headings, figures and front matter are in `WRITING.md`; `style-guide.md` (served at `/main/style-guide/`, hidden from collections, feeds and search) renders every feature.

- Minutes are `posts/1min/{n}.md` with `postnumber: n`, served at `/main/{n}/`. The number finds the audio (`snd/1min/{n}.mp3`) and image (`img/1min/{n}.png`). Templates reach minute images through the `display` filter (`/img/1min/n.png` → `/display/1min/n.webp`), because `img/1min/` originals are not deployed.
- Break posts (tagged like `2025.05.break`) reuse the audio and image from 365 posts earlier; `minute.njk` and `update_mp3_metadata.py` handle the offset.
- Reposts are made with the skills in `.agents/skills/` (`repost-by-tags`, `repost-by-year`), which also appear at `.claude/skills/`.
- Tags imply other tags (`op-1`/`ep-133` → `te`; `thuja`/`c4t` → `csound`; `te`/`csound` → `olallan`); `python tagmgr.py <files> --process` applies them.
- The site lives under the `/main/` path prefix; hand-written links and image paths include it.

## Layout and styles

The design is [Tufte CSS](https://edwardtufte.github.io/tufte-css/) (npm `tufte-css`, compiled into `style/styles.css` with the site SCSS in `_includes/_styles/`). Pages follow its structure: `<article>` (in `base.njk`) → `h1` + `p.subtitle` → `<section>`s. tufte.css sets the 55% text measure on `section > p`, so margin notes float beside it; `typography.scss` extends that measure to audio, nav and divs.

- Post content passes through the `tufteSections` filter, which splits it into a section per `h2`, turns image-only paragraphs into figures, and (with `true`) links images to open in a new tab. Markdown headings render one level down (`#` → `h2`), keeping `h1` for the page title.
- Colours are CSS custom properties in `reset.scss`, switched by `prefers-color-scheme` to follow tufte.css's dark mode; use them for any new colour.
- CSS and `player.js` URLs carry a content hash via the `hashed` filter, because the server caches them for a year. Keep new asset links on `hashed`.
- Talkyard comments render in a cross-origin iframe the site CSS can't reach. Their styling is `talkyard-custom.css`, which the owner pastes into Talkyard admin → Customize → CSS by hand.
- `js/player.js` drives the player on `/main/player/` and tag pages. On tag pages it keeps the `.minute-list` rows (matched by `data-posturl`) in play order and marks the current one.
- Offline listening: `js/offline.js` fills the browser's caches ("Save for offline" on tag pages and the player page, plus the next two tracks while one plays) and `sw.js`, the service worker at `/main/sw.js`, answers from them. Saved files are served cache-first, so a changed asset needs a new URL (`hashed`). Test by saving a tag, then stopping the dev server and reloading.

## Code style and commits

- Match existing files: 2-space indentation in JS and SCSS; short, wrapped template lines.
- Commit messages are short, lowercase and descriptive (`add player order controls`). Keep content changes (posts, `index.md`) and tooling changes in separate commits.
- PRs explain what changed and why, with screenshots for visual changes; call out feed changes (`podfeed.njk`, `rss.njk`) and new minutes.
