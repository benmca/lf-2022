#!/bin/bash
# Restore assets/, img/ and snd/ from the Dropbox backup into this repo.
# No deletes: local files missing from the backup are left alone.
#
#   ./backup-from-dropbox.sh            copy from the local Dropbox folder (~/Dropbox/backups/lf-site)
#   ./backup-from-dropbox.sh --rclone   copy via rclone (e.g. on Linux, no Dropbox client)
#
# rclone source defaults to dropbox:backups/lf-site; override with LF_RCLONE_REMOTE.
set -e
BACKUP_DIR="$HOME/Dropbox/backups/lf-site"
RCLONE_REMOTE="${LF_RCLONE_REMOTE:-dropbox:backups/lf-site}"

case "$1" in
    --rclone) USE_RCLONE=1 ;;
    "") USE_RCLONE= ;;
    *) echo "usage: $0 [--rclone]" >&2; exit 1 ;;
esac

for dir in assets img snd; do
    if [ -n "$USE_RCLONE" ]; then
        rclone copy -v "$RCLONE_REMOTE/$dir" "./$dir"
    else
        rsync -av "$BACKUP_DIR/$dir/" "./$dir/"
    fi
done
