// Collects finished trades from Solana for the website, and writes them to
// src/landing/trades.json. Runs add to what is already there.
//
//   node scripts/collect-trades.mjs 45            a fair sample, wins and losses
//   node scripts/collect-trades.mjs 45 --winners  only trades that at least doubled
//
// Add a page number to --winners, as in --winners=2, to look at other coins.
//
// It takes recent sells, then reads the full history of the token account
// behind each one. Only trades where the coins were bought, and nearly all of
// them were sold again, are kept.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { readTrades, SOL_MINT } from '../src/live/readTrades.ts'

const RPC = 'https://solana-rpc.publicnode.com'
const PUMPSWAP = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA'
const FILE = new URL('../src/landing/trades.json', import.meta.url)
const WORKERS = 4
/** Stays under the limit of the free connection. */
const REQUESTS_PER_SECOND = 6
const MIN_PAID_USD = 20
const MIN_WINNER = 2

const winnersFlag = process.argv.find((arg) => arg.startsWith('--winners'))
const hunting = winnersFlag !== undefined
const page = Number(winnersFlag?.split('=')[1]) || 1
const seconds = Number(process.argv[2]) || 45

let nextSlot = Date.now()

async function rpc(method, params) {
  nextSlot = Math.max(Date.now(), nextSlot + 1000 / REQUESTS_PER_SECOND)
  await new Promise((resolve) => setTimeout(resolve, nextSlot - Date.now()))
  const response = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
  })
  const { result, error } = await response.json()
  if (error) throw new Error(error.message)
  return result
}

const getTransaction = (signature) =>
  rpc('getTransaction', [
    signature,
    {
      encoding: 'jsonParsed',
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 1,
    },
  ])

async function describe(mints) {
  const response = await fetch(
    `https://api.dexscreener.com/tokens/v1/solana/${mints.join(',')}`,
  )
  return response.json()
}

const [solPair] = await describe([SOL_MINT])
const solPrice = Number(solPair.priceUsd)

async function readRoundTrip(signature) {
  const last = await getTransaction(signature)
  if (!last) return null
  const keys = last.transaction.message.accountKeys
  // Some apps pay the network fee for their users, so check every signer.
  let wallet
  let sell
  for (const { pubkey } of keys.filter((key) => key.signer)) {
    wallet = pubkey
    sell = readTrades(last, wallet, solPrice).find(
      (trade) => trade.side === 'sell' && trade.paidUsd,
    )
    if (sell) break
  }
  if (!sell) return null

  const balance = last.meta.preTokenBalances.find(
    (item) => item.owner === wallet && item.mint === sell.mint,
  )
  const account = keys[balance.accountIndex].pubkey
  const history = await rpc('getSignaturesForAddress', [account, { limit: 25 }])
  // Very long histories are mostly bots, and slow to read.
  if (history.length < 2 || history.length >= 25) return null

  const total = { paid: 0, returned: 0, bought: 0, sold: 0 }
  let firstBuy
  let lastSell
  for (const item of history.filter((entry) => !entry.err).reverse()) {
    const transaction = await getTransaction(item.signature)
    if (!transaction) return null
    const trades = readTrades(transaction, wallet, solPrice)
    for (const trade of trades.filter((entry) => entry.mint === sell.mint)) {
      if (trade.paidUsd === null) return null
      if (trade.side === 'buy') {
        firstBuy ??= item
        total.paid += trade.paidUsd
        total.bought += trade.tokenAmount
      } else {
        lastSell = item
        total.returned += trade.paidUsd
        total.sold += trade.tokenAmount
      }
    }
  }

  const share = total.sold / total.bought
  if (!firstBuy || !lastSell || share < 0.98 || share > 1.02) return null
  if (total.paid < MIN_PAID_USD) return null
  return {
    mint: sell.mint,
    paidUsd: Math.round(total.paid),
    returnedUsd: Math.round(total.returned),
    heldMinutes: Math.round((lastSell.blockTime - firstBuy.blockTime) / 60),
    soldAt: new Date(lastSell.blockTime * 1000).toISOString(),
    buy: firstBuy.signature,
    sell: lastSell.signature,
  }
}

const GECKO = 'https://api.geckoterminal.com/api/v2/networks/solana'

async function gecko(path) {
  // This free service allows only a few requests a minute.
  await new Promise((resolve) => setTimeout(resolve, 7_000))
  const response = await fetch(`${GECKO}/${path}`)
  // Too many requests. Carry on with what there is.
  if (!response.ok) return []
  return (await response.json()).data
}

