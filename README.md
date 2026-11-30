# ANTSU UI

GitHub Pages frontend: https://www.antsuui.xyz

Live status API: https://antsu-api.edgeone.dev

Each Mac reports independently. The dashboard reads through EdgeOne, which forwards to Cloudflare Workers + D1. No Mac backend or Tailscale is needed. Enter a separately supplied read-only viewer key to view status. Each collector has its own write-only key; no credentials are published here. Reports older than 90 seconds become offline/unknown. The animation studio remains an art preview, not a task control.
