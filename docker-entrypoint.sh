#!/usr/bin/env sh

set -eu

envsubst '${API_URL} ${WSS_UPSTREAM_HOST}' < /nginx.conf.template > /etc/nginx/conf.d/default.conf


exec "$@"