/** Large sells of coins that rose a lot in the last day. */
async function promisingSells() {
  const pools = new Map()
  for (const span of ['24h', '6h', '1h']) {
    for (const pool of await gecko(`trending_pools?duration=${span}&page=${page}`)) {
      pools.set(pool.attributes.address, pool.attributes)
    }
  }
  const rising = [...pools.values()]
    .sort(
      (a, b) =>
        b.price_change_percentage.h24 - a.price_change_percentage.h24,
    )
    .slice(0, 12)

  const lists = []
  for (const { address } of rising) {
    const trades = await gecko(
      `pools/${address}/trades?trade_volume_in_usd_greater_than=300`,
    )
    const sells = trades
      .map((trade) => trade.attributes)
      .filter((trade) => trade.kind === 'sell')
      // The highest prices first, since those sellers did best.
      .sort((a, b) => b.price_from_in_usd - a.price_from_in_usd)
    const seen = new Set()
    lists.push(
      sells
        .filter(({ tx_from_address: wallet }) => {
          const isNew = !seen.has(wallet)
          seen.add(wallet)
          return isNew
        })
        .map((trade) => trade.tx_hash),
    )
  }
  // One from each coin in turn, so no single coin fills the list.
  return Array.from({ length: 40 }, (_, i) => lists.map((list) => list[i]))
    .flat()
    .filter(Boolean)
}

const queue = hunting ? await promisingSells() : []
let before

async function refill() {
  if (hunting) return
  const page = await rpc('getSignaturesForAddress', [
    PUMPSWAP,
    { limit: 1000, ...(before && { before }) },
  ])
  before = page.at(-1).signature
  // PumpSwap has hundreds of trades a second. Taking a few from each page
  // spreads the sample over more time.
  const worked = page.filter((item) => !item.err)
  const picked = worked.filter((_, index) => index % 25 === 0)
  queue.push(...picked.map((item) => item.signature))
}

const stopAt = Date.now() + seconds * 1000
const found = []
let looked = 0
const problems = {}

async function work() {
  while (Date.now() < stopAt) {
    try {
      const signature = queue.shift()
      if (!signature && hunting) return
      if (!signature) {
        await refill()
        // Other workers may be loading the only source.
        await new Promise((resolve) => setTimeout(resolve, 100))
        continue
      }
      looked += 1
      const trade = await readRoundTrip(signature)
      if (trade) found.push(trade)
    } catch (error) {
      // Skip what cannot be read, but count why.
      const reason = String(error.message ?? error).slice(0, 80)
      problems[reason] = (problems[reason] ?? 0) + 1
    }
  }
}
await Promise.all(Array.from({ length: WORKERS }, work))

/**
 * Keeps the best trade of each coin. When several wallets bought and sold a
 * coin at the same times, it is probably one person moving the price with many
 * wallets, so that coin is left out.
 */
function pickWinners(trades) {
  const soldAt = (trade) => new Date(trade.soldAt).getTime() / 60_000
  const boughtAt = (trade) => soldAt(trade) - trade.heldMinutes
  const near = (a, b) => Math.abs(a - b) < 10
  const coordinated = new Set(
    trades
      .filter((one) =>
        trades.some(
          (other) =>
            other !== one &&
            other.mint === one.mint &&
            near(soldAt(one), soldAt(other)) &&
            near(boughtAt(one), boughtAt(other)),
        ),
      )
      .map((trade) => trade.mint),
  )
  const mints = new Set()
  return trades.filter(({ mint }) => {
    if (coordinated.has(mint) || mints.has(mint)) return false
    mints.add(mint)
    return true
  })
}

const ratio = (trade) => trade.returnedUsd / trade.paidUsd
console.log({ problems, finished: found.length, left: queue.length })
const kept = found.filter((trade) => !hunting || ratio(trade) >= MIN_WINNER)

const symbols = {}
const mints = [...new Set(kept.map((trade) => trade.mint))]
for (let i = 0; i < mints.length; i += 30) {
  for (const { baseToken } of await describe(mints.slice(i, i + 30))) {
    symbols[baseToken.address] ??= baseToken.symbol.toLowerCase()
  }
}
const named = kept
  .filter((trade) => symbols[trade.mint])
  .map((trade) => ({ symbol: symbols[trade.mint], ...trade }))

const saved = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}
const key = hunting ? 'winners' : 'sample'
const bySell = new Map(
  [...(saved[key] ?? []), ...named].map((trade) => [trade.sell, trade]),
)
const sorted = [...bySell.values()].sort((a, b) => ratio(b) - ratio(a))
saved[key] = hunting ? pickWinners(sorted) : sorted
writeFileSync(FILE, `${JSON.stringify(saved, null, 2)}\n`)

console.log({ key, looked, added: named.length, total: saved[key].length })
for (const trade of saved[key].slice(0, 14)) {
  console.log(
    trade.symbol,
    `$${trade.paidUsd} -> $${trade.returnedUsd}`,
    `${ratio(trade).toFixed(1)}x`,
    `${trade.heldMinutes}m`,
    trade.soldAt,
  )
}
