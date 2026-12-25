#!/usr/bin/env bash
# Tor CodePen: free cloud server + Tor onion service installer.
# Run on a fresh Ubuntu VM (Oracle Always Free works).
set -e
sudo apt-get update
sudo apt-get install -y nginx tor git
sudo rm -rf /var/www/maya-ai
sudo git clone --depth 1 https://github.com/superconductor3d/maya-ai.git /var/www/maya-ai
sudo cp /var/www/maya-ai/server/nginx-tor-codepen.conf /etc/nginx/sites-available/tor-codepen
sudo ln -sf /etc/nginx/sites-available/tor-codepen /etc/nginx/sites-enabled/tor-codepen
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
# Tor onion service -> localhost nginx (IP not revealed to visitors)
sudo mkdir -p /var/lib/tor/tor-codepen
sudo chown -R debian-tor:debian-tor /var/lib/tor/tor-codepen
sudo chmod 700 /var/lib/tor/tor-codepen
if ! grep -q "tor-codepen" /etc/tor/torrc; then
  printf '\nHiddenServiceDir /var/lib/tor/tor-codepen/\nHiddenServicePort 80 127.0.0.1:8080\n' | sudo tee -a /etc/tor/torrc >/dev/null
fi
sudo systemctl restart tor
sleep 5
echo "Clearnet (this server): http://$(curl -s ifconfig.me || echo YOUR_IP):8080/tor-codepen.html"
echo "Tor onion address:"
sudo cat /var/lib/tor/tor-codepen/hostname
echo "Open that .onion address in Tor Browser / Onion Browser."
