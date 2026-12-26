# koda.gg

![They trade. koda mirrors it. Yellow bars on black above a line, and the same bars in black on yellow below it](public/preview.jpg)

**they trade. koda mirrors it.**

koda.gg is social trading on autopilot for Solana. You pick traders, set an
amount and a few rules, and koda buys when they buy and sells when they sell.
Every copy and every skip comes with a plain reason. It runs entirely in your
browser, with no sign-up.

![The first screen of the app: copy a wallet, find traders, and a list of coins on Solana right now](docs/screenshot.jpg)

## Two modes

| | Practice | Live |
| --- | --- | --- |
| Market | Real Solana coins and prices | The same |
| Traders | Any Solana wallet address | The same |
| Your money | A pretend $1,000 | The SOL in the wallet you link |
| You need | Nothing | A Solana wallet, and your OK for each trade |

**koda is completely free and open source, made by [alzhencs225](https://github.com/alzhencs225).**
No fees, no paid plan, no sign-up. Use it, change it and share it. If you publish your
own version, [keep the credit and share your code](#license).

Live mode makes [real trades](docs/real-trades.md). You link your own wallet and
set limits first. Live autopilot is off every time you open the page, and **every
real trade needs your approval in your own wallet**.

The five characters on the website trade in a made-up market. They are only a demo.

## Features

- A selling plan for each trader: take profit, stop loss, a trailing stop that
  follows the price up, a time limit, and a guard that sells before a gain becomes
  a loss
- In practice: sell half at the take profit, let the rest run or sell it at a second
  target, and sell the
  same share they sell. Real trades are always sold whole.
- A trader finder: wallets that took money out of today's biggest rises,
  ranked by what copying them would have made
- A report on any wallet: trades won, profit, how long they hold, and warnings
  about lucky wins, losers they still hold and trades too fast to copy
- A test of selling plans on what a trader really did: koda gets the old prices and
  plays their newest trades again with a stop loss, a take profit or your own numbers.
  One press uses that plan when you copy them. It also works on your own trades
- A link to any trader, to send to a friend. It opens a look at what they did, and
  nobody is copied before you choose to
- Your own leaderboard: every wallet you got a report on, ranked by their
  typical trade, so one lucky win does not count much. It stays in your browser.
- Practice limit orders: buy by itself once the price fell as far as you chose
- Three ways to size a copy: a fixed amount, a share of your money, or a share
  of their buy with a cap
- Rules for liquidity, total value, their buy size and coins you already hold
- Max chase: skip a buy when the price already ran too far past what they paid
- Group buys: wait until enough of your traders buy the same coin within an hour
- Limits on open trades, on one coin, on buys per day and per trader, on daily losses,
  and a stop after a good day
- Cash that copies never touch, and hours of the day in which koda may buy
- Your own sets of rules, saved by name. Send one to a friend as a code: it holds
  no wallets or trades, and koda shows every rule and every loosened limit first
- Your own look: six colors, three backgrounds, text size, movement, sound, colors
  for people who cannot tell green from red, and blurred amounts for when someone
  can see your screen
- Your own practice: start with $10 to $1,000,000, and choose how late a copy lands
- A loss limit for each trader: once they cost you that much, koda stops buying with them
- A wait before buying the same coin again
- Skips coins whose maker can freeze them or create more, and coins that could not
  be checked
- A losing streak limit that stops buying after a few losses in a row
- A never buy list, by coin name or address
- Your numbers for 24 hours, 7 days, 30 days or everything: result, wins, average win
  and loss, dollars won for each dollar lost, the worst fall, and a bar for each day
- Keyboard shortcuts, which you can turn off
- A value chart, price lines for open trades, results by trader and a count of
  what your rules skipped
- Pause, sell one trade or sell everything with one button
- A market page: look up a coin and buy it yourself, with a warning when your
  own rules would have skipped it
- A live scanner: the biggest rises, the most active, the most traded and the
  newest coins, and a filter for your rules
- A watchlist, with how far each coin moved since you added it, and price alerts
- Real candle charts, what a coin's maker can still do, and a list of who is
  buying it
- Real trades through Jupiter with a limit per trade and per day, each one
  approved in your wallet
- Alerts on Discord or Telegram while the website is closed, with the
  [koda bot](docs/bot.md). It hears trades within seconds, and each buy alert has a
  link that opens koda on that coin. The link never buys by itself.
- Run your paper account from Telegram: `/status`, `/buy`, `/sell`, `/copy`, `/report`,
  `/plans` and more
- A page for each trade: its price chart, its own targets, and selling a part
- koda on your home screen, like an app, and your real trades as a spreadsheet
- A look back at the coins your rules skipped: what each rule kept you out of
- A look at what a wallet did last before you copy it, and a track record for
  everyone you copy
- Skipped trades can still be bought with one click
- An optional account with a username and 12 words, without an email
- A backup file, to keep your data safe or move it to another computer
- A picture of any practice trade to share. It always says the money was pretend
- Your own note on any practice trade: why you did it, or what you learned
- Finished trades with the price in, the price out, the time held and your note,
  which you can search and save as a spreadsheet
- A check of your own Solana connection before koda saves it

## How copying works

Solana tells koda when a wallet you copy does something, usually within seconds.
If that connection is down or slow, koda asks for new transactions about every 10 seconds
instead. It compares the wallet's balances before and after to see
what was bought or sold, so it does not depend on one exchange. Then it checks
your rules against current prices from DexScreener.

- The website runs only while the page is open. The [koda bot](docs/bot.md) runs
  without it, on your own computer.
- While you hold something, prices are checked about every 4 seconds for your
  targets.
- The plan test sees the highest and lowest price of each few minutes, but not their
  order, so it counts the low first. A plan that fits the past best is often luck.
- Reports and the finder show the past, from the last few hundred transactions at
  most. They count a 1% worse price each way, but not your rules or network fees.
  They are not a prediction.
- The scanner and charts use a free service with a low limit, so they can be a
  minute behind.
- fomo has no public API and its terms do not allow bots, so koda does not read
  it. The biggest rises come from public Solana market data instead.
- Buys older than two minutes are not copied. Sells always are.
- It reads up to 10 new transactions per wallet each time, so it can miss trades
  from very busy wallets.
- Practice also counts how much your own trade moves the price. In a big market that is
  nearly nothing, in a small one it is a lot. An empty market pays nothing.
- In practice, copies cost 1% more and return 1% less than the current price, because a copy
  is always late. You can make it harder in Settings. Network fees are not included.
- The public connection can be slow or busy. You can add your own in Settings.

## koda and mofo.gg

mofo.gg is a copy trading bot for Telegram. This is from its public docs, read on
December 24, 2026. It may have changed.

| | koda | mofo.gg |
| --- | --- | --- |
| Who has the keys | Only your own wallet | A wallet the bot makes for you, with key export |
| Real trades | You approve each one, with the page open | Made for you, also while you sleep |
| Practice | The real market with a pretend $1,000 | None on the pages I read |
| A coin cannot be checked | Skips it | Goes ahead with the buy |
| Finding people | By wallet address, with a report of their past and your own leaderboard | By username or address, with leaderboards |
| While the page is closed | A free bot on your computer tells you within seconds, with a link to buy. It trades paper money by itself | Its Telegram bot trades for you |
| Limit orders | In practice | With real money |
| Chains | Solana | Solana, BSC, Robinhood Chain and Arc |

## Run it locally

You need [Node.js](https://nodejs.org) 22.12 or newer (an LTS version).

```sh
git clone https://github.com/alzhencs225/koda.git
cd koda
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local server that updates as you edit |
| `npm run bot` | Starts the alert bot, see [docs/bot.md](docs/bot.md) |
| `npm test` | Tests the engine, live mode, storage and validation |
| `npm run lint` | Checks for common mistakes |
| `npm run build` | Checks types and builds the site into `dist` |

## How it is organized

```text
src/
  landing/      the website, privacy and terms
  app/          the app screens: Autopilot, Market, Traders, Rules, Settings
  bot/          the alert bot's commands and messages
  components/   small pieces both of them use
  engine/       copying, rules and the demo market, with no React in it
  live/         reading real wallets and prices
  state/        the store, saving and loading
  types/        shared types
  utils/        formatting, validation and page addresses
  styles/       base, landing, app, live, motion and your own look
```

Built with React, TypeScript and Vite. Wallets are found through
[Wallet Standard](https://github.com/wallet-standard/wallet-standard).

## The trades on the website

`src/landing/trades.json` holds real finished trades read from Solana by
`scripts/collect-trades.mjs`. The panels show the best trade found for each
coin. Coins where several wallets bought and sold in step are left out, because
that is often one person. The website
shows six that went up, and says so. The `sample` list also holds the losing ones,
so you can see both. The demo on the website plays one of the better runs of its
made-up market, and says that too.
Results are before network fees, and dollar amounts use the price of SOL on the
day of collection.

The moving charts show the real price of each coin while the wallet held it,
collected by `scripts/collect-charts.mjs` into `src/landing/charts.json`. The big
number is what the wallet made. It can differ from the line, because many wallets
buy and sell in several parts.

## Your data

Everything is saved in your browser under `koda_state_v6`. There is no koda
server. The wallet addresses you copy are sent to the Solana
connection. The coins involved, the ones you watch, and anything you type
into the market search are looked up on DexScreener. The scanner lists come from Jupiter, and charts and buyers from GeckoTerminal,
and real price checks go to Jupiter. The bot also sends its alerts to the Discord
or Telegram you set up.

What koda saves is encrypted. You can lock it with a username and 12 words, or with
a password. Backups always need a password. [SECURITY.md](SECURITY.md) explains what this protects, what it does not,
and how to report a problem. The website has a [privacy page](https://alzhencs225.github.io/koda/#/privacy)
and [terms](https://alzhencs225.github.io/koda/#/terms) in plain words.

## Not financial advice, and non-custodial

koda.gg never holds funds and never asks for a seed phrase or private key. It asks
your wallet to sign only when you make a real trade, and you can always say no. Copying anyone can lose money. koda.gg is not connected to fomo, pump.fun
or Jupiter.

## How it was made

I did all planning, framework, and research beforehand on how I could execute this
project. Claude Code was used in the design and execution of planning in this
project.

Most of the code was written with [Claude Code](https://claude.com/claude-code),
directed by me. That includes the live mode, the losing streak rule, the never
buy list, the trade highlights, the trader reports and the trader finder. I typed
some of the website text and styles by hand.

Later research, done with Claude Code, included [mofo.gg](https://mofo.gg), a copy
trading bot for Telegram. No code, text or images were taken from it.

## License

Copyright (C) 2026 [alzhencs225](https://github.com/alzhencs225)

koda is free software under the [GNU AGPL, version 3](LICENSE), with one additional
term under its section 7(b): the author credit stays. In plain words:

- Use it and change it for yourself as you like.
- If you publish a version, or run one for other people, keep this credit where they can
  see it, with a working link: **Based on koda by alzhencs225,
  https://github.com/alzhencs225/koda**
- Share the code of that version under the same license.

[NOTICE.md](NOTICE.md) has the exact words, and the licenses of the parts made by
others.
