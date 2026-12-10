#!/usr/bin/env bash
set -euo pipefail

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 && $# == 1 ]] || fail 'Run as root: nginx-https.sh {http|issue|https|https-media}'
mode=$1
domain=hangeoreum-app.duckdns.org
webroot=/var/www/hangeoreum-acme
cert=/etc/letsencrypt/live/$domain
site=/etc/nginx/sites-available/hangeoreum-recovery.conf
enabled=/etc/nginx/sites-enabled/hangeoreum-recovery.conf

case $mode in
    http) install -d -m 0755 "$webroot" ;;
    issue)
        [[ -e $enabled && -d $webroot ]] || fail 'Configure the HTTP stage first.'
        install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
        cat > /etc/letsencrypt/renewal-hooks/deploy/hangeoreum-nginx <<'HOOK'
#!/bin/sh
set -eu
nginx -t
systemctl reload nginx
HOOK
        chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/hangeoreum-nginx
        certbot certonly --webroot --webroot-path "$webroot" --cert-name "$domain" --domain "$domain"
        [[ -s $cert/fullchain.pem && -s $cert/privkey.pem ]] || fail 'Certbot did not install the expected certificate.'
        systemctl enable --now certbot.timer
        exit 0
        ;;
    https|https-media)
        [[ -s $cert/fullchain.pem && -s $cert/privkey.pem ]] || fail 'Issue the new certificate before enabling HTTPS.'
        [[ -e $enabled ]] || fail 'Configure the HTTP stage first.'
        ;;
    *) fail 'Expected http, issue, https or https-media.' ;;
esac
[[ ! -L $site ]] || fail 'Unexpected sites-available symlink.'
if [[ -e $enabled || -L $enabled ]]; then
    [[ $(readlink -- "$enabled") == "$site" ]] || fail 'Unexpected sites-enabled entry.'
fi
if [[ $mode == http && -f $site ]] && grep -q 'ssl_certificate ' "$site"; then
    fail 'HTTPS is already configured.'
fi

candidate=$(mktemp /etc/nginx/sites-available/.hangeoreum.XXXXXXXX)
previous=
new_link=false
restore() {
    status=$?
    if (( status != 0 )); then
        if [[ -n $previous ]]; then mv -f -- "$previous" "$site"; fi
        if "$new_link"; then unlink -- "$enabled"; fi
    fi
    if [[ -n $previous && -f $previous ]]; then rm -f -- "$previous"; fi
    rm -f -- "$candidate"
}
trap restore EXIT

cat > "$candidate" <<'NGINX'
server {
    listen 80;
    server_name 207.180.212.3;
    root /home/deploy/projects/coreano-frontend/current;
    # Existing frontend Jenkins health check compares the exact index.html bytes.
    location = / { try_files /index.html =404; }
    location / { return 404; }
}
server {
    listen 80;
    listen [::]:80;
    server_name hangeoreum-app.duckdns.org;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/hangeoreum-acme;
        default_type text/plain;
        try_files $uri =404;
    }
NGINX
if [[ $mode == http ]]; then
    printf '%s\n' '    location / { return 503; }' '}' >> "$candidate"
else
    cat >> "$candidate" <<'NGINX'
    location / { return 301 https://hangeoreum-app.duckdns.org$request_uri; }
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name hangeoreum-app.duckdns.org;
    ssl_certificate /etc/letsencrypt/live/hangeoreum-app.duckdns.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/hangeoreum-app.duckdns.org/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    root /home/deploy/projects/coreano-frontend/current;
    index index.html;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;

    location ^~ /api/v1/ {
        client_max_body_size 210m;
        proxy_http_version 1.1;
        proxy_request_buffering off;
        proxy_pass http://127.0.0.1:8082;
    }
    location ^~ /api/ { return 404; }
    location ^~ /actuator { return 404; }
    location = /media { return 404; }
NGINX
    if [[ $mode == https-media ]]; then
        cat >> "$candidate" <<'NGINX'
    location ~ ^/media/(avatars|topics|clips|words|alphabet)/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|mp4|webm|mov|m4v|mp3|wav|ogg|m4a|aac)$ {
        proxy_pass http://127.0.0.1:8082$uri;
        proxy_hide_header X-Content-Type-Options;
        add_header X-Content-Type-Options nosniff always;
    }
NGINX
    fi
    cat >> "$candidate" <<'NGINX'
    location /media/ { return 404; }
    location / { try_files $uri $uri/ /index.html; }
}
NGINX
fi

chmod 0644 "$candidate"
if [[ -f $site ]]; then
    previous=$(mktemp /etc/nginx/sites-available/.hangeoreum-before.XXXXXXXX)
    cp -p -- "$site" "$previous"
fi
if [[ ! -L $enabled ]]; then
    ln -s -- "$site" "$enabled"
    new_link=true
fi
mv -f -- "$candidate" "$site"
nginx -t
systemctl reload nginx
