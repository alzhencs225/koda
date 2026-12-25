const PROMISES = [
  {
    title: 'your keys stay in your wallet.',
    text: 'koda never asks for the seed phrase or private key of your wallet. anyone who asks for it in our name is a thief.',
  },
  {
    title: 'nothing moves without your yes.',
    text: 'every real trade opens your own wallet. koda reads the trade first, and refuses it if the coins would go to anyone but you.',
  },
  {
    title: 'your data is locked.',
    text: 'what koda saves is encrypted in your browser. there is no koda server that could leak it. make an account with a username and 12 words, and only you can open it.',
  },
  {
    title: 'you can check all of it.',
    text: 'the code is free and open source. no accounts, no tracking, no hidden fees.',
  },
]

/** What koda promises about safety, and what nobody can promise. */
function SafetyPromise() {
  return (
    <section id="safety" className="band safety">
      <h2 className="rise">our promise: your wallet stays yours.</h2>
      <ul>
        {PROMISES.map(({ title, text }) => (
          <li key={title} className="rise">
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
      <p className="safety-limits">
        what nobody can promise: solana itself is public, so anyone can look up a
        wallet address and its trades. and no app can protect you if someone gets
        your seed phrase or takes over your computer.{' '}
        <a
          href="https://github.com/alzhencs225/koda/blob/main/SECURITY.md"
          target="_blank"
          rel="noopener noreferrer"
        >
          read how koda keeps you safe
        </a>
      </p>
    </section>
  )
}

export default SafetyPromise
