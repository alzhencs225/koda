// Collects the real price of each big win on the website, from the first buy to
// the last sell, and writes it to src/landing/charts.json.
//
//   node scripts/collect-charts.mjs
//
// Pools come from DexScreener and prices from GeckoTerminal. Run it soon after
// collect-trades.mjs, because prices by the minute are not kept forever. It
// skips wins that it already has.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const API = 'https://api.geckoterminal.com/api/v2/networks/solana'
const TRADES = new URL('../src/landing/trades.json', import.meta.url)
const FILE = new URL('../src/landing/charts.json', import.meta.url)
const SHOWN = 6
const POINTS = 72
/** The free service allows only a few questions a minute. */
const PAUSE_MS = 4_000

async function ask(path) {
  for (let i = 0; i < 4; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS * (1 + i * 2)))
    const response = await fetch(API + path, {
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return (await response.json()).data
    if (response.status !== 429) throw new Error(`${path}: ${response.status}`)
  }
  throw new Error('too many requests')
}

/** Small bars for short trades, so every chart has enough detail. */
function barFor(minutes) {
  if (minutes <= 900) return { unit: 'minute', size: 1, seconds: 60 }
  return { unit: 'minute', size: 5, seconds: 300 }
}

/** Fewer points, but the highest and lowest of each group stay. */
function thin(points) {
  if (points.length <= POINTS) return points
  const group = (points.length * 2) / POINTS
  const kept = [points[0]]
  for (let i = 0; i < points.length; i += group) {
    const part = points.slice(Math.floor(i), Math.floor(i + group))
    const sorted = part.toSorted((a, b) => a[1] - b[1])
    kept.push(...[sorted[0], sorted.at(-1)].sort((a, b) => a[0] - b[0]))
  }
  kept.push(points.at(-1))
  return kept.filter((point, i) => i === 0 || point[0] > kept[i - 1][0])
}

const { winners } = JSON.parse(readFileSync(TRADES, 'utf8'))
const known = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}
const charts = {}
for (const trade of winners.slice(0, SHOWN)) {
  if (known[trade.sell]) {
    charts[trade.sell] = known[trade.sell]
    continue
  }
  const end = Date.parse(trade.soldAt) / 1000
  const start = end - trade.heldMinutes * 60
  const { unit, size, seconds } = barFor(trade.heldMinutes)
  // A coin starts in one pool and often moves to another. The pool
  // with the most prices counts, and the others fill in before and after it.
  const listed = await fetch(
    `https://api.dexscreener.com/token-pairs/v1/solana/${trade.mint}`,
  )
  const pairs = (await listed.json()).filter(
    (pair) => pair.pairCreatedAt / 1000 < end,
  )
  const oldest = pairs.toSorted((a, b) => a.pairCreatedAt - b.pairCreatedAt)[0]
  const busiest = pairs.toSorted(
    (a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0),
  )
  const pools = new Set(
    [oldest, ...busiest.slice(0, 2)].filter(Boolean).map((p) => p.pairAddress),
  )
  const found = []
  for (const pool of pools) {
    const { attributes } = await ask(
      `/pools/${pool}/ohlcv/${unit}?aggregate=${size}&limit=1000&currency=usd&token=${trade.mint}&before_timestamp=${Math.ceil(end + seconds)}`,
    )
    found.push(
      attributes.ohlcv_list
        .filter(([at]) => at + seconds > start && at <= end)
        .reverse(),
    )
  }
  found.sort((a, b) => b.length - a.length)
  let best = found[0] ?? []
  for (const bars of found.slice(1)) {
    const earlier = bars.filter(([at]) => at < best[0][0])
    const later = bars.filter(([at]) => at > best.at(-1)[0])
    best = [...earlier, ...best, ...later]
  }
  if (best.length < 5) {
    console.log(`${trade.symbol}: no prices found`)
    continue
  }
  // Each bar gives its open, then its close, so short trades keep their shape.
  const points = best.flatMap(([at, open, , , close]) => [
    [at, open],
    [at + seconds / 2, close],
  ])
  const first = points[0][0]
  const span = points.at(-1)[0] - first
  // Time from 0 to 1000, and the price compared with the first one.
  charts[trade.sell] = thin(points).map(([at, price]) => [
    Math.round(((at - first) / span) * 1000),
    Number((price / points[0][1]).toPrecision(4)),
  ])
  // Saved after each one, so a busy service does not lose the others.
  writeFileSync(FILE, `${JSON.stringify({ ...known, ...charts })}\n`)
  const ratio = charts[trade.sell].map(([, price]) => price)
  console.log(
    `${trade.symbol}: ${best.length} bars, ends at ${ratio.at(-1)}x, top ${Math.max(...ratio)}x, starts ${Math.round((first - start) / 60)} min after the buy and stops ${Math.round((end - points.at(-1)[0]) / 60)} min before the sale, trade made ${(trade.returnedUsd / trade.paidUsd).toFixed(1)}x`,
  )
}
writeFileSync(FILE, `${JSON.stringify(charts)}\n`)
