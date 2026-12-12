#!/bin/bash
# Back up source assets that aren't in git (assets/, img/ originals, snd/) to Dropbox.
# No deletes: files removed locally stay in the backup.
#
#   ./backup-to-dropbox.sh            copy into the local Dropbox folder (~/Dropbox/backups/lf-site)
#   ./backup-to-dropbox.sh --rclone   copy via rclone (e.g. on Linux, no Dropbox client)
#
# rclone target defaults to dropbox:backups/lf-site; override with LF_RCLONE_REMOTE.
set -e
BACKUP_DIR="$HOME/Dropbox/backups/lf-site"
RCLONE_REMOTE="${LF_RCLONE_REMOTE:-dropbox:backups/lf-site}"

case "$1" in
    --rclone) USE_RCLONE=1 ;;
    "") USE_RCLONE= ;;
    *) echo "usage: $0 [--rclone]" >&2; exit 1 ;;
esac

[ -z "$USE_RCLONE" ] && mkdir -p "$BACKUP_DIR"
for dir in assets img snd; do
    if [ -n "$USE_RCLONE" ]; then
        rclone copy -v "./$dir" "$RCLONE_REMOTE/$dir"
    else
        rsync -av "./$dir/" "$BACKUP_DIR/$dir/"
    fi
done
