// Works out what a wallet bought or sold from one Solana transaction, by
// comparing its balances before and after. This works for any exchange.

export const SOL_MINT = 'So11111111111111111111111111111111111111112'

/** Dollar coins, which count as money and not as a trade. */
const DOLLAR_MINTS = new Set([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
])

/** Smaller amounts are fees and account deposits, not payments. */
const MIN_PAYMENT_USD = 1

interface TokenBalance {
  mint: string
  owner?: string
  uiTokenAmount: {
    uiAmountString?: string
    /** The amount in the coin's smallest unit. */
    amount?: string
  }
}

/** The parts of a getTransaction answer that are used here. */
export interface SolanaTransaction {
  blockTime?: number | null
  meta: {
    err: unknown
    preBalances: number[]
    postBalances: number[]
    preTokenBalances?: TokenBalance[] | null
    postTokenBalances?: TokenBalance[] | null
  } | null
  transaction: { message: { accountKeys: { pubkey: string }[] } }
}

export interface WalletTrade {
  side: 'buy' | 'sell'
  mint: string
  tokenAmount: number
  /** Null when they swapped one coin for another, with no money involved. */
  paidUsd: number | null
  /** For sales: how much of what they had, from 0 to 1. */
  share?: number
}

function tokenChanges(
  meta: NonNullable<SolanaTransaction['meta']>,
  wallet: string,
): Map<string, number> {
  const changes = new Map<string, number>()
  const add = (balances: TokenBalance[] | null | undefined, sign: number) => {
    for (const { mint, owner, uiTokenAmount } of balances ?? []) {
      if (owner !== wallet) continue
      const amount = Number(uiTokenAmount.uiAmountString ?? 0) * sign
      changes.set(mint, (changes.get(mint) ?? 0) + amount)
    }
  }
  add(meta.preTokenBalances, -1)
  add(meta.postTokenBalances, 1)
  return changes
}

export function readTrades(
  { meta, transaction }: SolanaTransaction,
  wallet: string,
  solPriceUsd: number,
): WalletTrade[] {
  if (!meta || meta.err) return []

  const index = transaction.message.accountKeys.findIndex(
    (key) => key.pubkey === wallet,
  )
  const lamports =
    index === -1 ? 0 : meta.postBalances[index] - meta.preBalances[index]
  let moneyUsd = (lamports / 1e9) * solPriceUsd

  const hadBefore = (mint: string) =>
    (meta.preTokenBalances ?? [])
      .filter((item) => item.mint === mint && item.owner === wallet)
      .reduce((sum, item) => sum + Number(item.uiTokenAmount.uiAmountString ?? 0), 0)

  const coins: { mint: string; change: number }[] = []
  for (const [mint, change] of tokenChanges(meta, wallet)) {
    if (mint === SOL_MINT) moneyUsd += change * solPriceUsd
    else if (DOLLAR_MINTS.has(mint)) moneyUsd += change
    else if (Math.abs(change) > 1e-9) coins.push({ mint, change })
  }

  const gained = coins.some((coin) => coin.change > 0)
  const gaveUp = coins.some((coin) => coin.change < 0)
  const paid = moneyUsd <= -MIN_PAYMENT_USD
  const received = moneyUsd >= MIN_PAYMENT_USD

  return coins.flatMap(({ mint, change }): WalletTrade[] => {
    const isBuy = change > 0
    // Coins that move without anything in return are gifts or transfers.
    if (isBuy ? !paid && !gaveUp : !received && !gained) return []
    const hasMoney = isBuy ? paid : received
    return [
      {
        side: isBuy ? 'buy' : 'sell',
        mint,
        tokenAmount: Math.abs(change),
        paidUsd: hasMoney ? Math.abs(moneyUsd) : null,
        ...(!isBuy && { share: Math.min(1, -change / hadBefore(mint)) }),
      },
    ]
  })
}
