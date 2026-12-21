import { Client, TreasuryError } from "@astral/treasury-contract"
import { Networks, StrKey, rpc as StellarRpc } from "@stellar/stellar-sdk"

export const STELLAR_DECIMALS = 7

export interface VaultAsset {
  code: "USDC" | "XLM"
  name: string
  contractId: string
  decimals: number
}

export interface VaultOption {
  id: string
  label: string
}

export interface AllocationOption {
  id: string
  label: string
}

export const VAULT_OPTIONS: readonly VaultOption[] = [
  { id: "core-operations", label: "Core Operations" },
  { id: "ecosystem-grants", label: "Ecosystem Grants" },
  { id: "protocol-reserve", label: "Protocol Reserve" },
] as const

export const ALLOCATION_OPTIONS: readonly AllocationOption[] = [
  { id: "operating-expenses", label: "Operating Expenses" },
  { id: "developer-grants", label: "Developer Grants" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "emergency-reserve", label: "Emergency Reserve" },
] as const

const DEFAULT_TESTNET_RPC_URL = "https://soroban-testnet.stellar.org"
const DEFAULT_TESTNET_USDC_SAC =
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
const DEFAULT_TESTNET_XLM_SAC =
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"

export function getTreasuryConfig() {
  const network = (
    import.meta.env.VITE_STELLAR_NETWORK || "testnet"
  ).toLowerCase()
  const rpcUrl =
    import.meta.env.VITE_STELLAR_RPC_URL || DEFAULT_TESTNET_RPC_URL
  const networkPassphrase =
    import.meta.env.VITE_STELLAR_NETWORK_PASSPHRASE || Networks.TESTNET
  const rawContractId = (
    import.meta.env.VITE_TREASURY_CONTRACT_ID || ""
  ).trim()
  const contractId = StrKey.isValidContract(rawContractId) ? rawContractId : ""
  const hasInvalidContractId = rawContractId.length > 0 && !contractId

  const assets: VaultAsset[] = [
    {
      code: "USDC",
      name: "USD Coin",
      contractId:
        import.meta.env.VITE_STELLAR_USDC_CONTRACT_ID ||
        DEFAULT_TESTNET_USDC_SAC,
      decimals: STELLAR_DECIMALS,
    },
    {
      code: "XLM",
      name: "Stellar Lumens",
      contractId:
        import.meta.env.VITE_STELLAR_XLM_CONTRACT_ID || DEFAULT_TESTNET_XLM_SAC,
      decimals: STELLAR_DECIMALS,
    },
  ]

  return {
    network,
    rpcUrl,
    networkPassphrase,
    contractId,
    rawContractId,
    hasInvalidContractId,
    isConfigured: contractId.length > 0,
    assets,
  }
}

export function getRpcServer() {
  const { rpcUrl } = getTreasuryConfig()
  return new StellarRpc.Server(rpcUrl)
}

export function formatAddress(address: string, head = 4, tail = 4): string {
  const trimmed = address.trim()
  if (trimmed.length <= head + tail + 3) return trimmed
  return `${trimmed.slice(0, head)}...${trimmed.slice(-tail)}`
}

export function isValidStellarAccount(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value.trim())
}

export function isValidContractId(value: string): boolean {
  return StrKey.isValidContract(value.trim())
}

export function parseTokenAmount(
  rawInput: string,
  decimals = STELLAR_DECIMALS
): bigint | null {
  const normalized = rawInput.trim().replaceAll(",", "")
  if (!normalized) return null
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null

  const [wholePart, fractionPart = ""] = normalized.split(".")
  if (fractionPart.length > decimals) return null

  const paddedFraction = fractionPart.padEnd(decimals, "0")
  const combined = `${wholePart}${paddedFraction}`
  const value = BigInt(combined)
  return value > 0n ? value : null
}

export function formatTokenAmount(
  amount: bigint,
  decimals = STELLAR_DECIMALS,
  minFractionDigits = 2
): string {
  const negative = amount < 0n
  const absolute = negative ? -amount : amount
  const divisor = 10n ** BigInt(decimals)
  const whole = absolute / divisor
  const fraction = (absolute % divisor).toString().padStart(decimals, "0")
  const trimmedFraction = fraction.replace(/0+$/, "")
  const displayFraction =
    trimmedFraction.length >= minFractionDigits
      ? trimmedFraction
      : trimmedFraction.padEnd(minFractionDigits, "0")

  const formattedWhole = whole.toLocaleString("en-US")
  const sign = negative ? "-" : ""
  return displayFraction.length > 0
    ? `${sign}${formattedWhole}.${displayFraction}`
    : `${sign}${formattedWhole}`
}

