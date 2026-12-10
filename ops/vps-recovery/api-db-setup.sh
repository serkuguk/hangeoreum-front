#!/bin/bash
set +ax
set -euo pipefail
umask 077
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
cd /

fail() { printf '%s\n' "$*" >&2; exit 1; }

[[ $EUID == 0 ]] || fail 'Run this script with sudo.'
app_dir=/home/deploy/projects/coreano-api
env_file=$app_dir/coreano-api.env
front_url=https://hangeoreum-app.duckdns.org
[[ $(getent passwd deploy | cut -d: -f6) == /home/deploy && $(id -u deploy) != 0 ]] ||
    fail 'Expected the unprivileged deploy account with home /home/deploy.'
[[ ! -e $env_file && ! -L $env_file ]] || fail "Existing file: $env_file"
for tool in openssl psql runuser setsid; do
    command -v "$tool" >/dev/null || fail "Missing command: $tool"
done

admin_psql() {
    # Detach from the terminal so psql's \password reads from the private pipe.
    runuser -u postgres -- env -i PATH="$PATH" PGCONNECT_TIMEOUT=5 PGPASSFILE=/dev/null \
        setsid --wait psql -Xw -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5432 -U postgres "$@"
}

existing=$(admin_psql -d postgres -Atc "
    SELECT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hangeoreum')
        OR EXISTS (SELECT FROM pg_database WHERE datname = 'hangeoreum');")
[[ $existing == f ]] || fail 'The PostgreSQL hangeoreum role or database already exists; nothing was changed.'
runuser -u deploy -- mkdir -p -- "$app_dir"
runuser -u deploy -- test -w "$app_dir" || fail "deploy cannot write to $app_dir"

unset db_password jwt_secret
db_password=$(openssl rand -hex 32)
jwt_secret=$(openssl rand -hex 64)
stage='creating the application role'
trap 'status=$?; if (( status != 0 )); then printf "Setup stopped while %s. Inspect the role, database and env file before retrying.\n" "$stage" >&2; fi' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

printf '%s\n' "$db_password" "$db_password" |
    admin_psql -d postgres -q -1 \
        -c "SET password_encryption = 'scram-sha-256';" \
        -c 'CREATE ROLE hangeoreum LOGIN;' \
        -c '\password hangeoreum'

stage='creating the empty database'
admin_psql -d postgres -c 'CREATE DATABASE hangeoreum OWNER hangeoreum TEMPLATE template0 ALLOW_CONNECTIONS false;'
admin_psql -d postgres -c '
    REVOKE ALL ON DATABASE hangeoreum FROM PUBLIC;
    ALTER DATABASE hangeoreum ALLOW_CONNECTIONS true;'
admin_psql -d hangeoreum -c '
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    ALTER SCHEMA public OWNER TO hangeoreum;'

app_psql() {
    runuser -u deploy -- env -i PATH="$PATH" PGCONNECT_TIMEOUT=5 PGPASSFILE=/dev/null \
        setsid --wait psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 5432 -U hangeoreum -d hangeoreum "$@"
}

stage='checking the loopback login and ownership'
if app_psql -w -c 'SELECT 1;' >/dev/null 2>&1; then
    fail 'Loopback login accepted the role without its password. Check pg_hba.conf.'
fi
owned=$(printf '%s\n' "$db_password" | app_psql -WAtc "
    SELECT current_user = 'hangeoreum'
        AND (SELECT pg_get_userbyid(datdba) = current_user FROM pg_database WHERE datname = current_database())
        AND (SELECT pg_get_userbyid(nspowner) = current_user FROM pg_namespace WHERE nspname = 'public');")
[[ $owned == t ]] || fail 'Unexpected owner for the new database or public schema.'

stage='publishing the private environment file'
printf '%s\n' \
    'DB_URL=jdbc:postgresql://127.0.0.1:5432/hangeoreum' \
    'DB_USERNAME=hangeoreum' \
    "DB_PASSWORD=$db_password" \
    "JWT_SECRET=$jwt_secret" \
    "FRONT_ORIGIN=$front_url" \
    "FRONT_URL=$front_url" |
    runuser -u deploy -- sh -euc '
        umask 077
        tmp=$(mktemp -- "$1/.env.XXXXXXXX")
        trap '\''rm -f -- "$tmp"'\'' EXIT
        cat > "$tmp"
        test "$(wc -l < "$tmp")" -eq 6
        ln -T -- "$tmp" "$1/coreano-api.env"
    ' sh "$app_dir"

printf 'Prepared empty PostgreSQL database hangeoreum and %s (deploy, mode 600).\n' "$env_file"
