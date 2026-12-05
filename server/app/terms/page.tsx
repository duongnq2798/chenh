import type { Metadata } from 'next'
import { Footer } from '../footer'

export const metadata: Metadata = { title: 'Terms · Chênh' }

export default function Terms() {
  return (
    <main>
      <h1>Terms</h1>
      <p className="lede">Chênh is an information tool. It does not sell gold or tokens, and it holds no money.</p>

      <h2>Not financial advice</h2>
      <p>
        The numbers Chênh shows (premium over world gold, sell-back loss, break-even) are arithmetic on prices, for
        information only. They are not advice to buy, sell or hold anything. Check prices with the shop before you pay.
      </p>

      <h2>Where the numbers come from</h2>
      <ul>
        <li>
          World gold: CoinGecko&apos;s gold (XAU) rate in VND.{' '}
          <a href="https://www.coingecko.com">Data provided by CoinGecko</a>. It is not the SJC price and not a
          bank&apos;s rate.
        </li>
        <li>
          Board prices: what people photographed and confirmed. Other people&apos;s reports may be wrong or out of date.
        </li>
        <li>Onchain gold token data: GeckoTerminal.</li>
      </ul>

      <h2>Signing reports</h2>
      <ul>
        <li>Sign only what you actually saw. Reports are public on Solana devnet and cannot be deleted.</li>
        <li>Chênh pays devnet fees. Devnet has no money value.</li>
        <li>
          We may limit how many reports one address can send per day, and how many reports Chênh pays the devnet fee for
          each day in total.
        </li>
      </ul>

      <h2>Reports people sign</h2>
      <ul>
        <li>
          The person who signs a board is responsible for it. A signed report is that person&apos;s own statement of
          what they saw, signed with their own wallet. Chênh builds the transaction and pays the devnet fee, but does
          not check that the prices are true.
        </li>
        <li>
          To report a board that is false, abusive or not a price board, open an issue at{' '}
          <a href="https://github.com/duongnq2798/chenh/issues">github.com/duongnq2798/chenh/issues</a> with its
          transaction signature (the explorer link on its row in Boards shows it).
        </li>
        <li>
          Chênh may hide a report from the list in the app and from <code>/api/feed</code>, for example a false or
          abusive one, or one sent as a test. Chênh cannot change or delete it: the transaction stays on Solana devnet,
          where anyone can still read it.
        </li>
      </ul>

      <h2>No affiliation</h2>
      <p>
        Chênh is an independent project. It is not affiliated with SJC, any gold shop, any bank, CoinGecko,
        GeckoTerminal or Solana Mobile.
      </p>

      <h2>No warranty</h2>
      <p>
        The service is provided as is, without warranty. It may be unavailable or wrong at times. To the extent the law
        allows, we are not liable for decisions made using it.
      </p>
      <Footer />
    </main>
  )
}
