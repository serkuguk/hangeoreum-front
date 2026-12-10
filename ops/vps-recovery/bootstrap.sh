#!/usr/bin/env bash
set -euo pipefail

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 ]] || fail 'Run from the VPS console as root.'
. /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]] || fail 'Expected Ubuntu 24.04 LTS.'
bundle=$(cd -- "$(dirname -- "$0")" && pwd)

case ${1:-} in
    prepare)
        [[ $# == 3 ]] || fail 'Usage: bootstrap.sh prepare ADMIN_PUBLIC_KEY JENKINS_PUBLIC_KEY'
        keys=()
        for file in "$2" "$3"; do
            key=$(cat -- "$file")
            [[ $key == 'ssh-ed25519 '* && $key != *$'\n'* && $key != *$'\r'* ]] || fail 'Expected one Ed25519 public key per file, with LF line endings.'
            keys+=("$key")
            ssh-keygen -lf "$file" >/dev/null
        done
        [[ $(cut -d ' ' -f 2 <<< "${keys[0]}") != "$(cut -d ' ' -f 2 <<< "${keys[1]}")" ]] || fail 'Admin and Jenkins keys must differ.'
        sha=$(sha256sum < "$bundle/coreano-api.service")
        [[ ${sha%% *} == dbc94775a995c0c9416fa0b65045f490b0eb06fbb31bd86174f784b66fdda013 ]] || fail 'API unit does not match the Jenkins contract.'
        apt-get update
        apt-get upgrade -y
        apt-get install -y nginx certbot postgresql-16 openjdk-21-jdk-headless openssh-server ufw curl unzip openssl
        for account in vpsadmin deploy; do
            if ! id "$account" >/dev/null 2>&1; then
                adduser --disabled-password --gecos '' "$account"
            fi
            [[ $(getent passwd "$account" | cut -d: -f6) == /home/$account && $(id -u "$account") -ge 1000 ]] || fail "Unexpected account: $account"
        done
        usermod -aG sudo vpsadmin
        [[ " $(id -nG deploy) " != *' sudo '* ]] || fail 'deploy must be unprivileged.'
        for index in 0 1; do
            account=vpsadmin
            prefix=
            if [[ $index == 1 ]]; then account=deploy; prefix='restrict '; fi
            printf '%s%s\n' "$prefix" "${keys[index]}" | runuser -u "$account" -- bash -euc '
                umask 077
                cd "$HOME"
                install -d -m 0700 .ssh
                if [[ -e .ssh/authorized_keys || -L .ssh/authorized_keys ]]; then
                    cmp -s .ssh/authorized_keys - || { echo "Existing authorized_keys differs" >&2; exit 1; }
                else
                    set -o noclobber
                    cat > .ssh/authorized_keys
                fi
            '
        done
        runuser -u deploy -- bash -euc '
            cd "$HOME"
            install -d -m 0711 projects projects/coreano-frontend projects/coreano-frontend/releases
            install -d -m 0700 projects/coreano-api projects/coreano-api/releases projects/coreano-api/shared projects/coreano-api/shared/uploads .config/systemd/user
            chmod 0711 "$HOME"
        '
        runuser -u deploy -- bash -euc '
            umask 022
            unit=$HOME/.config/systemd/user/coreano-api.service
            if [[ -e $unit || -L $unit ]]; then
                [[ ! -L $unit ]] && cmp -s "$unit" - || { echo "Existing API unit differs" >&2; exit 1; }
            else
                set -o noclobber
                cat > "$unit"
            fi
        ' < "$bundle/coreano-api.service"
        loginctl enable-linger deploy
        uid=$(id -u deploy)
        systemctl start "user@$uid.service"
        runuser -u deploy -- env XDG_RUNTIME_DIR="/run/user/$uid" systemctl --user daemon-reload
        runuser -u deploy -- env XDG_RUNTIME_DIR="/run/user/$uid" systemctl --user enable coreano-api.service
        [[ $(runuser -u postgres -- psql -XAtqc 'SHOW listen_addresses') == localhost ]] || fail 'PostgreSQL must listen on loopback only.'
        printf '%s\n' 'OS and unit prepared. Set a fresh vpsadmin sudo password using passwd and keep the provider console open.'
        ;;
    secure-ssh)
        [[ $# == 1 ]] || fail 'Usage: bootstrap.sh secure-ssh'
        [[ -s /home/vpsadmin/.ssh/authorized_keys && -s /home/deploy/.ssh/authorized_keys ]] || fail 'Install both keys first.'
        cat > /etc/ssh/sshd_config.d/00-hangeoreum-recovery.conf <<'SSH'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers vpsadmin deploy
SSH
        sshd -t
        for account in vpsadmin deploy; do
            effective=$(sshd -T -C "user=$account,host=localhost,addr=127.0.0.1")
            for line in 'port 22' 'permitrootlogin no' 'passwordauthentication no' 'kbdinteractiveauthentication no' 'pubkeyauthentication yes'; do
                grep -Fxq "$line" <<< "$effective" || fail "Unexpected SSH policy: $line"
            done
            grep -Fxq "allowusers $account" <<< "$effective" || fail "Missing SSH allowlist entry: $account"
        done
        if systemctl is-active --quiet ssh.service; then
            systemctl reload ssh.service
        else
            systemctl is-active --quiet ssh.socket || fail 'Neither ssh.service nor ssh.socket is active.'
        fi
        ;;
    *) fail 'Usage: bootstrap.sh {prepare ADMIN_PUBLIC_KEY JENKINS_PUBLIC_KEY|secure-ssh}' ;;
esac
