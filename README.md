# BTCC blockchain explorer

This is a zero-dependency blockchain explorer for BTCC.

It uses `https://api.btc-classic.org` as the live data source. The small Node.js
server serves the static page and proxies API requests so the browser does not
depend on upstream CORS headers.

## Run

```powershell
node .\contrib\temp-explorer\server.js
```

Then open:

```text
http://127.0.0.1:8787/
```

Optional environment variables:

- `PORT`: local port, default `8787`
- `HOST`: local host, default `127.0.0.1`
- `BTCC_API`: upstream API, default `https://api.btc-classic.org`
