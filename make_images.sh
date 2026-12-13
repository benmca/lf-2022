#!/bin/bash
# Generate derived images from img/ (originals):
#   thumbs/          100x100-bounded thumbnails, same format as the original (calendar, tag pages)
#   display/         1600px-bounded WebP (page backgrounds, player, og:image)
#   episode_images/  3000x3000 JPEG <=740KB for the podcast feed (podfeed.njk)
# An output is (re)made when it's missing or older than its original, so reruns
# only process new or replaced images. (`-nt` is also true when the output
# doesn't exist.) Touching an original, or copying it without preserving its
# mtime, regenerates its outputs.
# Requires ImageMagick (`magick`).

SOURCE_DIR="./img"
JOBS="${JOBS:-8}"

make_derived() {
    img="$1"
    rel="${img#./img/}"

    thumb="./thumbs/$rel"
    if [ "$img" -nt "$thumb" ]; then
        mkdir -p "$(dirname "$thumb")"
        magick "$img" -resize 100x100 -alpha remove "$thumb" && echo -n "t"
    fi

    # x.jpg and x.png would both map to x.webp / x.jpg below; the minute
    # layout uses .png, so it wins
    case "$img" in
        *.png|*.PNG) ;;
        *) [ -f "${img%.*}.png" ] && return ;;
    esac

    display="./display/${rel%.*}.webp"
    if [ "$img" -nt "$display" ]; then
        mkdir -p "$(dirname "$display")"
        magick "$img" -resize '1600x1600>' -alpha remove -strip \
            -quality 78 "$display" && echo -n "d"
    fi

    # Podcast artwork. Settings found by trial and error to pass Apple Podcasts
    # and Overcast — keep this command exactly as is (argument order included).
    episode="./episode_images/${rel%.*}.jpg"
    if [ "$img" -nt "$episode" ]; then
        mkdir -p "$(dirname "$episode")"
        magick "$img" -resize 3000x3000^ -alpha remove -define jpeg:extent=740KB \
            -extent 3000x3000 -gravity center "$episode" && echo -n "e"
    fi
}
export -f make_derived

find "$SOURCE_DIR" -type f \( -iname "*.jpg" -o -iname "*.png" -o -iname "*.jpeg" \) -print0 |
    xargs -0 -n 1 -P "$JOBS" bash -c 'make_derived "$0"'

echo
echo "Derived images up to date in ./thumbs, ./display and ./episode_images"
