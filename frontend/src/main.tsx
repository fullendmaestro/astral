import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import App from "./App.tsx"
import { StellarWalletProvider } from "@/components/stellar-wallet-provider.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <StellarWalletProvider>
        <App />
      </StellarWalletProvider>
    </ThemeProvider>
  </StrictMode>
)
