#!/bin/zsh
# ./deploy.sh            build, deploy, back up via the local ~/Dropbox folder (Mac)
# ./deploy.sh --rclone   same, but Dropbox copies go through rclone (Linux)
#                        remote name comes from LF_RCLONE_REMOTE (default dropbox:)

backup_flag=()
use_rclone=
case "$1" in
    --rclone) backup_flag=(--rclone); use_rclone=1 ;;
    "") ;;
    *) echo "usage: $0 [--rclone]" >&2; exit 1 ;;
esac

rm -rf ./_site/
./make_thumbs.sh
uv run update_mp3_metadata.py
npx @11ty/eleventy
rsync -avz --delete ./_site/ benmca@listenfaster.com:listenfaster.com/main
# Portfolio copy of the minutes MP3s. Never deletes (rsync's --delete is a
# no-op with a file list, so rclone copy matches what this has always done)
if [[ -n $use_rclone ]]; then
    remote="${${LF_RCLONE_REMOTE:-dropbox:backups/lf-site}%%:*}:"
    rclone copy -v ./snd/1min "${remote}Portfolio/minutes" --include "*.mp3"
else
    rsync -avz --delete ./snd/1min/*.mp3 ~/Dropbox/Portfolio/minutes/
fi
./backup-to-dropbox.sh "${backup_flag[@]}"

