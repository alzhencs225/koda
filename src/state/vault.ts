import {
  fromText64,
  importKey,
  isSealed,
  lockText,
  randomBytes,
  seal,
  toText64,
  unlockText,
  unseal,
} from './seal'
import type { Sealed } from './seal'

// Everything koda saves goes through here, and is encrypted before it touches
// the disk. There are two ways to keep the key:
//
// - device: a key the browser holds for koda and will not hand out. It stops
//   people who copy the saved data, but not someone who uses this browser.
// - password: the key is locked with your password, which is saved nowhere.
// - account: the key is locked with a username and 12 words. Also saved nowhere.

const PREFIX = 'koda_'
const HEAD = 'koda_vault'
const MARK = 'v1:'
const PASSWORD_LABEL = 'koda password'

export type VaultMode = 'device' | 'password' | 'account'

/** What opens the vault. An account needs the right username as well. */
export interface Login {
  username?: string
  secret: string
}

/** The header on the disk. It only says which kind of login it needs. */
type Head = Sealed & { kind?: 'account' }

const labelOf = ({ username }: Login) =>
  username === undefined ? PASSWORD_LABEL : `koda account ${username}`

let key: CryptoKey | null = null
/** What this tab believes the header says. Another value means: reload. */
let head: string | null = null
let opened = false
/** Locked texts that could not be opened, for example without their key. */
const broken = new Set<string>()
const texts = new Map<string, string>()
const changeListeners = new Set<(name: string) => void>()
const failListeners = new Set<(failed: boolean) => void>()
let saving: Promise<void> = Promise.resolve()
let failed = false
/** Counts the changes made in this tab. */
let changes = 0

// -------------------------------------------------------- the device key

function openBox(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('koda', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('keys')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('blocked'))
  })
}

async function inBox<T>(
  work: (keys: IDBObjectStore, done: (value: T) => void) => void,
): Promise<T> {
  const box = await openBox()
  try {
    return await new Promise<T>((resolve, reject) => {
      const change = box.transaction('keys', 'readwrite')
      let result: T
      work(change.objectStore('keys'), (value) => {
        result = value
      })
      change.oncomplete = () => resolve(result)
      change.onerror = () => reject(change.error)
      change.onabort = () => reject(change.error)
    })
  } finally {
    box.close()
  }
}

/** The key of this browser. Two tabs that start together get the same one. */
async function deviceKey(): Promise<CryptoKey> {
  const fresh = await importKey(randomBytes(32))
  return inBox<CryptoKey>((keys, done) => {
    const known = keys.get('device')
    known.onsuccess = () => {
      if (known.result) done(known.result as CryptoKey)
      else {
        keys.put(fresh, 'device')
        done(fresh)
      }
    }
  })
}

// ------------------------------------------------------------- opening

function readHead(text: string | null): Head | null {
  if (text === null) return null
  const parsed: unknown = JSON.parse(text)
  if (!isSealed(parsed)) throw new Error('the lock is damaged')
  return parsed
}

const savedNames = () =>
  Object.keys(localStorage).filter(
    (name) => name.startsWith(PREFIX) && name !== HEAD,
  )

async function readAll(current: CryptoKey) {
  for (const name of savedNames()) {
    const saved = localStorage.getItem(name) ?? ''
    if (!saved.startsWith(MARK)) {
      // From before koda encrypted things. Lock it now.
      texts.set(name, saved)
      localStorage.setItem(
        name,
        MARK + (await lockText(current, name, saved)),
      )
      continue
    }
    try {
      texts.set(name, await unlockText(current, name, saved.slice(MARK.length)))
    } catch {
      broken.add(name)
    }
  }
}

/**
 * Has to run before anything reads or saves. Answers 'locked' when it needs a
 * password first.
 */
