#!/usr/bin/env bash
set +ax
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 && ( $1 == check || $1 == apply ) && $3 =~ ^[0-9a-f]{64}$ ]] || fail 'Usage: migrate.sh {check|apply} NEW_APP_JAR JAR_SHA256'
[[ $(id -un) == deploy && $HOME == /home/deploy ]] || fail 'Run as deploy.'
bundle=$(cd -- "$(dirname -- "$0")" && pwd)
app=$HOME/projects/coreano-api
env_file=$app/coreano-api.env
[[ -f $env_file && ! -L $env_file && $(stat -c '%U %a' "$env_file") == 'deploy 600' ]] || fail 'Expected deploy-owned mode 600 API env file.'

exec 9>> "$app/.deploy.lock"
flock -n 9 || fail 'Another database operation or API deploy holds the lock.'
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cp -- "$2" "$work/build.jar"
actual=$(sha256sum < "$work/build.jar")
[[ ${actual%% *} == "$3" ]] || fail 'JAR checksum mismatch.'
cd "$work"
unzip -q build.jar 'BOOT-INF/lib/*' 'BOOT-INF/classes/db/migration/*'

DB_URL=$(sed -n 's/^DB_URL=//p' "$env_file")
DB_USERNAME=$(sed -n 's/^DB_USERNAME=//p' "$env_file")
DB_PASSWORD=$(sed -n 's/^DB_PASSWORD=//p' "$env_file")
[[ $DB_URL == jdbc:postgresql://127.0.0.1:5432/hangeoreum && $DB_USERNAME == hangeoreum && $DB_PASSWORD =~ ^[0-9a-f]{64}$ ]] || fail 'Unexpected database configuration.'
export DB_URL DB_USERNAME DB_PASSWORD
java --class-path 'BOOT-INF/lib/*' "$bundle/RecoverDb.java" "$1"
