# Tor CodePen on every free no-card host at once

| Host | Card | Instant | Tor onion | Config |
|---|---|---|---|---|
| GitHub Pages | no | live | no (static) | current |
| serv00 | no | manual review hrs-72h | yes (shell) | server/install.sh adapted |
| InfinityFree | no | instant | no SSH | upload files |
| Render free | no | instant | yes in Docker, sleeps 15min | render.yaml + Dockerfile |
| Railway free | no | instant | yes in Docker, sleeps idle | railway.json + Dockerfile |
| Cloudflare Pages | no | instant | no (static) | wrangler.toml |
| Netlify | no | instant, credits | no (static) | netlify.toml |
| Vercel | no | instant | no (static) | vercel.json |
| Deno Deploy | no | instant | no | static entry |
| Hugging Face Space | no | instant | no (static) | index.html copy |
| alwaysdata | no* | instant | daemon risks suspension | SSH upload |

Docker hosts run nginx + tor together; onion address prints in logs.
Static hosts mirror the same repo; root rewrites to tor-codepen.html.
