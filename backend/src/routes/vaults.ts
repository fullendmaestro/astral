import { Address, rpc, scValToNative, StrKey } from "@stellar/stellar-sdk";
import { Router } from "express";
import { z } from "zod";
import { getStellarConfig } from "../config.ts";
import {
  getSupabaseAdminClient,
  getSupabaseClient,
} from "../lib/supabase.ts";

const MemberSchema = z.object({
  address: z.string().refine(StrKey.isValidEd25519PublicKey),
  name: z.string().trim().min(1).max(80),
  role: z.enum(["admin", "treasurer", "signer"]),
});

const CreateVaultSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    contractId: z.string().refine(StrKey.isValidContract),
    creator: z.string().refine(StrKey.isValidEd25519PublicKey),
    transactionHash: z.string().regex(/^[0-9a-fA-F]{64}$/),
    threshold: z.number().int().min(1).max(100),
    members: z.array(MemberSchema).min(1).max(100),
  })
  .strict();

const UpdateMembersSchema = z.object({
  members: z.array(MemberSchema).min(1).max(100),
}).strict();

export const vaultRouter = Router();

vaultRouter.get("/", async (_request, response) => {
  const { network } = getStellarConfig();
  const { data, error } = await getSupabaseClient()
    .from("vaults")
    .select("contract_id, name, network, creator, threshold, members, transaction_hash, created_at")
    .eq("network", network)
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  response.json({ vaults: data });
});

vaultRouter.post("/", async (request, response) => {
  const parsed = CreateVaultSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: "Invalid vault metadata.",
      details: parsed.error.flatten(),
    });
    return;
  }

  const input = parsed.data;
  const addresses = input.members.map((member) => member.address);
  if (new Set(addresses).size !== addresses.length) {
    response.status(400).json({ error: "Vault members must be unique." });
    return;
  }
  if (!addresses.includes(input.creator)) {
    response.status(400).json({ error: "The creator must be a vault member." });
    return;
  }

  const network = getStellarConfig();
  const stellarRpcUrl = network.rpcUrl;
  if (!stellarRpcUrl) {
    response.status(503).json({
      error: "STELLAR_RPC_URL must be configured for this network.",
    });
    return;
  }

  const server = new rpc.Server(stellarRpcUrl);
  const transaction = await server.getTransaction(input.transactionHash);
  if (transaction.status !== "SUCCESS") {
    response.status(422).json({
      error: "The vault creation transaction is not confirmed successfully.",
    });
    return;
  }

  const createdEvent = transaction.events.contractEventsXdr
    .flat()
    .find((event) => {
      if (
        !event.contractId ||
        StrKey.encodeContract(event.contractId.toXdr("raw")) !== network.factoryId
      ) {
        return false;
      }

      const topics = event.body.v0.topics;
      return (
        topics.length >= 3 &&
        scValToNative(topics[0]) === "vault_created" &&
        Address.fromScVal(topics[1]).toString() === input.creator &&
        Address.fromScVal(topics[2]).toString() === input.contractId
      );
    });

  if (!createdEvent || !transaction.returnValue) {
    response.status(422).json({
      error: "The transaction does not prove this vault was created by the configured factory.",
    });
    return;
  }

  const returnedContractId = Address.fromScVal(
    transaction.returnValue,
  ).toString();
  if (returnedContractId !== input.contractId) {
    response.status(422).json({
      error: "The supplied vault address does not match the creation transaction.",
    });
    return;
  }

  const [onChainMembers, onChainThreshold] = await Promise.all([
    server.queryContract<string[]>(input.contractId, "get_members"),
    server.queryContract<number>(input.contractId, "get_threshold"),
  ]);
  const suppliedMembers = new Set(addresses);
  const actualMembers = new Set(onChainMembers.result.map(String));
  if (
    actualMembers.size !== suppliedMembers.size ||
    [...actualMembers].some((member) => !suppliedMembers.has(member)) ||
    onChainThreshold.result < 1 ||
    onChainThreshold.result > actualMembers.size
  ) {
    response.status(422).json({
      error: "Vault metadata does not match the deployed member set and threshold.",
    });
    return;
  }

  const { data, error } = await getSupabaseAdminClient()
    .from("vaults")
    .insert({
      contract_id: input.contractId,
      name: input.name,
      network: network.network,
      creator: input.creator,
      threshold: onChainThreshold.result,
      members: input.members,
      transaction_hash: input.transactionHash.toLowerCase(),
    })
    .select("contract_id, name, network, creator, threshold, members, transaction_hash, created_at")
    .single();

  if (error?.code === "23505") {
    response.status(409).json({
      error: "This vault or creation transaction is already registered.",
    });
    return;
  }
  if (error) {
    throw error;
  }

  response.status(201).json({ vault: data });
});

vaultRouter.patch("/:contractId/members", async (request, response) => {
  const contractId = String(request.params.contractId);
  if (!StrKey.isValidContract(contractId)) {
    response.status(400).json({ error: "Invalid vault contract ID." });
    return;
  }
  const parsed = UpdateMembersSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid vault member metadata." });
    return;
  }
  const members = parsed.data.members;
  const addresses = members.map((member) => member.address);
  if (new Set(addresses).size !== addresses.length) {
    response.status(400).json({ error: "Vault members must be unique." });
    return;
  }

  const config = getStellarConfig();
  const { data: existing, error: lookupError } = await getSupabaseClient()
    .from("vaults")
    .select("contract_id")
    .eq("contract_id", contractId)
    .eq("network", config.network)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (!existing) {
    response.status(404).json({ error: "Vault not found in the registry." });
    return;
  }
  if (!config.rpcUrl) {
    response.status(503).json({ error: "STELLAR_RPC_URL must be configured for this network." });
    return;
  }

  const server = new rpc.Server(config.rpcUrl);
  const onChainMembers = await server.queryContract<string[]>(contractId, "get_members");
  const actual = new Set(onChainMembers.result.map(String));
  const supplied = new Set(addresses);
  if (actual.size !== supplied.size || [...actual].some((address) => !supplied.has(address))) {
    response.status(422).json({ error: "Member metadata must match the on-chain vault member set." });
    return;
  }

  const { data, error } = await getSupabaseAdminClient()
    .from("vaults")
    .update({ members })
    .eq("contract_id", contractId)
    .eq("network", config.network)
    .select("contract_id, name, network, creator, threshold, members, transaction_hash, created_at")
    .single();
  if (error) throw error;
  response.json({ vault: data });
});

vaultRouter.get("/:contractId/policy", async (request, response) => {
  const contractId = String(request.params.contractId);
  if (!StrKey.isValidContract(contractId)) {
    response.status(400).json({ error: "Invalid vault contract ID." });
    return;
  }
  const config = getStellarConfig();
  const { data, error } = await getSupabaseClient()
    .from("vaults").select("contract_id").eq("contract_id", contractId)
    .eq("network", config.network).maybeSingle();
  if (error) throw error;
  if (!data) {
    response.status(404).json({ error: "Vault not found in the registry." });
    return;
  }
  if (!config.rpcUrl) {
    response.status(503).json({ error: "STELLAR_RPC_URL must be configured for this network." });
    return;
  }
  const policy = await new rpc.Server(config.rpcUrl)
    .queryContract<bigint>(contractId, "get_max_withdrawal_amount");
  response.json({ policy: { maxWithdrawalAmount: policy.result.toString() } });
});
