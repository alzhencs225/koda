import { expect, it } from 'vitest'
import { linkMaker } from './links'

it('makes links to a page of koda', () => {
  expect(linkMaker({ site: 'https://koda.example/a/' })('market/abc')).toBe(
    'https://koda.example/a/#/app/market/abc',
  )
})

it('can open koda inside a wallet app', () => {
  const link = linkMaker({ site: 'https://koda.example/', wallet: 'Phantom' })
  expect(link('market/abc')).toBe(
    'https://phantom.com/ul/browse/https%3A%2F%2Fkoda.example%2F%23%2Fapp%2Fmarket%2Fabc?ref=https%3A%2F%2Fkoda.example',
  )
})

it('refuses unsafe sites and unknown wallets', () => {
  expect(() => linkMaker({ site: 'http://koda.example' })).toThrow('https')
  expect(() => linkMaker({ wallet: 'other' })).toThrow('phantom or solflare')
})
