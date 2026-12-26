# Security

## Found a problem?

Please do not open a public issue. Use **Security > Report a vulnerability** on
[GitHub](https://github.com/alzhencs225/koda/security), and say how to repeat it.

**koda will never ask for the seed phrase or private key of your wallet.** Nobody from
koda will ever ask for your koda words or password. Anyone who does is trying to steal
from you.

## What koda does

**Your wallet**

- koda has no access to your keys. It can only ask your wallet, and you answer
  there.
- Before your wallet opens, koda reads the transaction and does not trust the
  service that wrote it. It must be one Jupiter swap, paid from your account, for
  the amount you asked. The result must go to your own account, which koda works
  out by itself. No app fee, a limit on the network tip, and nothing extra.
- The quote is compared with the market price from another service.
- For a buy, two services have to agree on the price of SOL. Otherwise one wrong
  price could turn your limit of $5 into much more SOL.
- koda does not buy coins whose maker can freeze, take, pause or block them, or
  takes a cut of each trade.
- Real money is off each time the page opens, with a limit per trade and per day. You can
  turn real trades off completely in settings, and then koda prepares none.
- koda talks to a wallet for the first time when you click connect. Later it links
  the same account again by itself, but only in live mode. If the wallet has another
  account open, koda asks you to connect again.

**Your data**

- There is no koda server, account or tracking.
- Everything koda saves is encrypted with AES-256-GCM.
- Without a password, the key is kept by your browser, and scripts cannot read it
  out. This helps against copied files, but not against someone who uses your
  unlocked browser.
- With a password, the key is locked with it (PBKDF2-SHA-256, 600,000 rounds). The
  password is saved nowhere and cannot be reset.
- With an account, the key is locked with your username and 12 random words together
  (96 random bits, then the same PBKDF2). Neither is saved in readable form. The account
  is not on a server, so it is only in this browser and in account files you save.
- None of koda's 256 words is on the list that wallets use. A wallet's seed phrase typed
  into koda is refused right away and never saved.
- Backups are always locked with a password.
- After five wrong tries, the sign-in page waits longer each time, up to a minute.
  That slows down a person at your computer. It does not slow down a program that
  copied your saved data, so choose a long password.
- With a password or an account, koda can lock itself after 5, 15 or 60 quiet minutes.
  This is off until you choose it, because autopilot stops while koda is locked.
- Saved data is checked field by field when koda opens. A broken item is left out, you
  are told, and you can save the old text. If something in the list of real trades is
  wrong, you have to agree to your limits again.
- **settings > your data** can erase everything koda saved in this browser, with the key.
  Other open koda tabs notice it and do not save it again.
- A code with rules from someone else is checked like any outside data. It can only hold
  rules and names for the never list. koda shows every rule, and warns about limits it
  would loosen, before you use it.

**The website**

- A content security policy lets only koda's own code run, and the browser refuses
  any code that writes text into the page as HTML.
- Names and numbers from outside services are cleaned before koda shows, saves or
  counts with them. Invisible and direction-changing letters are taken out, because
  they can make one coin look like another.
- koda does not follow a service that sends it on to another address, and stops
  reading an answer that is far too long.
- Your own Solana connection has to use https and has to be the real network.
- koda refuses to run inside other websites.
- Packages may not run their own programs while they are installed, and updates wait a
  week, because stolen packages are usually found in that time.
- GitHub looks through the code for security mistakes (CodeQL) after each change to main
  and every week.
- Publishing uses pinned versions. Tests and checks of the packages and their
  signatures run first.

## What koda cannot do

No software is impossible to hack. Be honest with yourself about these:

- **Solana is public.** Anyone can look up an address and its trades. The Solana
  connection, DexScreener, GeckoTerminal and Jupiter see your internet address and
  what is asked, such as the wallets you copy.
- A virus, a bad browser extension or a fake wallet can see and change what you see.
- Someone with your seed phrase owns your wallet.
- If the GitHub account that publishes koda is taken over, the website can be
  changed. The owner should use two-factor login.
- Websites under the same address share one storage. Other projects published at
  `alzhencs225.github.io` could ask your browser to open koda's data when you have no
  account or password. An own domain name solves this.
- koda has not been checked by an outside security company.
- GitHub Pages cannot send security headers, so the policy is inside the page
  itself. That covers most of it, but not every kind of header. The build also
  writes a `_headers` file, which Cloudflare Pages and Netlify use.
- `.env.local`, used by the bot, and trades you save as a spreadsheet are plain
  text.

## What you can do

1. Use a new wallet for koda with only money you can lose.
2. Read what your wallet shows before you approve.
3. Make an account in **settings > your koda account**.
4. Check the address of the website before you connect.
