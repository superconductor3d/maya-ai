#!/bin/sh
mkdir -p /var/lib/tor/onion
chown -R tor:tor /var/lib/tor
chmod 700 /var/lib/tor/onion
su tor -s /bin/sh -c "tor -f /etc/tor/torrc" &
i=0
while [ $i -lt 30 ]; do
  [ -f /var/lib/tor/onion/hostname ] && break
  sleep 2; i=$((i+1))
done
echo "ONION ADDRESS:"
cat /var/lib/tor/onion/hostname 2>/dev/null || echo "tor still starting"
nginx -g 'daemon off;'
