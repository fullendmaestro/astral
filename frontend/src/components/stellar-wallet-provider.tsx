import { Networks, SwkAppLightTheme } from "@stellar-wallets-kit/kit"
import type { KitConfig } from "@stellar-wallets-kit/core"
import { KitProvider } from "@stellar-wallets-kit/react"
import { defaultModules } from "@stellar-wallets-kit/kit/modules/utils"
import { useEffect, type ReactNode } from "react"

const walletConfig: KitConfig = {
  modules: defaultModules(),
  network: Networks.TESTNET,
  storageNamespace: "astral:wallet:",
}

export function StellarWalletProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    console.log("[wallet-kit] provider config", {
      modules: walletConfig.modules?.map(({ productId }) => productId),
      network: walletConfig.network,
    })
  }, [])

  return (
    <KitProvider config={walletConfig} theme={SwkAppLightTheme}>
      {children}
    </KitProvider>
  )
}
