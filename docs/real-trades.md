# Real trades

koda's live mode trades with the real SOL in your own wallet. This page
says how that works and what koda checks for you.

**Real trades can lose all the money you put in.** Most small coins lose value.
If you are not an adult where you live, do this only together with one. Check
which rules and taxes apply to you. koda is hobby software without a warranty.

## Set it up

1. Make a **new wallet** in Phantom, Solflare or Backpack, only for koda. Put in
   a small amount of SOL that you can afford to lose.
2. In koda, open **live** and link the wallet.
3. Set the most you want to spend per trade and per day, and save.
4. In **traders**, paste the wallet you want to copy.
5. Click **start autopilot**.

When that wallet buys and your rules agree, koda prepares the same buy and your
wallet opens. Approve it or say no. When they sell, or a target is reached, koda asks
to sell yours too. koda always sells all of a real trade, also when they sell only
a part of theirs.

You can also open a coin in **market** and buy it yourself. Everything you hold is
listed under "your real trades", with a button to sell it.

## What it cannot do

- **It cannot trade while you are away.** Only your wallet has the key, so you
  have to approve each trade. koda will never ask for the key.
- A stop loss works only if the page is open and you approve the sale. A price can
  also fall faster than anyone can sell.
- Selling half at the take profit works only in practice.
- If you sold a part somewhere else, koda sells what is still in your wallet.
- The [koda bot](bot.md) makes pretend trades only.

### Why not without asking?

Some trading bots do trade while you sleep. They can, because they hold the key to
a wallet with your money in it. If they get hacked, that money is gone. koda has no
server to keep such a key safe, so it asks you instead.

## What koda checks

- Autopilot is off every time you open the page, and off again when you change wallets.
- No buys above your limits. Trades with an unknown result count as spent.
- No fee for koda. A quote with an added fee is refused.
- No coins whose maker can freeze, take, pause or block them, and no buys that move the price
  more than 5% by themselves.
- Before your wallet opens, koda reads the transaction. It has to be one swap, for
  your wallet, of the amount you asked, with the coins going to your own account,
  and nothing extra in it.
- The quote has to be close to the market price from another service.
- Before a buy, two services have to agree on the price of SOL, within 5%.
- After a pause or a very busy moment, koda may not have read everything a trader
  did. Then it looks whether they still have the coin. If it is gone, that counts as
  a sale, also when they only moved it to another wallet.
- Every trade is written down before it is sent and never repeated by accident. If
  koda is not sure what happened, it says so and stops.
- What you paid and got is read from Solana afterwards, with all fees counted.
- A trade without an answer is "not sure", and koda looks again by itself. If
  Solana never saw it and it has expired, it counts as not sent.

The code: [`realPlan.ts`](../src/engine/realPlan.ts) decides,
[`checkSwap.ts`](../src/live/checkSwap.ts) checks, and
[`runReal.ts`](../src/live/runReal.ts) runs one trade.
