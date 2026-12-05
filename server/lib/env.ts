/** Server environment. Values are read lazily so tests and builds do not need them. Never log them. */

export class ConfigError extends Error {}

function required(name: string): string {
  const v = process.env[name]?.trim()
  if (!v) throw new ConfigError(`${name} is not set`)
  return v
}

export const env = {
  coingeckoKey: () => required('COINGECKO_API_KEY'),
  hmacSecret: () => {
    const v = required('HMAC_SECRET')
    if (v.length < 32) throw new ConfigError('HMAC_SECRET is too short')
    return v
  },
  sponsorSecret: (): Uint8Array => {
    const raw = required('SPONSOR_SECRET_KEY')
    let arr: unknown
    try {
      arr = JSON.parse(raw)
    } catch {
      throw new ConfigError('SPONSOR_SECRET_KEY is not JSON')
    }
    if (!Array.isArray(arr) || arr.length !== 64 || !arr.every((n) => Number.isInteger(n) && n >= 0 && n < 256))
      throw new ConfigError('SPONSOR_SECRET_KEY must be a JSON array of 64 bytes')
    return new Uint8Array(arr)
  },
  rpcDevnet: () => process.env.SOLANA_RPC_DEVNET?.trim() || 'https://api.devnet.solana.com',
  rpcMainnet: () => process.env.SOLANA_RPC_MAINNET?.trim() || 'https://api.mainnet-beta.solana.com',
  /** Optional: comma-separated reporter addresses or transaction signatures the feed hides (not secret). */
  feedDenylist: () => process.env.FEED_DENYLIST ?? '',
}
