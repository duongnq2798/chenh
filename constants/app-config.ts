import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaDevnet, SolanaCluster } from '@wallet-ui/react-native-kit'

export class AppConfig {
  static identity: DappIdentity = { name: 'Chênh', uri: 'https://chenh-api.vercel.app', icon: 'icon.png' }
  // Every write goes to devnet (sponsored); mainnet is read only by the server (Seeker Genesis Token, .skr).
  static networks: SolanaCluster[] = [createSolanaDevnet({ url: 'https://api.devnet.solana.com' })]
}
