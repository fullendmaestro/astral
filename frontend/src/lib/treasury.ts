import {
  Client,
  TreasuryError,
  type WithdrawalProposal,
  type WithdrawalAutomation,
  type AutomationProposal,
} from "@astral/treasury-contract"
import { Networks, StrKey, rpc as StellarRpc } from "@stellar/stellar-sdk"
import usdcAvatar from "@/assets/tokens/usdc.svg"
import xlmAvatar from "@/assets/tokens/stellar.svg"
import eurcAvatar from "@/assets/tokens/eurc.svg"

export const STELLAR_DECIMALS = 7
export const MAX_WITHDRAWAL_AMOUNT = (1n << 127n) - 1n

export interface VaultAsset {
  code: "USDC" | "XLM" | "EURC"
  name: string
  contractId: string
  decimals: number
  usdPrice: number
  avatar: string
}

export interface VaultOption {
  id: string
  label: string
}

export interface AllocationOption {
  id: string
  label: string
}

const DEFAULT_TESTNET_RPC_URL = "https://soroban-testnet.stellar.org"
const DEFAULT_TESTNET_USDC_SAC =
  "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"
const DEFAULT_TESTNET_XLM_SAC =
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"
const DEFAULT_TESTNET_EURC_SAC =
  "CCUUDM434BMZMYWYDITHFXHDMIVTGGD6T2I5UKNX5BSLXLW7HVR4MCGZ"

export function getTreasuryConfig() {
  const rawNetwork = (import.meta.env.VITE_STELLAR_NETWORK || "testnet")
    .trim()
    .toLowerCase()
  if (rawNetwork !== "testnet" && rawNetwork !== "mainnet") {
    throw new Error("VITE_STELLAR_NETWORK must be testnet or mainnet.")
  }

  const rpcUrl = import.meta.env.VITE_STELLAR_RPC_URL?.trim()
  if (rawNetwork === "mainnet" && !rpcUrl) {
    throw new Error("VITE_STELLAR_RPC_URL is required on Mainnet.")
  }
  const networkPassphrase =
    import.meta.env.VITE_STELLAR_NETWORK_PASSPHRASE?.trim() ||
    (rawNetwork === "mainnet" ? Networks.PUBLIC : Networks.TESTNET)
  const rawFactoryId = (import.meta.env.VITE_TREASURY_FACTORY_ID || "").trim()
  const factoryId = StrKey.isValidContract(rawFactoryId) ? rawFactoryId : ""
  const hasInvalidFactoryId = rawFactoryId.length > 0 && !factoryId

  const assets: VaultAsset[] = [
    {
      code: "USDC",
      name: "USD Coin",
      contractId:
        import.meta.env.VITE_STELLAR_USDC_CONTRACT_ID ||
        DEFAULT_TESTNET_USDC_SAC,
      decimals: STELLAR_DECIMALS,
      usdPrice: 1,
      avatar: usdcAvatar,
    },
    {
      code: "XLM",
      name: "Stellar Lumens",
      contractId:
        import.meta.env.VITE_STELLAR_XLM_CONTRACT_ID || DEFAULT_TESTNET_XLM_SAC,
      decimals: STELLAR_DECIMALS,
      usdPrice: 0.25,
      avatar: xlmAvatar,
    },
    {
      code: "EURC",
      name: "Euro Coin",
      contractId:
        import.meta.env.VITE_STELLAR_EURC_CONTRACT_ID ||
        DEFAULT_TESTNET_EURC_SAC,
      decimals: STELLAR_DECIMALS,
      usdPrice: 1.08,
      avatar: eurcAvatar,
    },
  ]

  return {
    network: rawNetwork,
    rpcUrl: rpcUrl || DEFAULT_TESTNET_RPC_URL,
    networkPassphrase,
    factoryId,
    rawFactoryId,
    hasInvalidFactoryId,
    isFactoryConfigured: factoryId.length > 0,
    assets,
  }
}

export function getApiUrl(): string {
  return (import.meta.env.VITE_API_URL || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "")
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
  const segment =
    network === "mainnet" || network === "public" ? "public" : "testnet"
  return `https://stellar.expert/explorer/${segment}/tx/${hash}`
}

