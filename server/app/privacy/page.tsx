import type { Metadata } from 'next'
import { Footer } from '../footer'

export const metadata: Metadata = { title: 'Privacy · Chênh' }

export default function Privacy() {
  return (
    <main>
      <h1>Privacy</h1>
      <p className="lede">
        Short version: the photo never leaves your phone, and what you sign is public and permanent.
      </p>

      <h2>Photos</h2>
      <p>
        Board photos are read on your phone. They are never uploaded to us or anyone else. If you sign a report, only
        the SHA-256 fingerprint of the photo goes onchain. The fingerprint cannot be turned back into the photo.
      </p>

      <h2>What a signed report contains</h2>
      <ul>
        <li>The board prices you confirmed, the unit, the gold types and the time you saw the board.</li>
        <li>The photo&apos;s SHA-256 fingerprint, if you include it.</li>
        <li>A shop name, only if you type one. It is optional.</li>
        <li>
          An area, only if you turn it on: a 5-character geohash, which covers a few kilometres. Never your precise
          location.
        </li>
        <li>Your wallet address, and the Seeker Genesis Token mint if your wallet holds one.</li>
      </ul>

      <h2>Reports are public and cannot be deleted</h2>
      <p>
        Signed reports are written to Solana devnet, a public blockchain. Anyone can read them, and neither you nor we
        can delete or change them. Do not sign a report you do not want to be public.
      </p>

      <h2>What this server sees</h2>
      <ul>
        <li>Your wallet address and signatures when you sign in or sign a report.</li>
        <li>
          We look up, on Solana mainnet, whether your address holds a Seeker Genesis Token and has a .skr name. Lookups
          are cached in memory for up to 10 minutes.
        </li>
        <li>
          IP addresses are used in memory only, to rate-limit requests. We do not store them. Our host may keep standard
          access logs.
        </li>
      </ul>
      <p>There are no accounts, no database, no analytics, no trackers and no cookies.</p>

      <h2>On your phone</h2>
      <p>Your purchase log (&quot;My gold&quot;), settings and language stay on the device. They are never uploaded.</p>

      <h2>Third parties</h2>
      <p>
        World gold prices come from CoinGecko (<a href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>
        ); onchain token data from GeckoTerminal. Your phone talks only to this server for prices; we do not send your
        data to CoinGecko. Wallet sign-in goes through your own wallet app.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: open an issue at <a href="https://github.com/duongnq2798/chenh">github.com/duongnq2798/chenh</a>.
      </p>
      <Footer />
    </main>
  )
}
