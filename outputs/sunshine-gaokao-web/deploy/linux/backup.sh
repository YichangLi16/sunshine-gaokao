#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ $# != 4 ]]; then
    echo 'Usage: bash backup.sh <mysql-client.cnf> <database> <age-public-recipient> <backup-directory>' >&2
    exit 2
fi
credentials=$1
database=$2
recipient=$3
directory=$4
[[ -r "$credentials" && "$database" =~ ^[A-Za-z0-9_]+$ && -n "$recipient" ]] || exit 2
mkdir -p -- "$directory"
partial=$(mktemp "$directory/$database-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
trap 'rm -f -- "$partial"' EXIT
mysqldump --defaults-extra-file="$credentials" --single-transaction --quick --hex-blob --no-tablespaces --set-gtid-purged=OFF "$database" \
    | gzip -c | age -r "$recipient" > "$partial"
# Publish only after each program completed successfully.
archive="$partial.sql.gz.age"
ln -- "$partial" "$archive"
printf '%s\n' "$archive"
