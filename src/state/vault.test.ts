import { beforeEach, expect, it, vi } from 'vitest'
import { checkPassword, seal, unseal } from './seal'
import { newWords } from './words'

/** Works like the real one: everything saved shows up in Object.keys. */
let disk: Record<string, string>
let keys: Map<string, unknown>
const reload = vi.fn()

function fakeDatabase() {
  const later = (work: () => void) => setTimeout(work, 0)
  const store = {
    get(name: string) {
      const request = { result: undefined as unknown, onsuccess: () => {} }
      later(() => {
        request.result = keys.get(name)
        request.onsuccess()
      })
      return request
    },
    put: (value: unknown, name: string) => void keys.set(name, value),
    delete: (name: string) => void keys.delete(name),
  }
  const box = {
    createObjectStore: () => store,
    close: () => {},
    transaction() {
      const change = { objectStore: () => store, oncomplete: () => {} }
      setTimeout(() => change.oncomplete(), 5)
      return change
    },
  }
  return {
    open() {
      const request = { result: box, onsuccess: () => {} }
      later(() => request.onsuccess())
      return request
    },
  }
}

function makeDisk() {
  const data = {} as Record<string, string>
  Object.defineProperties(data, {
    getItem: { value: (name: string) => data[name] ?? null },
    setItem: { value: (name: string, text: string) => (data[name] = text) },
    removeItem: { value: (name: string) => delete data[name] },
  })
  return data
}

/** Like opening the page again: nothing is left in memory. */
async function freshPage() {
  vi.resetModules()
  return import('./vault')
}

beforeEach(() => {
  disk = makeDisk()
  keys = new Map()
  reload.mockClear()
  vi.stubGlobal('localStorage', disk)
  vi.stubGlobal('indexedDB', fakeDatabase())
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('location', { reload })
})

const SECRET = 'my wallet 5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mB'

it('never writes plain text to the disk, and reads it back', async () => {
  const first = await freshPage()
  expect(await first.openVault()).toBe('open')
  first.vault.setItem('koda_a', SECRET)
  await first.flushVault()
  expect(JSON.stringify(disk)).not.toContain('5tzF')
  expect((keys.get('device') as CryptoKey).extractable).toBe(false)

  const second = await freshPage()
  await second.openVault()
  expect(second.vault.getItem('koda_a')).toBe(SECRET)
})

it('locks what older versions saved as plain text', async () => {
  disk.koda_state_v4 = SECRET
  const page = await freshPage()
  await page.openVault()
  expect(page.vault.getItem('koda_state_v4')).toBe(SECRET)
  expect(disk.koda_state_v4).not.toContain('5tzF')
})

it('opens only with the right password, and forgets the old key', async () => {
  const first = await freshPage()
  await first.openVault()
  first.vault.setItem('koda_a', SECRET)
  await first.setVaultLogin({ secret: 'four random words' })
  expect(keys.size).toBe(0)
  first.vault.setItem('koda_b', 'saved later')
  await first.flushVault()

  const second = await freshPage()
  expect(await second.openVault()).toBe('locked')
  expect(() => second.vault.getItem('koda_a')).toThrow()
  expect(await second.unlockVault({ secret: 'four random word' })).toBe(false)
  expect(await second.unlockVault({ secret: 'four random words' })).toBe(true)
  expect(second.vault.getItem('koda_a')).toBe(SECRET)
  expect(second.vault.getItem('koda_b')).toBe('saved later')

  await second.removeVaultLogin()
  const third = await freshPage()
  expect(await third.openVault()).toBe('open')
  expect(third.vault.getItem('koda_a')).toBe(SECRET)
}, 20_000)

it('does not undo a change that happens while it reads the disk', async () => {
  const page = await freshPage()
  await page.openVault()
  page.vault.setItem('koda_a', 'old')
  await page.flushVault()
  const reading = page.refresh('koda_a')
  await Promise.resolve()
  await Promise.resolve()
  page.vault.setItem('koda_a', 'new')
  await reading
  await page.flushVault()
  expect(page.vault.getItem('koda_a')).toBe('new')
  expect((await freshPage().then(async (next) => {
    await next.openVault()
    return next.vault.getItem('koda_a')
  }))).toBe('new')
})

it('notices changed and swapped data', async () => {
  const first = await freshPage()
  await first.openVault()
  first.vault.setItem('koda_a', 'one')
  first.vault.setItem('koda_b', 'two')
  await first.flushVault()
  ;[disk.koda_a, disk.koda_b] = [disk.koda_b, disk.koda_a]
  const second = await freshPage()
  await second.openVault()
  // Empty text is not valid saved data, so koda reports it as damaged.
  expect(second.vault.getItem('koda_a')).toBe('')
})

