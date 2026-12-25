import type { Account, Coin, Follow } from '../types/koda'
import {
  applyTargets,
  recordValue,
  traderBought,
  traderSold,
  withPrice,
} from './account'
import { OPENING_BUYS, SAMPLE_COINS, SAMPLE_TRADERS } from './sampleData'

// The made-up market behind the demo on the website. The app itself uses real coins.

/** How far prices swing in one step. There is no upward push built in. */
const PRICE_SWING = 0.09

/** Small repeatable random numbers, so the same steps give the same demo. */
function createRandom(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function moveCoins(
  coins: Record<string, Coin>,
  random: () => number,
): Record<string, Coin> {
  return Object.fromEntries(
    SAMPLE_COINS.map((sample) => {
      const wave =
        Math.sqrt(-2 * Math.log(1 - random())) *
        Math.cos(2 * Math.PI * random())
      // The second term cancels the upward drift that random swings create.
      const change = Math.exp(PRICE_SWING * wave - PRICE_SWING ** 2 / 2)
      const previous = coins[sample.symbol]
      const priceUsd = (previous?.priceUsd ?? sample.priceUsd) * change
      const coin = withPrice(previous, {
        symbol: sample.symbol,
        priceUsd,
        liquidityUsd: sample.liquidityUsd,
        marketCapUsd: sample.marketCapUsd * (priceUsd / sample.priceUsd),
      })
      return [sample.symbol, coin]
    }),
  )
}

function traderActs(
  account: Account,
  random: () => number,
  now: string,
): Account {
  const holds = (follow: Follow) =>
    account.holdings.filter((item) => item.followId === follow.id)

  // A paused trader still gets to sell, so a pause never traps a position.
  const able = account.follows.filter(
    (follow) => follow.active || holds(follow).length > 0,
  )
  if (able.length === 0) return account

  const follow = able[Math.floor(random() * able.length)]
  const behavior = SAMPLE_TRADERS.find((trader) => trader.id === follow.id)
  if (!behavior) return account

  const held = holds(follow)
  const openingBuy = OPENING_BUYS[account.tick - 1]
  const options = SAMPLE_COINS.filter(
    (coin) =>
      coin.marketCapUsd >= behavior.minMarketCapUsd &&
      coin.marketCapUsd <= behavior.maxMarketCapUsd &&
      !held.some((item) => item.coinId === coin.symbol),
  )

  const wantsToSell =
    held.length > 0 &&
    (!follow.active ||
      options.length === 0 ||
      (!openingBuy && random() < behavior.sellChance))
  if (wantsToSell) {
    const { coinId } = held[Math.floor(random() * held.length)]
    const holdings = account.holdings.filter(
      (item) => item.followId !== follow.id || item.coinId !== coinId,
    )
    return traderSold({ ...account, holdings }, follow, coinId, now)
  }

  const coinId =
    openingBuy ?? options[Math.floor(random() * options.length)].symbol
  const range = behavior.maxBuyUsd - behavior.minBuyUsd
  const traderBuyUsd = openingBuy
    ? behavior.maxBuyUsd
    : Math.round(behavior.minBuyUsd + random() * range)
  // How much the price moved before you could react. Usually a little.
  const headStart = openingBuy ? 0.02 : 0.3 * random() ** 3
  const holdings = [...account.holdings, { followId: follow.id, coinId }]
  return traderBought(
    { ...account, holdings },
    follow,
    {
      id: `practice-${account.tick}`,
      coinId,
      traderBuyUsd,
      traderPriceUsd: account.coins[coinId].priceUsd / (1 + headStart),
    },
    now,
  )
}

/** Moves the made-up market one step and lets autopilot react to it. */
export function practiceStep(account: Account, now: string): Account {
  const tick = account.tick + 1
  const random = createRandom(tick * 7919)
  const moved = {
    ...account,
    tick,
    coins: moveCoins(account.coins, random),
  }
  return recordValue(traderActs(applyTargets(moved, now), random, now), now)
}
