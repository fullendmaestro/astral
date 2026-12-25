import { Navigate, Route, Routes } from "react-router-dom"

import {
  ConsensusCountProvider,
  useConsensusCount,
} from "@/components/consensus-count-context"
import { Navbar } from "@/components/navbar"
import { AnalyticsPage } from "@/pages/analytics-page"
import { ConsensusPage } from "@/pages/consensus-page"
import { VaultDepositPage } from "@/pages/vault-deposit-page"
import { VaultCreatePage } from "@/pages/vault-create-page"
import { VaultDetailPage } from "@/pages/vault-detail-page"
import { VaultPage } from "@/pages/vault-page"
import { VaultWithdrawPage } from "@/pages/vault-withdraw-page"

function AppShell() {
  const { pendingCount } = useConsensusCount()

  return (
    <div id="top" className="flex min-h-screen flex-col bg-background">
      <Navbar consensusPendingCount={pendingCount} />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-6 pb-10 sm:px-6 lg:px-8">
        <Routes>
          <Route path="/" element={<Navigate to="/vault" replace />} />
          <Route path="/vault" element={<VaultPage />} />
          <Route path="/vaults/new" element={<VaultCreatePage />} />
          <Route
            path="/vaults/:contractId/deposit"
            element={<VaultDepositPage />}
          />
          <Route
            path="/vaults/:contractId/withdraw"
            element={<VaultWithdrawPage />}
          />
          <Route path="/vaults/:contractId" element={<VaultDetailPage />} />
          <Route
            path="/vault/deposit"
            element={<Navigate to="/vault" replace />}
          />
          <Route
            path="/vault/withdraw"
            element={<Navigate to="/vault" replace />}
          />
          <Route path="/consensus" element={<ConsensusPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="*" element={<Navigate to="/vault" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export function App() {
  return (
    <ConsensusCountProvider>
      <AppShell />
    </ConsensusCountProvider>
  )
}

export default App
