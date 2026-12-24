export type AppMode = 'PAPER' | 'LIVE'
export type MirrorMode = 'mirror' | 'manual-close'

export interface FilterConfig {
    minLiquidityUsd: number
    minMarketCapUsd: number
    maxMarketCapUsd: number
    mirrorMode: MirrorMode
}

export interface WatchedWallet {
    id: string
    address: string
    label: string
    enabled: boolean
    addedAt: string
}

export interface FeedEvent {
    id: string
    walletAddress: string
    tokenMint: string
    tokenSymbol: string
    timestamp: string
    kind: 'entry' | 'exit'
    priceUsd: number
    liquidityUsd: number
    marketCapUsd: number
    isFixture: boolean
    passed: boolean
    reasons: string[]
}

export interface PositionRecord {
    id: string
    tokenMint: string
    tokenSymbol: string
    openedAt: string
    mode: AppMode
    sizeUsd: number
    entryPriceUsd: number
    status: 'open' | 'closed'
    sourceEventId?: string
    exitPriceUsd?: number
    closedAt?: string
}

export interface PersistedState {
    version: number
    mode: AppMode
    rpcUrl: string
    filters: FilterConfig
    watchedWallets: WatchedWallet[]
    feed: FeedEvent[]
    paperCashUsd: number
    paperPositions: PositionRecord[]
    livePositions: PositionRecord[]
}