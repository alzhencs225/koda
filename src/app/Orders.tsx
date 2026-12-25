import { cancelOrder, ordersOf } from '../engine/orders'
import { updateAccount } from '../state/store'
import type { Account } from '../types/koda'
import { formatPrice, formatUsd } from '../utils/format'

/** Orders that wait for a lower price. Shows nothing without any. */
function Orders({ account }: { account: Account }) {
  const orders = ordersOf(account)
  if (orders.length === 0) return null
  return (
    <section>
      <h2>waiting for a lower price</h2>
      <ul className="rows">
        {orders.map((order) => {
          const price = account.coins[order.coinId]?.priceUsd
          return (
            <li key={order.id} className="trade">
              <div>
                <strong>{order.symbol}</strong>
                <p>
                  buys {formatUsd(order.sizeUsd)} at {formatPrice(order.priceUsd)}
                  {price !== undefined && `, now ${formatPrice(price)}`}
                </p>
              </div>
              <button
                type="button"
                aria-label={`cancel the order for ${order.symbol}`}
                onClick={() =>
                  updateAccount('practice', (current) =>
                    cancelOrder(current, order.id),
                  )
                }
              >
                cancel
              </button>
            </li>
          )
        })}
      </ul>
      <p className="fine">
        {account.autopilot
          ? 'orders end after a week.'
          : 'autopilot is paused, so orders wait until you start it. they end after a week.'}
      </p>
    </section>
  )
}

export default Orders
