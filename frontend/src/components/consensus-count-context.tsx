import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"

import { fetchTreasuryProposals } from "@/lib/treasury"
import { fetchVaultRegistry } from "@/lib/vault-api"

type ConsensusCountContextValue = {
  pendingCount: number | undefined
  setPendingCount: (count: number) => void
  refreshPendingCount: () => Promise<void>
}

const ConsensusCountContext = createContext<
  ConsensusCountContextValue | undefined
>(undefined)

export function ConsensusCountProvider({
  children,
}: {
  children: ReactNode
}) {
  const [pendingCount, setPendingCountState] = useState<number | undefined>(
    undefined
  )

  const setPendingCount = useCallback((count: number) => {
    setPendingCountState(Math.max(0, count))
  }, [])

  const refreshPendingCount = useCallback(async () => {
    try {
      const vaults = await fetchVaultRegistry()
      const proposalLists = await Promise.all(
        vaults.map((vault) => fetchTreasuryProposals(vault.contract_id))
      )
      const count = proposalLists
        .flat()
        .filter((proposal) => !proposal.executed).length
      setPendingCountState(count)
    } catch {
      // Keep the last known count when background refresh fails.
    }
  }, [])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void refreshPendingCount()
    }, 0)
    return () => window.clearTimeout(timeoutId)
  }, [refreshPendingCount])

  const value = useMemo(
    () => ({ pendingCount, setPendingCount, refreshPendingCount }),
    [pendingCount, setPendingCount, refreshPendingCount]
  )

  return (
    <ConsensusCountContext.Provider value={value}>
      {children}
    </ConsensusCountContext.Provider>
  )
}

export function useConsensusCount() {
  const context = useContext(ConsensusCountContext)
  if (!context) {
    throw new Error(
      "useConsensusCount must be used within ConsensusCountProvider"
    )
  }
  return context
}