export async function openVault(): Promise<'open' | 'locked'> {
  try {
    head = localStorage.getItem(HEAD)
    if (readHead(head)) return 'locked'
    key = await deviceKey()
    await readAll(key)
  } catch {
    // No storage or no encryption here. Never fall back to plain text: koda
    // works, but forgets everything when the page closes, and says so.
    if (head !== null) return 'locked'
    key = null
    report(true)
  }
  start()
  return 'open'
}

/** False when the login is wrong. */
export async function unlockVault(login: Login): Promise<boolean> {
  const sealed = readHead(head)
  if (!sealed) return false
  const raw = await unseal(sealed, login.secret, labelOf(login))
  if (raw === null) return false
  key = await importKey(fromText64(raw))
  await readAll(key)
  start()
  return true
}

function start() {
  opened = true
  // Another tab saved something, or changed the lock.
  addEventListener('storage', (event) => {
    const mine = event.key?.startsWith(PREFIX)
    // Something disappears only when another tab erased everything. This tab
    // still knows it all, and must not save it again.
    const erased = mine && event.newValue === null
    if (event.key === HEAD || event.key === null || erased) {
      key = null
      location.reload()
    } else if (mine) refresh(event.key).catch(() => {})
  })
}

/** Reads what another tab saved last. */
export async function refresh(name: string): Promise<void> {
  let text: string
  let before: number
  do {
    // Our own changes go to the disk first, or they would be undone here.
    before = changes
    await saving
    const saved = localStorage.getItem(name)
    if (failed || !key || !saved?.startsWith(MARK)) return
    text = await unlockText(key, name, saved.slice(MARK.length))
  } while (before !== changes)
  if (text === texts.get(name)) return
  texts.set(name, text)
  for (const listener of changeListeners) listener(name)
}

// ----------------------------------------------------- reading and saving

function report(now: boolean) {
  if (now === failed) return
  failed = now
  for (const listener of failListeners) listener(now)
}

async function write(name: string): Promise<void> {
  const text = texts.get(name)
  const current = key
  if (!current || text === undefined) throw new Error('nothing can be saved')
  const locked = await lockText(current, name, text)
  // The password changed while this was being locked.
  if (key !== current) return write(name)
  // The lock changed in another tab. Saving with the old key would lose data.
  if (localStorage.getItem(HEAD) !== head) throw new Error('the lock changed')
  localStorage.setItem(name, MARK + locked)
}

const waiting = new Set<string>()

export const vault = {
  /** Like localStorage, but encrypted. Throws for texts it cannot open. */
  getItem(name: string): string | null {
    if (!opened) throw new Error('the vault is not open')
    if (broken.has(name)) return ''
    return texts.get(name) ?? null
  },
  setItem(name: string, text: string) {
    if (!opened) throw new Error('the vault is not open')
    texts.set(name, text)
    changes += 1
    broken.delete(name)
    // Many changes in a row are saved once, with the newest text.
    if (waiting.has(name)) return
    waiting.add(name)
    saving = saving.then(async () => {
      waiting.delete(name)
      try {
        await write(name)
        report(false)
      } catch {
        report(true)
      }
    })
  },
}

/** Waits until everything is on the disk. Throws when it is not. */
export async function flushVault(): Promise<void> {
  await saving
  if (failed) throw new Error('this browser does not let koda save')
}

export function onVaultChange(listener: (name: string) => void) {
  changeListeners.add(listener)
}

export function onVaultFail(listener: (failed: boolean) => void) {
  failListeners.add(listener)
  listener(failed)
}

// ------------------------------------------------------------ the password

export function vaultMode(): VaultMode {
  if (head === null) return 'device'
  try {
    return readHead(head)?.kind ?? 'password'
  } catch {
    return 'password'
  }
}

