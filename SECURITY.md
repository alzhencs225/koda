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
- koda does not buy coins whose maker can freeze, take, pause or block them, or
  takes a cut of each trade.
- Real money is off each time the page opens, with a limit per trade and per day.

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

**The website**

- A content security policy lets only koda's own code run.
- koda refuses to run inside other websites.
- Publishing uses pinned versions, and tests run first.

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
- `.env.local`, used by the bot, and trades you save as a spreadsheet are plain
  text.

## Stay safe

1. Use a new wallet for koda with only money you can lose.
2. Read what your wallet shows before you approve.
3. Make an account in **settings > your koda account**.
4. Check the address of the website before you connect.
