#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p .tls
extra_san=${1:-}
if [ -e .tls/localhost.key ] || [ -e .tls/localhost.crt ]; then
    echo 'Existing TLS files found in .tls; refusing to overwrite them.' >&2
    exit 1
fi
openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 365 \
    -keyout .tls/localhost.key -out .tls/localhost.crt \
    -subj '/CN=localhost' \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1${extra_san:+,$extra_san}" \
    -addext 'basicConstraints=critical,CA:FALSE' \
    -addext 'keyUsage=critical,digitalSignature,keyEncipherment' \
    -addext 'extendedKeyUsage=serverAuth'
chmod 644 .tls/localhost.crt
echo 'Local certificate created. Start/recreate Nextcloud with docker compose up -d nextcloud.'
