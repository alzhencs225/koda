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
/** Prices alone are cheap to ask for, so targets are checked more often. */
const PRICES_MS = 5_000
/** A very busy wallet cannot make the bot ask faster than this. */
const MIN_GAP_MS = 2_000
const RETRY_MS = 60_000
const SCAN_MS = 120_000
const ALERTS_MS = 15_000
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

let link
try {
  link = koda.linkMaker({
    site: env.KODA_SITE || undefined,
    wallet: env.KODA_WALLET || undefined,
  })
} catch (error) {
  stop(`${SETTINGS}: ${error.message}`)
}

async function tell(lines) {
  for (const text of koda.toMessages(lines)) {
    log(text)
    for (const problem of await koda.sendAlert(channels, text)) log(`! ${problem}`)
  }
}

if (process.argv.includes('--test')) {
  const problems = await koda.sendAlert(channels, 'koda says hi. your alerts work. ' + link('market'))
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
const rpcProblem = koda.checkRpcUrl(env.KODA_RPC_URL ?? '')
if (rpcProblem) stop(`KODA_RPC_URL in ${SETTINGS}: ${rpcProblem}`)
let state = koda.readBackup(text, env.KODA_RPC_URL ?? '')
if (!state) stop(`${source} does not fit this version of koda. save a new backup.`)
if (source === BACKUP && existsSync(SAVED)) renameSync(SAVED, 'koda-bot.old.json')

const { telegramToken, telegramChat } = channels
const takesOrders = Boolean(telegramToken && telegramChat)
const walletsNow = () => koda.walletsOf(state.practice)
const copying = state.practice.follows.filter((follow) => follow.active).length
const scans = env.KODA_SCAN === 'on'
if (copying === 0 && !scans && !takesOrders && !koda.needsPrices(state) && !koda.hasAlerts(state)) {
  stop('that backup has nothing to do in practice mode. copy a wallet on the website first.')
}

async function save() {
  // Written next to it first, so a crash cannot leave half a file.
  const locked = await koda.lockBackup(state, password)
  writeFileSync(`${SAVED}.tmp`, locked, { mode: 0o600 })
  renameSync(`${SAVED}.tmp`, SAVED)
}

let running = true
/** Solana said that a wallet did something. */
let nudged = false
let failures = 0
let wakeUp = () => {}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    running = false
    wakeUp()
  })
}

const valueNow = () => {
  const cash = state.practice.cashUsd
  const { history } = state.practice
  return `$${(history.at(-1)?.valueUsd ?? cash).toFixed(2)}`
}

await tell([
  `koda is watching ${copying} ${copying === 1 ? 'wallet' : 'wallets'}${scans ? ' and scanning for coins' : ''}. paper account: ${valueNow()}.${takesOrders ? ' write /help to me in telegram to see what you can ask.' : ''}`,
])
await save()

const listen = (wallets) =>
  koda.listenFor(state.rpcUrl, wallets, () => {
    nudged = true
    // After a failure the bot waits it out, so a busy wallet cannot hurry it.
    if (failures === 0) wakeUp()
  })
let heard = walletsNow()
let listener = listen(heard)
/** Starts over when you copy someone else. */
function listenAgain() {
  const wallets = walletsNow()
  if (wallets.join() === heard.join()) return
  listener.stop()
  heard = wallets
  listener = listen(heard)
}