it('forgets instead of saving plain text when encryption is missing', async () => {
  vi.stubGlobal('indexedDB', undefined)
  const page = await freshPage()
  expect(await page.openVault()).toBe('open')
  page.vault.setItem('koda_a', SECRET)
  await expect(page.flushVault()).rejects.toThrow()
  expect(Object.keys(disk)).toEqual([])
  expect(page.vault.getItem('koda_a')).toBe(SECRET)
})

it('keeps password data safe when its lock is damaged', async () => {
  disk.koda_vault = '{"broken":true}'
  disk.koda_a = 'v1:abc.def'
  const page = await freshPage()
  expect(await page.openVault()).toBe('locked')
  await expect(page.unlockVault({ secret: 'anything at all' })).rejects.toThrow()
  expect(disk.koda_a).toBe('v1:abc.def')
})

it('seals files, and refuses a wrong password or a changed file', async () => {
  const file = await seal(SECRET, 'correct password', 'backup')
  expect(JSON.stringify(file)).not.toContain('5tzF')
  expect(await unseal(file, 'correct password', 'backup')).toBe(SECRET)
  expect(await unseal(file, 'wrong password', 'backup')).toBeNull()
  expect(await unseal(file, 'correct password', 'other')).toBeNull()
  const data = (file.data.startsWith('A') ? 'B' : 'A') + file.data.slice(1)
  expect(await unseal({ ...file, data }, 'correct password', 'backup')).toBeNull()
  expect(checkPassword('short', 'short')).toContain('at least')
  expect(checkPassword('long enough one', 'long enough two')).toContain('same')
}, 20_000)

it('opens an account only with its username and words, here and elsewhere', async () => {
  const words = newWords().join(' ')
  const first = await freshPage()
  await first.openVault()
  first.vault.setItem('koda_a', SECRET)
  await first.setVaultLogin({ username: 'alex', secret: words })
  expect(first.vaultMode()).toBe('account')
  // Neither the name nor the words are on the disk or in the file.
  const file = await first.exportVault()
  for (const text of [JSON.stringify(disk), file]) {
    expect(text).not.toContain('alex')
    expect(text).not.toContain(words)
    expect(text).not.toContain('5tzF')
  }

  // Another browser: no saved data and no key.
  for (const name of Object.keys(disk)) delete disk[name]
  keys.clear()
  const second = await freshPage()
  await second.openVault()
  second.vault.setItem('koda_b', 'was here before')
  await second.importVault(second.readVaultFile(file)!)
  const third = await freshPage()
  expect(await third.openVault()).toBe('locked')
  expect(third.vaultMode()).toBe('account')
  expect(await third.unlockVault({ username: 'alexa', secret: words })).toBe(false)
  expect(await third.unlockVault({ secret: words })).toBe(false)
  expect(await third.unlockVault({ username: 'alex', secret: words })).toBe(true)
  expect(third.vault.getItem('koda_a')).toBe(SECRET)
  expect(third.vault.getItem('koda_b')).toBeNull()

  expect(third.readVaultFile('{"koda":"account"}')).toBeNull()
  const odd = { ...JSON.parse(file), items: { other_site: 'v1:x' } }
  expect(third.readVaultFile(JSON.stringify(odd))).toBeNull()
}, 20_000)

it('erases everything, and writes nothing afterwards', async () => {
  disk.other_app = 'not mine'
  const page = await freshPage()
  await page.openVault()
  page.vault.setItem('koda_a', SECRET)
  await page.eraseVault()
  // Autopilot could still try to save before the page is gone.
  page.vault.setItem('koda_a', SECRET)
  await page.flushVault().catch(() => {})
  expect(Object.keys(disk)).toEqual(['other_app'])
  expect(keys.has('device')).toBe(false)
})

it('a second tab does not bring erased data back', async () => {
  let tell: (event: { key: string; newValue: string | null }) => void = () => {}
  vi.stubGlobal('addEventListener', (_name: string, listener: typeof tell) => {
    tell = listener
  })
  const page = await freshPage()
  await page.openVault()
  page.vault.setItem('koda_a', SECRET)
  await page.flushVault()
  delete disk.koda_a
  tell({ key: 'koda_a', newValue: null })
  page.vault.setItem('koda_a', SECRET)
  await page.flushVault().catch(() => {})
  expect(disk).not.toHaveProperty('koda_a')
  expect(reload).toHaveBeenCalled()
})
