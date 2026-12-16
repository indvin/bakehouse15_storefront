# Bake House 15 — Static Web App for Cloudflare

This folder contains the static frontend for Bake House 15 (`index.html`, `css/`, `js/`, `fonts/`, and `data/*.json`).

## Deploy to Cloudflare
- **Cloudflare Pages:** Connect your GitHub repository, set **Build command** to `exit 0` (or leave blank), and set **Build output directory** to `.` (or the folder where you placed these files).
- **Cloudflare Workers (Static Assets):** Uses `wrangler.toml` with `[assets] directory = "."`.
