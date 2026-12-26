// Two short notes for a trade, made by the browser itself. Up for a buy, down
// for a sale.

const NOTES = { buy: [523, 784], sell: [784, 523] }
const NOTE_S = 0.11

let context: AudioContext | undefined

export function playTrade(side: keyof typeof NOTES) {
  try {
    context ??= new AudioContext()
    // Browsers keep it quiet until you clicked something on the page.
    void context.resume().catch(() => {})
    const start = context.currentTime
    NOTES[side].forEach((pitch, index) => {
      const at = start + index * NOTE_S
      const note = context!.createOscillator()
      const volume = context!.createGain()
      note.frequency.value = pitch
      volume.gain.setValueAtTime(0.08, at)
      volume.gain.exponentialRampToValueAtTime(0.001, at + NOTE_S * 1.6)
      note.connect(volume).connect(context!.destination)
      note.start(at)
      note.stop(at + NOTE_S * 1.6)
    })
  } catch {
    // This browser has no sound. The trade still shows on the page.
  }
}
