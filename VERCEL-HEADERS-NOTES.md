# vercel.json notes

vercel.json is JSON, so it cannot hold comments. Keep the notes here.

## Content-Security-Policy: the pinned inline script hash

`script-src` contains a sha256 hash:

    sha256-YjC/BL797m097AOBVRcYINAO4ODD9tQP1N0SkUMnoek=

That hash is the inline theme bootstrap in `index.html` (the small `<script>` in `<head>` that sets
the saved light/dark theme before paint, and hides the static login card for signed-in visitors).
Chrome allows an inline script only if its exact bytes match a hash in the policy.

If that inline script is edited, even by one character, the hash changes and the browser blocks the
script again: the theme flashes and the console logs a CSP violation, which costs Lighthouse
"Best practices". Recompute it and update `vercel.json` in the same change:

    node -e "const fs=require('fs'),c=require('crypto');const h=fs.readFileSync('app/index.html','utf8');const m=h.match(/<script>([\s\S]*?)<\/script>/);console.log('sha256-'+c.createHash('sha256').update(m[1]).digest('base64'))"

## Login card is static

The login card is now plain HTML inside `<main id="app">` in `index.html`, so it paints without
waiting for `app.js`. `acct.js` reuses that markup and only rebuilds it (from the same string it
captured at load) after a logout. If the gate markup changes, change it in `index.html`.
