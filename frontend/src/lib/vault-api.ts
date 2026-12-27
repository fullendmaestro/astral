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

export const AutomationIntentSchema = z.object({
  id: z.string(),
  contract_id: z.string(),
  name: z.string(),
  token: z.string(),
  recipient: z.string(),
  amount: z.string(),
  interval_seconds: z.number().int(),
  next_run_at: z.string(),
  enabled: z.boolean().optional(),
  created_by: z.string(),
  created_at: z.string().optional(),
})

export type AutomationIntent = z.infer<typeof AutomationIntentSchema>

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

export async function fetchDueAutomations(
  apiKey: string,
  signal?: AbortSignal
): Promise<AutomationIntent[]> {
  const response = await fetch(`${getApiUrl()}/api/automations/due`, {
    headers: { "x-automation-api-key": apiKey },
    signal,
  })
  const data = await readJson(
    response,
    z.object({ automations: z.array(AutomationIntentSchema) })
  )
  return data.automations
}

export async function createAutomationIntent(
  apiKey: string,
  input: {
    contractId: string
    automationId: number
    name: string
    token: string
    recipient: string
    amount: string
    intervalSeconds: number
    nextRunAt: string
    createdBy: string
  }
): Promise<AutomationIntent> {
  const response = await fetch(`${getApiUrl()}/api/automations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-automation-api-key": apiKey,
    },
    body: JSON.stringify(input),
  })
  const data = await readJson(
    response,
    z.object({ automation: AutomationIntentSchema })
  )
  return data.automation
}

export async function advanceAutomationIntent(
  apiKey: string,
  id: string,
  nextRunAt: string
): Promise<AutomationIntent> {
  const response = await fetch(
    `${getApiUrl()}/api/automations/${encodeURIComponent(id)}/advance`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-automation-api-key": apiKey,
      },
      body: JSON.stringify({ nextRunAt }),
    }
  )
  const data = await readJson(
    response,
    z.object({ automation: AutomationIntentSchema })
  )
  return data.automation
}
