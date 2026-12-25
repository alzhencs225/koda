// Links in alerts. They only open koda at the right place. Buying still needs
// a click there, and for real money your approval in your own wallet.

export const SITE = 'https://alzhencs225.github.io/koda/'

/** Wallet apps that can open a page in their own browser, by their public docs. */
const WALLET_BROWSERS: Record<string, string> = {
  phantom: 'https://phantom.com/ul/browse/',
  solflare: 'https://solflare.com/ul/v1/browse/',
}

export interface LinkSettings {
  site?: string
  /** "phantom" or "solflare", to open koda inside that app on a phone. */
  wallet?: string
}

export type MakeLink = (page: string) => string

/** Throws when a setting is wrong, so you notice it before you need the link. */
export function linkMaker({ site = SITE, wallet }: LinkSettings): MakeLink {
  const base = new URL(site)
  if (base.protocol !== 'https:' && base.hostname !== 'localhost') {
    throw new Error('KODA_SITE has to start with https://')
  }
  if (!wallet) return (page) => `${base.href}#/app/${page}`
  const browser = WALLET_BROWSERS[wallet.toLowerCase()]
  if (!browser) throw new Error('KODA_WALLET has to be phantom or solflare')
  return (page) =>
    `${browser}${encodeURIComponent(`${base.href}#/app/${page}`)}?ref=${encodeURIComponent(base.origin)}`
}
