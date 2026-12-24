/** A tiny price line for lists. */
function Sparkline({ prices }: { prices: number[] }) {
  if (prices.length < 2) return <span className="spark" />
  const low = Math.min(...prices)
  const range = Math.max(...prices) - low || 1
  const points = prices
    .map((price, index) => {
      const x = (index / (prices.length - 1)) * 100
      return `${x.toFixed(1)},${(28 - ((price - low) / range) * 24).toFixed(1)}`
    })
    .join(' ')
  return (
    <svg
      className="spark"
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={points} />
    </svg>
  )
}

export default Sparkline
