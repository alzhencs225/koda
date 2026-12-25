import { resultOf, saleValue } from '../engine/account'
import type { Account, Position } from '../types/koda'
import { download } from '../utils/download'
import {
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatSpan,
  formatUsd,
} from '../utils/format'

// Draws a trade as a picture to share. It always says that the money was
// pretend, so nobody takes it for a real win. It is made on your own computer
// and does not say who you copy.

const WIDTH = 1200
const HEIGHT = 675
const EDGE = 72

function drawPeaks(ctx: CanvasRenderingContext2D, moon: string, mist: string) {
  ctx.fillStyle = moon
  ctx.fill(new Path2D('M2 13 10 3l5 6 3-3 8 7z'))
  ctx.globalAlpha = 0.55
  ctx.fillStyle = mist
  ctx.fill(new Path2D('M2 15h24l-8 7-3-3-5 6z'))
  ctx.globalAlpha = 1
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

  // The peaks of the logo, large and faint behind everything.
  ctx.save()
  ctx.globalAlpha = 0.07
  ctx.translate(560, 40)
  ctx.scale(24, 24)
  ctx.fillStyle = color('moon')
  ctx.fill(new Path2D('M2 13 10 3l5 6 3-3 8 7z'))
  ctx.fillStyle = mist
  ctx.fill(new Path2D('M2 15h24l-8 7-3-3-5 6z'))
  ctx.restore()

  ctx.save()
  ctx.translate(EDGE, 56)
  ctx.scale(1.9, 1.9)
  drawPeaks(ctx, color('moon'), mist)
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

  const picture = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  if (!picture) throw new Error('no picture')
  const name = symbol.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
  download(`koda-${name || 'trade'}.png`, picture, 'image/png')
}
