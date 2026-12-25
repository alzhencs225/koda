# A free address of your own

koda works on any address without changes to the code. GitHub Pages stays the
host, and only the name in front of it changes. This example uses
`koda.dino.icu`, a name that Hack Club gives away for free.

**Before you start:** a browser keeps koda's data per address. Go to
**settings** on the old address and save a backup or your account file. Load it
on the new address.

## 1. Tell GitHub

1. Open the repository on GitHub, then **Settings > Pages**.
2. Under **Custom domain**, type `koda.dino.icu` and press **Save**. The check
   fails at first. That is fine, because the name does not exist yet.

Do this first. A name that points to GitHub before anyone claimed it there could
be claimed by somebody else.

## 2. Ask for the name

Go to [dns.hackclub.com](https://dns.hackclub.com), or make a pull request to
[hackclub/dns](https://github.com/hackclub/dns) that adds this to
`dino.icu.yaml`, in alphabetical order:

```yaml
koda:
  - ttl: 600
    type: CNAME
    value: alzhencs225.github.io.
```

Their readme also asks for a way to reach you, in a comment. That is public, so a
Slack ID is better than an email address. Someone at Hack Club has to agree.

## 3. Turn on https

After it is accepted, wait until the check in **Settings > Pages** turns green.
It can take a day. Then switch on **Enforce HTTPS**. koda needs https.

The old address sends people to the new one by itself. Last, change `SITE` in
`src/bot/links.ts`, or set `KODA_SITE` in `.env.local`, so links in alerts use the
new address.

## Other free names

- **GitHub Student Developer Pack:** a `.me` or `.tech` name, free for one year.
  You need to show that you are a student. After that year it costs money.
- **is-a.dev:** free, but it is meant for software projects without a commercial
  goal and may refuse a trading site. It does not allow requests written with AI.
