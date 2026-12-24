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
