#!/bin/sh
# Permanent onion reroute: restore onion keys from Railway secret variables
# every restart, so Maya's .onion address never changes.
mkdir -p /var/lib/tor/onion
if [ -n "$ONION_SECRET_KEY_B64" ]; then
  echo "$ONION_SECRET_KEY_B64" | base64 -d > /var/lib/tor/onion/hs_ed25519_secret_key
fi
if [ -n "$ONION_PUBLIC_KEY_B64" ]; then
  echo "$ONION_PUBLIC_KEY_B64" | base64 -d > /var/lib/tor/onion/hs_ed25519_public_key
fi
if [ -n "$ONION_HOSTNAME" ]; then
  echo "$ONION_HOSTNAME" > /var/lib/tor/onion/hostname
fi
chown -R tor:tor /var/lib/tor
chmod 700 /var/lib/tor/onion
chmod 600 /var/lib/tor/onion/hs_ed25519_secret_key 2>/dev/null || true
su tor -s /bin/sh -c "tor -f /etc/tor/torrc" &
i=0
while [ $i -lt 30 ]; do
  [ -f /var/lib/tor/onion/hostname ] && break
  sleep 2; i=$((i+1))
done
echo "ONION ADDRESS (permanent when ONION_* variables are set):"
cat /var/lib/tor/onion/hostname 2>/dev/null || echo "tor still starting"
cat /var/lib/tor/onion/hostname > /usr/share/nginx/html/onion.txt 2>/dev/null && chmod 644 /usr/share/nginx/html/onion.txt || true
nginx -g 'daemon off;'
