# Tor CodePen free cloud server + Tor onion service

## The free server found
**Oracle Cloud Always Free** — a real Linux VM, free forever:
2 Arm OCPUs, 12 GB RAM, 200 GB disk, 10 TB outbound/month.
A credit/debit card is required for identity verification only;
Always Free resources are not billed. Idle instances can be
reclaimed, so keep the site/tor service running.

No-card alternatives: GitHub Pages (current host), Cloudflare
Pages (static), Render free web service (sleeps after 15 min).
Only a real VM (Oracle) can run a Tor onion service properly.

## Sign up (your secure step, ~5 minutes)
1. Go to https://cloud.oracle.com/free and create the account.
2. Compute → Instances → Create instance.
3. Image: Canonical Ubuntu 24.04. Shape: Ampere VM.Standard.A1.Flex,
   2 OCPUs, 12 GB. Public subnet, assign public IPv4.
4. Generate SSH key pair and download the private key.
5. Create. Note the public IP.

## Deploy (one paste over SSH)
ssh -i your-key ubuntu@YOUR_PUBLIC_IP
curl -fsSL https://raw.githubusercontent.com/superconductor3d/maya-ai/main/server/install.sh | bash

That installs nginx + tor, clones this repo, serves the studio,
and starts the onion service. Your .onion address prints at the end
and is saved in /var/lib/tor/tor-codepen/hostname.

## How Tor works here
- nginx serves the site on 127.0.0.1:8080 only (localhost).
- torrc: HiddenServiceDir /var/lib/tor/tor-codepen/
  HiddenServicePort 80 127.0.0.1:8080
- Visitors open the .onion address in Tor Browser / Onion Browser.
  The server IP is not revealed to visitors.
- The clearnet GitHub Pages address keeps working at the same time.

## Update the site on the server
cd /var/www/maya-ai && git pull
