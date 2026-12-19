import * as StellarSdk from "@stellar/stellar-sdk"

import { config, rpc, treasuryContractId } from "@/lib/stellar"

interface TreasuryContract {
  get_owner: (
    options?: StellarSdk.contract.MethodOptions
  ) => Promise<StellarSdk.contract.AssembledTransaction<string>>
  get_balance: (
    args: { token: string },
    options?: StellarSdk.contract.MethodOptions
  ) => Promise<StellarSdk.contract.AssembledTransaction<bigint>>
  deposit: (
    args: { token: string; from: string; amount: bigint },
    options?: StellarSdk.contract.MethodOptions
  ) => Promise<StellarSdk.contract.AssembledTransaction<void>>
  withdraw: (
    args: { token: string; to: string; amount: bigint },
    options?: StellarSdk.contract.MethodOptions
  ) => Promise<StellarSdk.contract.AssembledTransaction<void>>
}

export interface TreasuryEvent {
  kind: "deposit" | "withdraw"
  token: string
  address: string
  amount: bigint
  transactionHash: string
  ledger: number
  time: string
}

export function getTreasuryClient(
  publicKey: string,
  signTransaction: StellarSdk.contract.ClientOptions["signTransaction"]
) {
  return StellarSdk.contract.Client.from<TreasuryContract>({
    contractId: treasuryContractId,
    rpcUrl: config.rpcUrl,
    networkPassphrase: config.networkPassphrase,
    publicKey,
    signTransaction,
  })
}

export async function getTreasurySnapshot(token: string) {
  const [{ result: owner }, { result: balance }] = await Promise.all([
    rpc.queryContract<string>(treasuryContractId, "get_owner"),
    rpc.queryContract<bigint>(treasuryContractId, "get_balance", { token }),
  ])
  return { owner, balance }
}

export async function getTreasuryEvents(): Promise<TreasuryEvent[]> {
  const { latestLedger, oldestLedger } = await rpc.getHealth()
  const { events } = await rpc.getEvents({
    startLedger: Math.max(oldestLedger, latestLedger - 120_960),
    filters: [
      {
        type: "contract",
        contractIds: [treasuryContractId],
      },
    ],
    limit: 1000,
  })

  return events.flatMap((event) => {
    if (event.type !== "contract" || event.topic.length < 3) return []

    const [kindValue, tokenValue, addressValue] = event.topic.map((topic) =>
      StellarSdk.scValToNative(topic)
    )
    const kind = String(kindValue)
    if (kind !== "deposit" && kind !== "withdraw") return []
    if (typeof tokenValue !== "string" || typeof addressValue !== "string") {
      return []
    }

    return [
      {
        kind,
        token: tokenValue,
        address: addressValue,
        amount: BigInt(StellarSdk.scValToNative(event.value)),
        transactionHash: event.txHash,
        ledger: event.ledger,
        time: event.ledgerClosedAt,
      },
    ]
  })
}
