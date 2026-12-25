#!/bin/sh
tor -f /etc/tor/torrc &
sleep 8
echo "ONION ADDRESS:"
cat /var/lib/tor/onion/hostname 2>/dev/null || echo "tor still starting"
nginx -g 'daemon off;'
