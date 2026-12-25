# Real trades

koda's live mode uses paper money. You can let real trades follow it. This page
says how that works and what koda does to keep you safe.

**Real trades can lose all the money you put in.** Most small coins lose value.
If you are not an adult where you live, do this only together with one. Check
which rules and taxes apply to you. koda is hobby software without a warranty.

## Set it up

1. Make a **new wallet** in Phantom, Solflare or Backpack, only for koda. Put in
   a small amount of SOL that you can afford to lose.
2. In koda, open **live** and click **set up** next to "real money".
3. Connect the wallet, set the most you want to spend per trade and per day, and
   save.
4. Click **switch on**, and start autopilot.

When autopilot makes a paper buy, koda prepares the same real buy and your wallet
opens. Approve it or say no. When the paper trade is sold, koda asks to sell the
real one too.

You can also open a coin in **market**, choose **buy with real money**, and sell
it again from the list under "real money".

## What it cannot do

- **It cannot trade while you are away.** Only your wallet has the key, so you
  have to approve each trade. koda will never ask for the key.
- A stop loss works only if the page is open and you approve the sale. A price can
  also fall faster than anyone can sell.
- If you sell only a part of a paper trade, the real one stays whole.
- The [koda bot](bot.md) makes paper trades only.

## How koda keeps it safe

- Off every time you open the page, and off again when you change wallets.
- No buys above your limits. Trades with an unknown result count as spent.
- No fee for koda. A quote with an added fee is refused.
- No coins whose maker can freeze your wallet, and no buys that move the price
  more than 5% by themselves.
- Before your wallet opens, koda reads the transaction. It has to be one swap, for
  your wallet, of the amount you asked, without anything extra in it.
- Every trade is written down before it is sent and never repeated by accident. If
  koda is not sure what happened, it says so and stops.
- What you paid and got is read from Solana afterwards, with all fees counted.

The code: [`realPlan.ts`](../src/engine/realPlan.ts) decides,
[`checkSwap.ts`](../src/live/checkSwap.ts) checks, and
[`runReal.ts`](../src/live/runReal.ts) runs one trade.