/** Messages from you that still need an answer. */
const inbox = []
async function reply(text) {
  // Telegram refuses a message that is too long, such as a long list of traders.
  for (const part of koda.toMessages(text.split('\n'))) {
    for (const problem of await koda.sendAlert({ telegramToken, telegramChat }, part)) {
      log(`! ${problem}`)
    }
  }
}
if (takesOrders) {
  void koda.readInbox(
    telegramToken,
    telegramChat,
    (text) => {
      const { name, words } = koda.readCommand(text)
      if (name === 'report') {
        void koda.report(state.rpcUrl, words, link).then(reply)
        return
      }
      if (name === 'plans') {
        void reply('getting their old prices. this takes a minute or two.')
        void koda.plans(state.rpcUrl, words).then(reply)
        return
      }
      inbox.push(text)
      wakeUp()
    },
    () => log('! telegram cannot be read right now. it keeps trying.'),
  )
}
/** One at a time and between rounds, so nothing changes the account at once. */
async function answerAll() {
  while (inbox.length > 0) {
    try {
      const answer = await koda.answer(state, inbox.shift(), new Date().toISOString())
      state = {
        ...state,
        practice: answer.practice,
        ...(answer.watching && { watching: answer.watching }),
      }
      await save()
      await reply(answer.text)
    } catch (error) {
      log(`! ${error.message}`)
      await reply('that did not work. try again in a moment.')
    }
  }
}

/** Waits, but not longer than until the next thing happens. */
async function rest(ms) {
  const waiting = new AbortController()
  wakeUp = () => waiting.abort()
  if (running) await sleep(ms, undefined, { signal: waiting.signal }).catch(() => {})
  wakeUp = () => {}
}

const seen = new Set()
let wasReady = false
let fullAt = 0
/** After a problem, wallets rest for a while. Prices go on. */
let pausedUntil = 0
let nextScan = 0
let nextAlerts = 0
let nextSummary = Date.now() + DAY_MS

async function failed(why) {
  failures += 1
  log(`! ${why}`)
  if (failures === FAILURES_BEFORE_ALERT) {
    await tell(['koda cannot read every wallet right now. your targets still work when prices arrive, and it keeps trying.'])
  }
}

while (running) {
  await answerAll()
  listenAgain()
  if (listener.ready() !== wasReady) {
    wasReady = !wasReady
    if (heard.length > 0) log(wasReady ? 'listening. new trades arrive within seconds.' : 'lost the live line. checking every 15 seconds.')
  }
  let wait = koda.needsPrices(state) ? PRICES_MS : ROUND_MS
  try {
    const full =
      Date.now() >= pausedUntil && (nudged || Date.now() - fullAt >= ROUND_MS)
    if (full) {
      nudged = false
      fullAt = Date.now()
    }
    const result = await koda.botStep(state, {
      tellSkips: env.KODA_TELL_SKIPS === 'on',
      link,
      quick: !full,
    })
    // The news can arrive before the transaction can be read.
    if (result.unread) nudged = true
    state = result.state
    if (full || result.lines.length > 0) await save()
    await tell(result.lines)
    if (result.problem) {
      if (result.tired) pausedUntil = Date.now() + RETRY_MS
      await failed(result.problem)
    } else if (full) {
      if (failures >= FAILURES_BEFORE_ALERT) await tell(['koda is connected again.'])
      failures = 0
    }
  } catch (error) {
    wait = RETRY_MS
    fullAt = 0
    nudged = false
    await failed(error.message)
  }
  if (koda.hasAlerts(state) && Date.now() >= nextAlerts) {
    nextAlerts = Date.now() + ALERTS_MS
    try {
      const rung = await koda.alertStep(state, link)
      if (rung.lines.length > 0) {
        state = rung.state
        // Saved first, so an alert never rings twice.
        await save()
        await tell(rung.lines)
      }
    } catch (error) {
      log(`! price alerts: ${error.message}`)
    }
  }
  if (scans && Date.now() >= nextScan) {
    nextScan = Date.now() + SCAN_MS
    try {
      await tell(await koda.scanStep(state.practice, seen, link))
    } catch (error) {
      log(`! scan: ${error.message}`)
    }
  }
  if (Date.now() >= nextSummary) {
    // Not "+=", or a computer that slept for days sends them all at once.
    nextSummary = Date.now() + DAY_MS
    await tell([`still running. paper account: ${valueNow()}.`])
  }
  // Rings during a round count too, but never faster than the shortest gap.
  if (inbox.length > 0) continue
  if (nudged && failures === 0) await sleep(Math.max(0, fullAt + MIN_GAP_MS - Date.now()))
  else await rest(wait)
}
listener.stop()
await tell(['koda stopped.'])
process.exit(0)
