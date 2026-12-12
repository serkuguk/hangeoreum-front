#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "$0")"
for script in ./*.sh; do
    bash -n "$script"
done
sha=$(sha256sum < coreano-api.service)
[[ ${sha%% *} == dbc94775a995c0c9416fa0b65045f490b0eb06fbb31bd86174f784b66fdda013 ]] || {
    printf '%s\n' 'API unit bytes do not match the backend Jenkinsfile.' >&2
    exit 1
}
printf '%s\n' 'Bash syntax and API unit checksum OK.'