export interface WalletSigner {
  (
    xdr: string,
    opts?: { address?: string; networkPassphrase?: string }
  ): Promise<{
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
            networkPassphrase:
              opts?.networkPassphrase ?? config.networkPassphrase,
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

export function isUnlimitedWithdrawalCap(amount: bigint): boolean {
  return amount >= MAX_WITHDRAWAL_AMOUNT
}

export function formatWithdrawalCap(
  amount: bigint,
  decimals = STELLAR_DECIMALS
): string {
  if (isUnlimitedWithdrawalCap(amount)) return "Unrestricted"
  return formatTokenAmount(amount, decimals)
}

export function formatRawTokenInput(
  rawAmount: string,
  decimals = STELLAR_DECIMALS
): string {
  if (!/^\d+$/.test(rawAmount)) return ""
  const value = BigInt(rawAmount)
  const divisor = 10n ** BigInt(decimals)
  const whole = value / divisor
  const fraction = (value % divisor).toString().padStart(decimals, "0")
  const trimmed = fraction.replace(/0+$/, "")
  return trimmed.length > 0 ? `${whole}.${trimmed}` : whole.toString()
}

export function formatIntervalSeconds(seconds: number): string {
  if (seconds % 2_592_000 === 0) {
    const months = seconds / 2_592_000
    return months === 1 ? "Every 30 days" : `Every ${months * 30} days`
  }
  if (seconds % 604_800 === 0) {
    const weeks = seconds / 604_800
    return weeks === 1 ? "Every week" : `Every ${weeks} weeks`
  }
  if (seconds % 86_400 === 0) {
    const days = seconds / 86_400
    return days === 1 ? "Every day" : `Every ${days} days`
  }
  if (seconds % 3_600 === 0) {
    const hours = seconds / 3_600
    return hours === 1 ? "Every hour" : `Every ${hours} hours`
  }
  return `Every ${seconds.toLocaleString("en-US")}s`
}

export async function fetchMaxWithdrawalAmount(
  treasuryContractId: string
): Promise<bigint> {
  const client = createTreasuryClient({ contractId: treasuryContractId })
  const tx = await client.get_max_withdrawal_amount()
  return BigInt(tx.result)
}

export async function fetchTreasuryProposals(
  treasuryContractId: string
): Promise<WithdrawalProposal[]> {
  const client = createTreasuryClient({ contractId: treasuryContractId })
  const count = (await client.get_proposal_count()).result
  const proposals: WithdrawalProposal[] = []

  for (let proposalId = 0; proposalId < count; proposalId += 1) {
    const proposal = (
      await client.get_proposal({ proposal_id: proposalId })
    ).result.unwrap()
    proposals.push(proposal)
  }

  return proposals
}

export async function fetchTreasuryAutomations(
  treasuryContractId: string
): Promise<WithdrawalAutomation[]> {
  const client = createTreasuryClient({ contractId: treasuryContractId })
  const count = (await client.get_automation_count()).result
  const automations: WithdrawalAutomation[] = []

  for (let automationId = 0; automationId < count; automationId += 1) {
    try {
      const result = (await client.get_automation({ automation_id: automationId })).result
      automations.push(result.unwrap())
    } catch {
      continue
    }
  }

  return automations
}

export async function fetchTreasuryAutomationProposals(
  treasuryContractId: string
): Promise<AutomationProposal[]> {
  const config = getTreasuryConfig()
  let methods
  try {
    methods = await getRpcServer().getContractMethods(
      treasuryContractId,
      config.networkPassphrase
    )
  } catch {
    return []
  }
  if (!methods.some((method) => method.name === "get_automation_proposal_count")) {
    return []
  }
  const client = createTreasuryClient({ contractId: treasuryContractId })
  const count = (await client.get_automation_proposal_count()).result
  const proposals: AutomationProposal[] = []
  for (let proposalId = 0; proposalId < count; proposalId += 1) {
    const result = (await client.get_automation_proposal({ proposal_id: proposalId })).result
    if (result.isOk()) proposals.push(result.unwrap())
  }
  return proposals
}

export function getTreasuryErrorMessage(code: number): string {
  const entry = TreasuryError[code as keyof typeof TreasuryError]
  const messages: Record<number, string> = {
    1: "Amount must be greater than zero.",
    2: "Insufficient treasury balance for this withdrawal.",
    3: "A vault must have at least one member.",
    4: "The approval threshold is outside the member count.",
    5: "Vault member addresses must be unique.",
    6: "Only vault members can propose or approve withdrawals.",
    7: "The withdrawal proposal could not be found.",
    8: "You have already approved this withdrawal.",
    9: "This withdrawal has already executed.",
    10: "The approval threshold has not been met yet.",
    11: "Amount exceeds the vault's maximum withdrawal policy.",
    12: "The recurring authorization could not be found.",
    13: "This recurring transfer is not due yet.",
    14: "This recurring authorization is disabled or its budget is exhausted.",
  }
  return (
    messages[code] ?? entry?.message ?? `Treasury contract error (#${code}).`
  )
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
      if (
        /balance is not sufficient|resulting balance is not within/i.test(msg)
      ) {
        return "Insufficient token balance to complete this transaction."
      }
      return msg
    }
  }
  return "The transaction could not be completed. Please try again."
}
