import { Address, rpc, StrKey } from "@stellar/stellar-sdk";
import type { Request } from "express";
import { Router } from "express";
import { z } from "zod";
import { getStellarConfig } from "../config.ts";
import { getSupabaseAdminClient, getSupabaseClient } from "../lib/supabase.ts";

const CreateAutomationSchema = z.object({
  contractId: z.string().refine(StrKey.isValidContract),
  automationId: z.number().int().nonnegative(),
  name: z.string().trim().min(1).max(80),
  token: z.string().refine(StrKey.isValidContract),
  recipient: z.string().refine(StrKey.isValidEd25519PublicKey),
  amount: z.string().regex(/^[1-9][0-9]{0,37}$/),
  intervalSeconds: z.number().int().min(60).max(31_536_000),
  nextRunAt: z.string().datetime(),
  createdBy: z.string().refine(StrKey.isValidEd25519PublicKey),
}).strict();
const AdvanceAutomationSchema = z.object({ nextRunAt: z.string().datetime() }).strict();

export const automationRouter = Router();

function authorized(request: Request) {
  const expected = process.env.AUTOMATION_API_KEY?.trim();
  return Boolean(expected) && request.header("x-automation-api-key") === expected;
}

automationRouter.get("/due", async (request, response) => {
  if (!authorized(request)) {
    response.status(401).json({ error: "A valid automation API key is required." });
    return;
  }
  const config = getStellarConfig();
  const { data, error } = await getSupabaseClient()
    .from("withdrawal_automations")
    .select("id, contract_id, name, token, recipient, amount:amount::text, interval_seconds, next_run_at, created_by")
    .eq("network", config.network)
    .eq("enabled", true)
    .lte("next_run_at", new Date().toISOString())
    .order("next_run_at", { ascending: true });
  if (error) throw error;
  response.json({ automations: data });
});

automationRouter.post("/", async (request, response) => {
  if (!authorized(request)) {
    response.status(401).json({ error: "A valid automation API key is required." });
    return;
  }
  const parsed = CreateAutomationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid recurring withdrawal intent.", details: parsed.error.flatten() });
    return;
  }
  const input = parsed.data;
  const config = getStellarConfig();
  if (!config.rpcUrl) {
    response.status(503).json({ error: "STELLAR_RPC_URL must be configured." });
    return;
  }
  const { data: vault, error: lookupError } = await getSupabaseClient()
    .from("vaults").select("contract_id").eq("contract_id", input.contractId)
    .eq("network", config.network).maybeSingle();
  if (lookupError) throw lookupError;
  if (!vault) {
    response.status(404).json({ error: "Vault not found in the registry." });
    return;
  }
  const server = new rpc.Server(config.rpcUrl);
  const membership = await server.queryContract<boolean>(input.contractId, "is_member", {
    member: Address.fromString(input.createdBy),
  });
  if (!membership.result) {
    response.status(422).json({ error: "The automation owner must be an on-chain vault member." });
    return;
  }
  const { data, error } = await getSupabaseAdminClient()
    .from("withdrawal_automations")
    .insert({
      network: config.network,
      contract_id: input.contractId,
      automation_id: input.automationId,
      name: input.name,
      token: input.token,
      recipient: input.recipient,
      amount: input.amount,
      interval_seconds: input.intervalSeconds,
      next_run_at: input.nextRunAt,
      created_by: input.createdBy,
    })
    .select("id, contract_id, name, token, recipient, amount:amount::text, interval_seconds, next_run_at, enabled, created_by, created_at")
    .single();
  if (error) throw error;
  response.status(201).json({ automation: data });
});

automationRouter.post("/:id/advance", async (request, response) => {
  if (!authorized(request)) {
    response.status(401).json({ error: "A valid automation API key is required." });
    return;
  }
  const id = z.string().uuid().safeParse(request.params.id);
  const parsed = AdvanceAutomationSchema.safeParse(request.body);
  if (!id.success || !parsed.success || Date.parse(parsed.data.nextRunAt) <= Date.now()) {
    response.status(400).json({ error: "Provide a valid automation ID and a future nextRunAt timestamp." });
    return;
  }
  const config = getStellarConfig();
  const { data, error } = await getSupabaseAdminClient()
    .from("withdrawal_automations")
    .update({ next_run_at: parsed.data.nextRunAt })
    .eq("id", id.data)
    .eq("network", config.network)
    .eq("enabled", true)
    .select("id, contract_id, name, token, recipient, amount:amount::text, interval_seconds, next_run_at, enabled, created_by")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    response.status(404).json({ error: "Enabled automation not found." });
    return;
  }
  response.json({ automation: data });
});
