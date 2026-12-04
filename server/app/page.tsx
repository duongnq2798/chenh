import { Footer } from './footer'

export default function Home() {
  return (
    <main>
      <h1>
        Chênh <span className="mark">· Gold Gap</span>
      </h1>
      <p className="lede">
        Point your phone at a Vietnamese gold shop&apos;s price board. Chênh shows how far that board sits above the
        world gold price, and how much you would lose if you sold back today.
      </p>
      <h2>How it works</h2>
      <ul>
        <li>The app reads the board with on-device text recognition. The photo stays on your phone.</li>
        <li>
          The world reference is CoinGecko&apos;s gold (XAU) rate in VND, converted per lượng (37.5 g) or per chỉ (3.75
          g).
        </li>
        <li>
          If you choose, you sign the board from your wallet and it is recorded on Solana devnet, so the next buyer
          nearby sees real, signed prices. Seeker owners count as one verified device each.
        </li>
        <li>Chênh pays the devnet fees. You do not need any SOL.</li>
      </ul>
      <h2>This server</h2>
      <p>
        This site is the Chênh app&apos;s API. It keeps the CoinGecko key and the devnet fee-payer key off the phone,
        and it reads the signed reports back from the chain. It has no database and no accounts.
      </p>
      <p>
        Source code: <a href="https://github.com/duongnq2798/chenh">github.com/duongnq2798/chenh</a>
      </p>
      <Footer />
    </main>
  )
}
