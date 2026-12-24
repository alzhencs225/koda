# koda.gg

**they trade. koda mirrors it.**

koda.gg is social trading on autopilot for Solana. You pick traders, set an
amount and a few rules, and koda buys when they buy and sells when they sell.
Every copy and every skip comes with a plain reason. It runs entirely in your
browser, with no sign-up.

![The koda.gg autopilot screen with a value chart, open trades and activity](docs/screenshot.jpg)

## Two modes

| | Practice | Live |
| --- | --- | --- |
| Traders | Four made-up characters | Any Solana wallet address |
| Trades and prices | A made-up market | Real, read from Solana and DexScreener |
| Your balance | A pretend $1,000 | A pretend $1,000 |

**koda never trades with real money.** In live mode, each open trade links to
Jupiter, where you can make the same trade yourself and approve it in your own
wallet.

## Features

- A selling plan, take profit and stop loss for each trader
- Three ways to size a copy: a fixed amount, a share of your money, or a share
  of their buy with a cap
- Rules for liquidity, total value, their buy size and coins you already hold
- Max chase: skip a buy when the price already ran too far past what they paid
- Group buys: wait until enough of your traders buy the same coin within an hour
- Limits on open trades and daily losses
- A value chart, price lines for open trades, results by trader and a count of
  what your rules skipped
- Pause, sell one trade or sell everything with one button
- A market page: look up a coin and buy it yourself, with a warning when your
  own rules would have skipped it
- A page for each trade: its price chart, its own targets, and selling a part
- A look at what a wallet did last before you copy it, and a track record for
  everyone you copy
- Skipped trades can still be bought with one click
- A backup file, to keep your data safe or move it to another computer
- Finished trades with the price in, the price out and the time held, which you
  can save as a spreadsheet

## How live mode works

About every 10 seconds, koda asks a Solana connection for new transactions from
each wallet you copy. It compares the wallet's balances before and after to see
what was bought or sold, so it does not depend on one exchange. Then it checks
your rules against current prices from DexScreener.

- It runs only while the page is open.
- Buys older than two minutes are not copied. Sells always are.
- It reads up to 10 new transactions per wallet each time, so it can miss trades
  from very busy wallets.
- Copies cost 1% more and return 1% less than the current price, because a copy
  is always late. Network fees are not included.
- The public connection can be slow or busy. You can add your own in Settings.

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
| `npm test` | Tests the engine, live mode, storage and validation |
| `npm run lint` | Checks for common mistakes |
| `npm run build` | Checks types and builds the site into `dist` |

## How it is organized

```text
src/
  landing/      the website
  app/          the app screens: Autopilot, Market, Traders, Rules, Settings
  components/   small pieces both of them use
  engine/       copying, rules and the practice market, with no React in it
  live/         reading real wallets and prices
  state/        the store, saving and loading
  types/        shared types
  utils/        formatting, validation and page addresses
  styles/       base.css, landing.css and app.css
```

Built with React, TypeScript and Vite. Wallets are found through
[Wallet Standard](https://github.com/wallet-standard/wallet-standard).

## The trades on the website

`src/landing/trades.json` holds real finished trades read from Solana by
`scripts/collect-trades.mjs`. The panels show the best trade found for each
coin. Coins where several wallets bought and sold in step are left out, because
that is often one person. The strip and the win count use a separate sample,
which keeps wins and losses alike. It is a small sample from a short window on
one exchange, so treat it as an example and not as a statistic about trading.
Results are before network fees, and dollar amounts use the price of SOL on the
day of collection.

## Your data

Everything is saved in your browser under `koda_state_v4`. There is no koda
server. In live mode, the wallet addresses you copy are sent to the Solana
connection. The coins involved, and anything you type into the market search, are
looked up on DexScreener.

## Not financial advice, and non-custodial

koda.gg never holds funds and never asks for a signature, seed phrase or private
key. Copying anyone can lose money. koda.gg is not connected to fomo, pump.fun
or Jupiter.

## How it was made

This version was written with [Claude Code](https://claude.com/claude-code),
directed by the project owner. The product research included
[mofo.gg](https://mofo.gg), a copy trading bot for Telegram. No code, text or
images were taken from it.

## License

[MIT](LICENSE)
