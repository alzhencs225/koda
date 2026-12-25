// Runs koda without the website and sends alerts to Discord or Telegram.
// Setup is explained in docs/bot.md. It only makes paper trades.
//
//   npm run bot              start
//   npm run bot -- --test    send one test message
//   npm run bot -- --chat    show the chat ids your Telegram bot can see

import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { createServer } from 'vite'

const SETTINGS = '.env.local'
const BACKUP = 'koda-backup.json'
const SAVED = 'koda-bot.json'
const ROUND_MS = 15_000
const RETRY_MS = 60_000
const SCAN_MS = 120_000
const DAY_MS = 24 * 60 * 60 * 1000
/** Say something only when it keeps failing, not after one hiccup. */
const FAILURES_BEFORE_ALERT = 5

if (existsSync(SETTINGS)) process.loadEnvFile(SETTINGS)
const { env } = process
const channels = {
  discordWebhook: env.KODA_DISCORD_WEBHOOK,
  telegramToken: env.KODA_TELEGRAM_TOKEN,
  telegramChat: env.KODA_TELEGRAM_CHAT,
}

const log = (text) => console.log(`${new Date().toLocaleTimeString()}  ${text}`)
function stop(text) {
  console.error(text)
  process.exit(1)
}

if (process.argv.includes('--chat')) {
  if (!channels.telegramToken) stop(`add KODA_TELEGRAM_TOKEN to ${SETTINGS} first.`)
  const answer = await fetch(
    `https://api.telegram.org/bot${channels.telegramToken}/getUpdates`,
  )
    .then((response) => response.json())
    .catch(() => stop('telegram could not be reached.'))
  const chats = new Map(
    (answer.result ?? []).flatMap(({ message }) =>
      message ? [[message.chat.id, message.chat.title ?? message.chat.first_name]] : [],
    ),
  )
  if (chats.size === 0) stop('no chats yet. send your bot any message, then try again.')
  for (const [id, name] of chats) console.log(`KODA_TELEGRAM_CHAT=${id}   (${name})`)
  process.exit(0)
}

if (!channels.discordWebhook && !(channels.telegramToken && channels.telegramChat)) {
  stop(`no place to send alerts yet. follow docs/bot.md to fill in ${SETTINGS}.`)
}

// Vite reads the same TypeScript files as the website, so both trade alike.
const vite = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
})
const koda = await vite.ssrLoadModule('/src/bot/run.ts')
await vite.close()

async function tell(lines) {
  for (const text of koda.toMessages(lines)) {
    log(text)
    for (const problem of await koda.sendAlert(channels, text)) log(`! ${problem}`)
  }
}

if (process.argv.includes('--test')) {
  const problems = await koda.sendAlert(channels, 'koda says hi. your alerts work.')
  if (problems.length > 0) stop(problems.join('\n'))
  console.log('sent. check your phone.')
  process.exit(0)
}

// A backup that is newer than the bot's own file wins, so you can send new
// traders and rules from the website.
const time = (file) => (existsSync(file) ? statSync(file).mtimeMs : 0)
const source = time(BACKUP) > time(SAVED) ? BACKUP : SAVED
if (!existsSync(source)) {
  stop(`save a backup in koda's settings and move ${BACKUP} into this folder.`)
}
const password = env.KODA_BACKUP_PASSWORD ?? ''
if (password.length < 10) {
  stop(`add KODA_BACKUP_PASSWORD to ${SETTINGS}: the password of your backup.`)
}
let text = readFileSync(source, 'utf8')
if (koda.isLockedBackup(text)) {
  text = await koda.unlockBackup(text, password)
  if (text === null) stop(`KODA_BACKUP_PASSWORD does not open ${source}.`)
}
let state = koda.readBackup(text, env.KODA_RPC_URL ?? '')
if (!state) stop(`${source} does not fit this version of koda. save a new backup.`)
if (source === BACKUP && existsSync(SAVED)) renameSync(SAVED, 'koda-bot.old.json')

const wallets = state.practice.follows.filter((follow) => follow.active)
const scans = env.KODA_SCAN === 'on'
if (wallets.length === 0 && !scans) {
  stop('that backup copies nobody in practice mode. add a wallet on the website first.')
}

async function save() {
  // Written next to it first, so a crash cannot leave half a file.
  const locked = await koda.lockBackup(state, password)
  writeFileSync(`${SAVED}.tmp`, locked, { mode: 0o600 })
  renameSync(`${SAVED}.tmp`, SAVED)
}

let running = true
const wake = new AbortController()
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    running = false
    wake.abort()
  })
}

const valueNow = () => {
  const cash = state.practice.cashUsd
  const { history } = state.practice
  return `$${(history.at(-1)?.valueUsd ?? cash).toFixed(2)}`
}

await tell([
  `koda is watching ${wallets.length} ${wallets.length === 1 ? 'wallet' : 'wallets'}${scans ? ' and scanning for coins' : ''}. paper account: ${valueNow()}.`,
])
await save()

const seen = new Set()
let failures = 0
let nextScan = 0
let nextSummary = Date.now() + DAY_MS

while (running) {
  let wait = ROUND_MS
  try {
    const result = await koda.botStep(state, env.KODA_TELL_SKIPS === 'on')
    state = result.state
    await save()
    await tell(result.lines)
    if (failures >= FAILURES_BEFORE_ALERT) await tell(['koda is connected again.'])
    failures = 0
  } catch (error) {
    failures += 1
    wait = RETRY_MS
    log(`! ${error.message}`)
    if (failures === FAILURES_BEFORE_ALERT) {
      await tell(['koda cannot read solana right now. it keeps trying.'])
    }
  }
  if (scans && Date.now() >= nextScan) {
    nextScan = Date.now() + SCAN_MS
    try {
      await tell(await koda.scanStep(state.practice, seen))
    } catch (error) {
      log(`! scan: ${error.message}`)
    }
  }
  if (Date.now() >= nextSummary) {
    nextSummary += DAY_MS
    await tell([`still running. paper account: ${valueNow()}.`])
  }
  if (running) await sleep(wait, undefined, { signal: wake.signal }).catch(() => {})
}
await tell(['koda stopped.'])
process.exit(0)