/** Locks everything again with a new key, in one go. */
async function changeKey(next: CryptoKey, nextHead: string | null) {
  await flushVault()
  const locked = await Promise.all(
    [...texts].map(
      async ([name, text]) =>
        [name, text, MARK + (await lockText(next, name, text))] as const,
    ),
  )
  // Something was saved in the meantime. Trying again is safe.
  if (locked.some(([name, text]) => texts.get(name) !== text)) {
    return changeKey(next, nextHead)
  }
  if (localStorage.getItem(HEAD) !== head) throw new Error('the lock changed')
  // From here on nothing waits, so other code cannot get in between.
  const before = new Map(
    [HEAD, ...texts.keys()].map((name) => [name, localStorage.getItem(name)]),
  )
  try {
    for (const [name, , text] of locked) localStorage.setItem(name, text)
    if (nextHead === null) localStorage.removeItem(HEAD)
    else localStorage.setItem(HEAD, nextHead)
  } catch (error) {
    for (const [name, text] of before) {
      if (text === null) localStorage.removeItem(name)
      else localStorage.setItem(name, text)
    }
    throw error
  }
  key = next
  head = nextHead
}

export async function setVaultLogin(login: Login): Promise<void> {
  if (!key) throw new Error('this browser does not let koda save')
  const raw = randomBytes(32)
  const next: Head = await seal(toText64(raw), login.secret, labelOf(login))
  if (login.username !== undefined) next.kind = 'account'
  await changeKey(await importKey(raw), JSON.stringify(next))
  // The old key could still open old copies, so it goes too.
  await inBox<void>((keys) => keys.delete('device')).catch(() => {})
}

export async function removeVaultLogin(): Promise<void> {
  await changeKey(await deviceKey(), null)
}

// ----------------------------------------------- moving to another browser

/**
 * Everything koda saved here, still locked. There is no koda server, so this
 * file is how an account gets to another browser.
 */
export async function exportVault(): Promise<string> {
  await flushVault()
  if (head === null) throw new Error('there is no login to protect the file')
  const items = savedNames().map((name) => [name, localStorage.getItem(name)])
  return JSON.stringify({ koda: 'account', head, items: Object.fromEntries(items) })
}

/** The same file, checked. Null when it is something else. */
export function readVaultFile(text: string): Record<string, string> | null {
  try {
    const file = JSON.parse(text) as {
      koda?: unknown
      head?: unknown
      items?: unknown
    }
    if (file.koda !== 'account' || typeof file.head !== 'string') return null
    if (!readHead(file.head)) return null
    if (typeof file.items !== 'object' || file.items === null) return null
    const items = Object.entries(file.items as Record<string, unknown>)
    const fits = items.every(
      ([name, value]) =>
        name.startsWith(PREFIX) &&
        name !== HEAD &&
        typeof value === 'string' &&
        value.startsWith(MARK),
    )
    return fits
      ? { ...(file.items as Record<string, string>), [HEAD]: file.head }
      : null
  } catch {
    return null
  }
}

/** Puts the file in place of everything here. Reload the page afterwards. */
export async function importVault(file: Record<string, string>): Promise<void> {
  await saving
  // Stops this tab from saving over the new data.
  const current = key
  key = null
  const before = Object.fromEntries(
    [...savedNames(), HEAD].flatMap((name) => {
      const value = localStorage.getItem(name)
      return value === null ? [] : [[name, value]]
    }),
  )
  const replace = (items: Record<string, string>) => {
    for (const name of [...savedNames(), HEAD]) localStorage.removeItem(name)
    for (const [name, value] of Object.entries(items)) {
      localStorage.setItem(name, value)
    }
  }
  try {
    replace(file)
  } catch (error) {
    replace(before)
    // Nothing changed after all, so this tab goes on as before.
    key = current
    throw error
  }
}

/** Nobody can bring the data back after this. Reload the page afterwards. */
export async function eraseVault(): Promise<void> {
  await saving
  // Stops this tab from saving anything again.
  key = null
  for (const name of [...savedNames(), HEAD]) localStorage.removeItem(name)
  await inBox<void>((keys) => keys.delete('device')).catch(() => {})
}
