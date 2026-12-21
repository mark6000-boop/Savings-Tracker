# Hosting checklist

1. **Use HTTPS.** Passwords, encryption and the service worker need a secure connection. Free options: Netlify, Cloudflare Pages, Vercel. (Plain `http://` over Wi-Fi will not work for these features.)
2. **Upload every file in this folder**, including `_headers`.
3. **Security headers.** `_headers` works on Netlify and Cloudflare Pages. For nginx, run `python3 tools/make_headers.py` and paste the printed `add_header` lines. GitHub Pages cannot set headers, so use one of the hosts above if you want the strict policy.
4. **After every change to `index.html`, run `python3 tools/make_headers.py`.** The policy names the app's script by its hash, so an old hash blocks the new script.
5. **Updating phones.** Replace the files, then open the app twice. The offline cache always re-checks for new files.
6. **Backups.** Keep a copy outside the app (Settings → Automatic backups → Save a copy). Clearing browser data deletes everything stored in the app.
7. Only people you trust should have the link. There is no login on the page itself; protection is the passwords and the optional lock.
