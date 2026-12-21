import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router-dom"

import "./index.css"
import App from "./App.tsx"
import { StellarWalletProvider } from "@/components/stellar-wallet-provider.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <StellarWalletProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </StellarWalletProvider>
    </ThemeProvider>
  </StrictMode>
)
