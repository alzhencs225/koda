import { resultOf, saleValue } from '../engine/account'
import type { Account, Position } from '../types/koda'
import { MAKER, MAKER_URL } from '../utils/credit'
import { download } from '../utils/download'
import {
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatSpan,
  formatUsd,
} from '../utils/format'
import { MARK, MARK_CUT } from '../utils/mark'

// Draws a trade as a picture to share. It always says that the money was
// pretend, so nobody takes it for a real win. It is made on your own computer
// and does not say who you copy.

const WIDTH = 1200
const HEIGHT = 675
const EDGE = 72

function drawMark(ctx: CanvasRenderingContext2D, moon: string, night: string) {
  ctx.fillStyle = moon
  ctx.fill(new Path2D(MARK))
  ctx.fillStyle = night
  ctx.fill(new Path2D(MARK_CUT))
}

export async function saveTradePicture(position: Position, account?: Account) {
  const { symbol, sizeUsd, entryPriceUsd, openedAt, closedAt } = position
  const finished = resultOf(position)
  const change =
    finished ?? (account ? saleValue(account, position) - sizeUsd : 0)
  const priceNow =
    position.exitPriceUsd ??
    account?.coins[position.coinId]?.priceUsd ??
    entryPriceUsd

  const style = getComputedStyle(document.documentElement)
  const color = (name: string) => style.getPropertyValue(`--${name}`).trim()
  const family = getComputedStyle(document.body).fontFamily
  const ink = color('ink')
  const mist = color('mist')
  const tone = change < 0 ? color('loss') : color('gain')

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no canvas')

  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    fill: string,
    weight = 600,
  ) => {
    ctx.font = `${weight} ${size}px ${family}`
    // Anyone can give a coin a very long name.
    const room = WIDTH - EDGE - x
    const width = ctx.measureText(text).width
    if (width > room) ctx.font = `${weight} ${(size * room) / width}px ${family}`
    ctx.fillStyle = fill
    ctx.fillText(text, x, y)
  }

  ctx.fillStyle = color('night')
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  // The logo, large and faint behind everything.
  ctx.save()
  ctx.globalAlpha = 0.07
  ctx.translate(600, 51)
  ctx.scale(26, 26)
  ctx.fillStyle = color('moon')
  ctx.fill(new Path2D(MARK))
  // The cut must hide the yellow, so it is not faint.
  ctx.globalAlpha = 1
  ctx.fillStyle = color('night')
  ctx.fill(new Path2D(MARK_CUT))
  ctx.restore()

  ctx.save()
  ctx.translate(EDGE, 56)
  ctx.scale(2.1, 2.1)
  drawMark(ctx, color('moon'), color('night'))
  ctx.restore()
  write('koda.gg', EDGE + 68, 95, 36, ink, 700)

  write(symbol, EDGE, 210, 52, ink, 700)
  write(formatSignedPercent((change / sizeUsd) * 100), EDGE, 355, 150, tone, 700)
  write(`${formatSignedUsd(change)} on ${formatUsd(sizeUsd)}`, EDGE, 420, 40, ink)

  const facts = [
    ['price in', formatPrice(entryPriceUsd)],
    [finished === null ? 'price now' : 'price out', formatPrice(priceNow)],
    [
      finished === null ? 'open for' : 'held for',
      formatSpan(openedAt, closedAt ?? new Date().toISOString()),
    ],
  ]
  facts.forEach(([label, value], index) => {
    const x = EDGE + index * 300
    write(label, x, 500, 24, mist, 500)
    write(value, x, 536, 32, ink)
  })

  ctx.fillStyle = color('moon')
  ctx.fillRect(EDGE, 582, 6, 34)
  write('practice trade, pretend money', EDGE + 22, 609, 28, color('moon'))

  // Who made koda. NOTICE.md asks to keep it.
  const credit = `made with koda, by ${MAKER}`
  const where = `${MAKER_URL.replace('https://', '')}/koda`
  ctx.textAlign = 'right'
  ctx.fillStyle = mist
  ctx.font = `500 22px ${family}`
  ctx.fillText(credit, WIDTH - EDGE, 582)
  ctx.fillText(where, WIDTH - EDGE, 612)
  ctx.textAlign = 'left'

  const picture = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  if (!picture) throw new Error('no picture')
  const name = symbol.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
  download(`koda-${name || 'trade'}.png`, picture, 'image/png')
}
