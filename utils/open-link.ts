/** Opens an outside link (explorer, CoinGecko, GeckoTerminal) in an in-app browser tab, else the system browser. */
import * as WebBrowser from 'expo-web-browser'
import { Linking } from 'react-native'

export async function openLink(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url)
  } catch {
    try {
      await Linking.openURL(url)
    } catch {
      // Nothing can open it; the link text still shows the destination.
    }
  }
}
