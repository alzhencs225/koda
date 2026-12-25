import { useState } from 'react'
import type { FormEvent } from 'react'
import { updateAccount } from '../state/store'
import type { Mode } from '../types/koda'

interface NeverBuyProps {
  mode: Mode
  coins: string[]
}

/** Coins you never want, by name or address. */
function NeverBuy({ mode, coins }: NeverBuyProps) {
  const [typed, setTyped] = useState('')

  function save(neverBuy: string[]) {
    updateAccount(mode, (account) => ({ ...account, neverBuy }))
  }

  function handleAdd(event: FormEvent) {
    event.preventDefault()
    const name = typed.trim().toLowerCase()
    setTyped('')
    if (name && !coins.includes(name)) save([...coins, name])
  }

  return (
    <section>
      <h2>never buy these</h2>
      <form className="paste" onSubmit={handleAdd}>
        <label htmlFor="never-buy">coin name or address</label>
        <div className="paste-row">
          <input
            id="never-buy"
            type="text"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <button type="submit">add</button>
        </div>
      </form>
      <div className="chips small">
        {coins.map((name) => (
          <button
            key={name}
            type="button"
            aria-label={`remove ${name}`}
            onClick={() => save(coins.filter((item) => item !== name))}
          >
            {name.length > 16 ? `${name.slice(0, 6)}…` : name} ×
          </button>
        ))}
      </div>
    </section>
  )
}

export default NeverBuy
