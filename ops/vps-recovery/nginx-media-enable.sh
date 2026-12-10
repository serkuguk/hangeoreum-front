#!/usr/bin/env bash
set -euo pipefail

[[ $EUID == 0 ]] || { echo 'Run with sudo bash nginx-media-enable.sh' >&2; exit 1; }
site=/etc/nginx/sites-available/hangeoreum-frontend
[[ -f $site && ! -L $site ]] || { echo 'Unexpected nginx site.' >&2; exit 1; }
[[ $(readlink -f /etc/nginx/sites-enabled/hangeoreum-frontend) == "$site" ]] || exit 1
nginx -t
work=$(mktemp -d /etc/nginx/.hangeoreum-media.XXXXXXXX)
cp -p -- "$site" "$work/before.conf"
printf 'Backup: %s/before.conf\n' "$work"

python3 - "$work/before.conf" "$work/next.conf" <<'PY'
import pathlib
import sys

source = pathlib.Path(sys.argv[1]).read_text()
marker = '    ssl_certificate /etc/letsencrypt/live/hangeoreum-app.duckdns.org/fullchain.pem;'
gate = '    location ~ ^/(api|media)(/|$) {\n        return 503;\n    }'
assert source.count(marker) == 1, 'Unexpected TLS configuration'
before, tls = source.split(marker)
assert tls.count(gate) == 1, 'Expected one closed media route in TLS site'
assert 'location ~ ^/media/' not in tls, 'Media route already configured'
# Match the passive formats accepted by MediaStorage; keep the existing fallback closed.
route = r'''    location ~ ^/media/(avatars|topics|clips|words|alphabet)/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|aac)$ {
        limit_except GET { deny all; }
        proxy_pass http://127.0.0.1:8082;
        proxy_set_header Host $server_name;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_hide_header X-Content-Type-Options;
        add_header X-Content-Type-Options nosniff always;
    }

'''
pathlib.Path(sys.argv[2]).write_text(before + marker + tls.replace(gate, route + gate, 1))
PY

# Verify known existing files directly before changing nginx.
paths=(
    /media/avatars/b113b329-8f7e-4372-9a80-958867bb97c8.png
    /media/topics/0d6c0f71-8a4e-411d-8d77-fa3f2efac989.png
    /media/clips/95d78085-eb81-4437-a10d-2304a43f0773.mp4
)
for path in "${paths[@]}"; do
    [[ $(curl --noproxy '*' -sS -I --max-time 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:8082$path") == 200 ]]
done
cmp -s -- "$site" "$work/before.conf"
chmod --reference="$site" "$work/next.conf"
chown --reference="$site" "$work/next.conf"
rollback() {
    status=$?
    trap - EXIT
    if (( status != 0 )); then
        cp -p -- "$work/before.conf" "$work/restore.conf"
        mv -f -- "$work/restore.conf" "$site"
        nginx -t && systemctl reload nginx
        echo "Activation failed; restored $work/before.conf" >&2
    fi
    exit "$status"
}
trap rollback EXIT
mv -f -- "$work/next.conf" "$site"
nginx -t
systemctl reload nginx

# New workers take over asynchronously after reload.
probe() {
    local expected=$1 path=$2 range=${3:-} code
    local -a extra=()
    [[ -z $range ]] || extra=(-H "Range: $range")
    for attempt in {1..10}; do
        code=$(curl --noproxy '*' -sS --max-time 10 --resolve hangeoreum-app.duckdns.org:443:127.0.0.1 \
            "${extra[@]}" -o /dev/null -w '%{http_code}' "https://hangeoreum-app.duckdns.org$path") || code=000
        [[ $code != "$expected" ]] || { printf '%s %s\n' "$code" "$path"; return 0; }
        sleep 1
    done
    printf 'Expected %s, got %s: %s\n' "$expected" "$code" "$path" >&2
    return 1
}
probe 200 "${paths[0]}"
probe 200 "${paths[1]}"
probe 206 "${paths[2]}" bytes=0-15
probe 404 /media/avatars/diagnostic-missing.png
probe 503 /media/avatars/diagnostic-missing.svg
probe 401 /api/v1/me
echo 'HTTPS media enabled and checked.'
