#!/bin/bash
# Full local dev: refresh derived images + MP3 metadata (both skip work that's
# already done), then build and serve with watch. For pure template/text
# iteration, ./serve-fast.sh skips the prep.
rm -rf ./_site/
./make_images.sh
uv run update_mp3_metadata.py
npx @11ty/eleventy --serve
