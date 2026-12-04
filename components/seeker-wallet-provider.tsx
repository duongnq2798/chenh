/**
 * The wallet, through Seeker Connect (@solana-mobile/seeker-connect-react-native 0.2.0).
 * "Connected" means Seeker Connect holds a cached authorization; every call below opens its own short wallet
 * session. Chênh writes only to Solana devnet, so the authorization is always for `solana:devnet`.
 * The template's `sendTransactions` (wallet pays and sends) is gone: the Chênh sponsor pays every fee.
 */
import {
  DappIdentity,
  SeekerConnect,
  SeekerSignInPayload,
  SeekerSignInResult,
  SeekerWalletCapabilities,
  StoredAuthorization,
  WalletAvailability,
} from '@solana-mobile/seeker-connect-react-native'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'

export const WALLET_CHAIN = 'solana:devnet'

export interface SeekerWalletAccount {
  /** Base58 address. */
  address: string
  label: string
}

export interface SeekerWalletContextValue {
  account?: SeekerWalletAccount
  /** What the wallet reported at authorization; null before the first connect. */
  capabilities: SeekerWalletCapabilities | null
  chain: string
  identity: DappIdentity
  /** False until the cached authorization has been read. */
  ready: boolean
  connect: () => Promise<SeekerWalletAccount>
  disconnect: () => Promise<void>
  /** Sign-In-With-Solana; connects in the same wallet session when needed. */
  signIn: (payload: SeekerSignInPayload) => Promise<SeekerSignInResult>
  /** One signed message per payload, signed by `address` (default: the connected account). */
  signMessages: (payloads: Uint8Array[], address?: string) => Promise<Uint8Array[]>
  /** Wire transactions in, wire transactions with the wallet's signature out. The wallet does not send them. */
  signTransactions: (payloads: Uint8Array[]) => Promise<Uint8Array[]>
  walletAvailability: () => Promise<WalletAvailability>
}

const SeekerWalletContext = createContext<SeekerWalletContextValue | null>(null)

export function useSeekerWallet(): SeekerWalletContextValue {
  const value = useContext(SeekerWalletContext)
  if (!value) throw new Error('useSeekerWallet must be used inside SeekerWalletProvider')
  return value
}

export function SeekerWalletProvider({ children, identity }: PropsWithChildren<{ identity: DappIdentity }>) {
  const chain = WALLET_CHAIN
  const queryClient = useQueryClient()
  const queryKey = useMemo(() => ['seeker-authorization', chain], [chain])
  const { data: authorization, isFetched } = useQuery({
    queryKey,
    queryFn: async () => {
      await SeekerConnect.configure({ chain, identity })
      const restored = await SeekerConnect.restore()
      return restored?.chain === chain ? restored : null
    },
    retry: false,
    staleTime: Infinity,
  })

  const value = useMemo<SeekerWalletContextValue>(() => {
    const account = toAccount(authorization)

    async function seeker() {
      await SeekerConnect.configure({ chain, identity })
      return SeekerConnect
    }

    async function setAuthorization(next: StoredAuthorization | null) {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, next)
    }

    return {
      account,
      capabilities: authorization?.capabilities ?? null,
      chain,
      identity,
      ready: isFetched,
      async connect() {
        const next = await (await seeker()).connect()
        await setAuthorization(next)
        const connected = toAccount(next)
        if (!connected) throw new Error('The wallet returned no account')
        return connected
      },
      async disconnect() {
        await (await seeker()).disconnect()
        await setAuthorization(null)
      },
      async signIn(payload) {
        const client = await seeker()
        const result = await client.signIn(payload)
        await setAuthorization(await client.restore())
        return result
      },
      async signMessages(payloads, address) {
        const signer = address ?? account?.address
        if (!signer) throw new Error('Connect a wallet first')
        return (await seeker()).signMessages([signer], payloads)
      },
      async signTransactions(payloads) {
        // No account guard here: right after connect() this closure is one render old. The SDK itself
        // rejects a signing call before any connect.
        return (await seeker()).signTransactions(payloads)
      },
      async walletAvailability() {
        return (await seeker()).walletAvailability()
      },
    }
  }, [authorization, chain, identity, isFetched, queryClient, queryKey])

  return <SeekerWalletContext.Provider value={value}>{children}</SeekerWalletContext.Provider>
}

function toAccount(authorization: StoredAuthorization | null | undefined): SeekerWalletAccount | undefined {
  const account = authorization?.accounts[0]
  return account ? { address: account.address, label: account.label ?? account.address } : undefined
}
