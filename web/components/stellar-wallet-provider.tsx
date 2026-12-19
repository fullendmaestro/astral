"use client"

import { Networks, SwkAppLightTheme } from "@stellar-wallets-kit/kit"
import { KitProvider } from "@stellar-wallets-kit/react"
import type { KitConfig } from "@stellar-wallets-kit/core"
import { defaultModules } from "@stellar-wallets-kit/kit/modules/utils"
import type { ReactNode } from "react"

const walletConfig: KitConfig = {
  modules: defaultModules(),
  network: Networks.TESTNET,
  storageNamespace: "astral:wallet:",
}

export function StellarWalletProvider({ children }: { children: ReactNode }) {
  return (
    <KitProvider config={walletConfig} theme={SwkAppLightTheme}>
      {children}
    </KitProvider>
  )
}