export function formatInputDisplayAmount(rawInput: string): string | null {
  const parsed = parseTokenAmount(rawInput)
  if (parsed === null) return null
  return formatTokenAmount(parsed, STELLAR_DECIMALS, 2)
}

export function getExplorerTxUrl(hash: string): string {
  const { network } = getTreasuryConfig()
  const segment = network === "mainnet" || network === "public" ? "public" : "testnet"
  return `https://stellar.expert/explorer/${segment}/tx/${hash}`
}

export interface WalletSigner {
  (xdr: string, opts?: { address?: string; networkPassphrase?: string }): Promise<{
    signedTxXdr: string
    signerAddress?: string
  }>
}

export function createTreasuryClient(params: {
  contractId: string
  publicKey?: string
  signTransaction?: WalletSigner
}) {
  const config = getTreasuryConfig()

  return new Client({
    contractId: params.contractId,
    rpcUrl: config.rpcUrl,
    networkPassphrase: config.networkPassphrase,
    publicKey: params.publicKey,
    signTransaction: params.signTransaction
      ? async (xdr, opts) => {
          const result = await params.signTransaction!(xdr, {
            address: opts?.address ?? params.publicKey,
            networkPassphrase: opts?.networkPassphrase ?? config.networkPassphrase,
          })
          return {
            signedTxXdr: result.signedTxXdr,
            signerAddress: result.signerAddress,
          }
        }
      : undefined,
  })
}

export async function fetchTokenBalance(
  tokenContractId: string,
  accountOrContractId: string
): Promise<bigint> {
  const rpc = getRpcServer()
  const { result } = await rpc.queryContract<bigint>(
    tokenContractId,
    "balance",
    { id: accountOrContractId }
  )
  return BigInt(result)
}

export async function fetchTreasuryBalance(
  treasuryContractId: string,
  tokenContractId: string
): Promise<bigint> {
  const client = createTreasuryClient({ contractId: treasuryContractId })
  const tx = await client.get_balance({ token: tokenContractId })
  return BigInt(tx.result)
}

export async function fetchTreasuryOwner(
  treasuryContractId: string
): Promise<string> {
  const client = createTreasuryClient({ contractId: treasuryContractId })
  const tx = await client.get_owner()
  return tx.result
}

export function getTreasuryErrorMessage(code: number): string {
  const entry = TreasuryError[code as keyof typeof TreasuryError]
  if (code === 1) {
    return "Amount must be greater than zero."
  }
  if (code === 2) {
    return "Insufficient treasury balance for this withdrawal."
  }
  return entry?.message ?? `Treasury contract error (#${code}).`
}

export function formatTreasuryError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    if ("code" in error && typeof error.code === "number") {
      return getTreasuryErrorMessage(error.code)
    }
    if (
      "message" in error &&
      typeof error.message === "string" &&
      error.message.trim().length > 0
    ) {
      const msg = error.message
      const errorCodeMatch = msg.match(/Error\(Contract,\s*#(\d+)\)/)
      if (errorCodeMatch) {
        return getTreasuryErrorMessage(Number(errorCodeMatch[1]))
      }
      if (/Error\(Auth,\s*InvalidAction\)/i.test(msg)) {
        return "Authorization failed. Make sure the connected wallet is allowed to sign this action."
      }
      if (/rejected|declined|cancelled|canceled|denied/i.test(msg)) {
        return "Transaction signing was cancelled in your wallet."
      }
      if (/Account not found|not funded/i.test(msg)) {
        return "Connected account is not funded on Stellar Testnet yet."
      }
      if (/trustline|op_no_trust/i.test(msg)) {
        return "Account is missing a trustline for this asset."
      }
      if (/balance is not sufficient|resulting balance is not within/i.test(msg)) {
        return "Insufficient token balance to complete this transaction."
      }
      return msg
    }
  }
  return "The transaction could not be completed. Please try again."
}
