import { useState } from 'react'
import Dialog from '../components/Dialog'
import TraderFace from '../components/TraderFace'
import type { Follow, Mode } from '../types/koda'
import { shortAddress } from '../utils/format'
import CopyDialog from './CopyDialog'
import { newFollow, startCopying } from './newFollow'
import WalletLook from './WalletLook'

interface LinkedTraderProps {
  mode: Mode
  wallet: string
  onClose: () => void
}

/** A trader from a link. Nobody is copied until you choose to. */
function LinkedTrader({ mode, wallet, onClose }: LinkedTraderProps) {
  const [draft, setDraft] = useState<Follow | null>(null)
  const name = shortAddress(wallet)

  if (draft) {
    return (
      <CopyDialog
        mode={mode}
        follow={draft}
        isNew
        onClose={onClose}
        onSave={(follow) => startCopying(mode, follow)}
      />
    )
  }
  return (
    <Dialog title={`look at ${name}`} onClose={onClose}>
      <div className="ticket">
        <div className="trader-line">
          <TraderFace id={wallet} />
          <p className="mono">{wallet}</p>
        </div>
        <div className="heads-up">
          <strong>a link opened this trader</strong>
          <p>
            you do not copy them yet. anyone can make a link, also the trader,
            who earns when others buy after them. look at what they did first.
          </p>
        </div>
        <WalletLook address={wallet} />
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            no thanks
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => setDraft(newFollow(mode, wallet, name))}
          >
            set up a copy
          </button>
        </div>
      </div>
    </Dialog>
  )
}

export default LinkedTrader
