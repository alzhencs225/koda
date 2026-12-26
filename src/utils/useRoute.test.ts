import { beforeAll, expect, it, vi } from 'vitest'

const WALLET = '9HUmkxpDV8G9aBRKzaPEgGezpzZrB3zK5bH6z4JKYz9b'
let parseRoute: typeof import('./useRoute').parseRoute

beforeAll(async () => {
  vi.stubGlobal('location', { hash: '' })
  vi.stubGlobal('window', { addEventListener: () => {} })
  ;({ parseRoute } = await import('./useRoute'))
})

it('opens a coin or a trader from a link', () => {
  expect(parseRoute(`#/app/market/${WALLET}`)).toEqual({
    page: 'app',
    tab: 'market',
    linked: WALLET,
  })
  expect(parseRoute(`#/app/traders/${WALLET}`)).toEqual({
    page: 'app',
    tab: 'traders',
    linked: WALLET,
  })
})

it('drops everything that is not a plain address', () => {
  for (const bad of ['<img src=x>', 'javascript:alert(1)', `${WALLET}?x=1`, '%20']) {
    expect(parseRoute(`#/app/traders/${bad}`)).toEqual({ page: 'app', tab: 'traders' })
  }
  expect(parseRoute(`#/app/rules/${WALLET}`)).toEqual({ page: 'app', tab: 'rules' })
  expect(parseRoute('#/app/nothing')).toEqual({ page: 'app', tab: 'autopilot' })
  expect(parseRoute('#how')).toEqual({ page: 'landing' })
})
