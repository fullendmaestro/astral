import { z } from "zod"

import { getApiUrl } from "@/lib/treasury"

const VaultMemberSchema = z.object({
  address: z.string(),
  name: z.string(),
  role: z.enum(["admin", "treasurer", "signer"]),
})

export const VaultRecordSchema = z.object({
  contract_id: z.string(),
  name: z.string(),
  network: z.enum(["testnet", "mainnet"]),
  creator: z.string(),
  threshold: z.number().int().positive(),
  members: z.array(VaultMemberSchema),
  transaction_hash: z.string(),
  created_at: z.string(),
})

export type VaultRecord = z.infer<typeof VaultRecordSchema>
export type VaultMember = z.infer<typeof VaultMemberSchema>

export const VaultPolicySchema = z.object({
  policy: z.object({
    maxWithdrawalAmount: z.string().regex(/^\d+$/),
  }),
})

async function readJson<T>(
  response: Response,
  schema: z.ZodType<T>
): Promise<T> {
  const payload: unknown = await response.json()
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : `Request failed (${response.status}).`
    throw new Error(message)
  }
  return schema.parse(payload)
}

export async function fetchVaultRegistry(
  signal?: AbortSignal
): Promise<VaultRecord[]> {
  const response = await fetch(`${getApiUrl()}/api/vaults`, { signal })
  const data = await readJson(
    response,
    z.object({ vaults: z.array(VaultRecordSchema) })
  )
  return data.vaults
}

export async function registerVault(input: {
  name: string
  contractId: string
  creator: string
  transactionHash: string
  threshold: number
  members: VaultMember[]
}): Promise<VaultRecord> {
  const response = await fetch(`${getApiUrl()}/api/vaults`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
  const data = await readJson(response, z.object({ vault: VaultRecordSchema }))
  return data.vault
}

export async function updateVaultMembers(
  contractId: string,
  members: VaultMember[]
): Promise<VaultRecord> {
  const response = await fetch(
    `${getApiUrl()}/api/vaults/${encodeURIComponent(contractId)}/members`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ members }),
    }
  )
  const data = await readJson(response, z.object({ vault: VaultRecordSchema }))
  return data.vault
}

export async function fetchVaultPolicy(
  contractId: string,
  signal?: AbortSignal
): Promise<bigint> {
  const response = await fetch(
    `${getApiUrl()}/api/vaults/${encodeURIComponent(contractId)}/policy`,
    { signal }
  )
  const data = await readJson(response, VaultPolicySchema)
  return BigInt(data.policy.maxWithdrawalAmount)
}
