import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rpc } from "@stellar/stellar-sdk";
import type { Result } from "@stellar/stellar-sdk/contract";
import { getStellarConfig } from "../config.ts";
import { getSupabaseAdminClient, getSupabaseClient } from "./supabase.ts";

const POLL_INTERVAL_MS = 15_000;
const execFileAsync = promisify(execFile);
let running = false;
const automationSupport = new Map<string, boolean>();

type AutomationState = { enabled: boolean; next_run_at: bigint | number };

async function readAutomationState(server: rpc.Server, contractId: string, automationId: number) {
  try {
    const [{ result: enabled }, { result: nextRunAt }] = await Promise.all([
      server.queryContract<boolean>(contractId, "is_automation_enabled", { automation_id: automationId }),
      server.queryContract<bigint | number>(contractId, "get_automation_next_run_at", { automation_id: automationId }),
    ]);
    return { enabled, nextRunAt: Number(nextRunAt) };
  } catch {
    // Existing vault contracts predate these small schedule getters.
    const { result } = await server.queryContract<Result<AutomationState>>(
      contractId,
      "get_automation",
      { automation_id: automationId },
    );
    const automation = result.unwrap();
    return { enabled: automation.enabled, nextRunAt: Number(automation.next_run_at) };
  }
}

async function submitAutomation(contractId: string, automationId: number) {
  const config = getStellarConfig();
  const identity = process.env.AUTOMATION_KEEPER_IDENTITY?.trim();
  if (!identity) throw new Error("AUTOMATION_KEEPER_IDENTITY is not configured");
  if (!config.rpcUrl) throw new Error("STELLAR_RPC_URL is not configured");

  await execFileAsync("stellar", [
    "contract", "invoke", "--id", contractId,
    "--source-account", identity,
    "--network", config.network,
    "--", "execute_automation", "--automation-id", String(automationId),
  ], { maxBuffer: 1024 * 1024 });
  const server = new rpc.Server(config.rpcUrl);
  return readAutomationState(server, contractId, automationId);
}

async function runDueAutomations() {
  if (running) return;
  running = true;
  try {
    const config = getStellarConfig();
    if (!config.rpcUrl) throw new Error("STELLAR_RPC_URL is not configured");
    const { data: vaults, error } = await getSupabaseClient()
      .from("vaults")
      .select("contract_id")
      .eq("network", config.network)
      .order("created_at", { ascending: true });
    if (error) throw error;

    const server = new rpc.Server(config.rpcUrl);
    const latestLedger = await server.getLatestLedger();
    const ledgerTimestamp = Number(latestLedger.closeTime);
    if (!Number.isFinite(ledgerTimestamp)) {
      throw new Error("Stellar RPC returned an invalid ledger close time");
    }
    for (const vault of vaults ?? []) {
      try {
        let supportsAutomation = automationSupport.get(vault.contract_id);
        if (supportsAutomation === undefined) {
          const methods = await server.getContractMethods(vault.contract_id, config.networkPassphrase);
          supportsAutomation = methods.some((method) => method.name === "get_automation_count");
          automationSupport.set(vault.contract_id, supportsAutomation);
          if (!supportsAutomation) {
            console.info(`[automation-keeper] skipping vault without automation support ${vault.contract_id}`);
          }
        }
        if (!supportsAutomation) continue;

        const { result: count } = await server.queryContract<number>(vault.contract_id, "get_automation_count");
        for (let automationId = 0; automationId < count; automationId += 1) {
          try {
            const automation = await readAutomationState(server, vault.contract_id, automationId);
            if (!automation.enabled || automation.nextRunAt >= ledgerTimestamp) continue;

            const state = await submitAutomation(vault.contract_id, automationId);
            const nextRunAtIso = new Date(state.nextRunAt * 1000).toISOString();
            const { error: updateError } = await getSupabaseAdminClient()
              .from("withdrawal_automations")
              .update({ next_run_at: nextRunAtIso, enabled: state.enabled })
              .eq("network", config.network)
              .eq("contract_id", vault.contract_id)
              .eq("automation_id", automationId);
            if (updateError) throw updateError;
            console.info(`[automation-keeper] executed ${vault.contract_id}:${automationId}`);
          } catch (error) {
            if (String(error).includes("Error(Contract, #13)")) continue;
            console.error(`[automation-keeper] failed ${vault.contract_id}:${automationId}`, error);
          }
        }
      } catch (error) {
        console.error(`[automation-keeper] failed to scan vault ${vault.contract_id}`, error);
      }
    }
  } catch (error) {
    console.error("[automation-keeper] polling failed", error);
  } finally {
    running = false;
  }
}

export function startAutomationKeeper() {
  if (!process.env.AUTOMATION_KEEPER_IDENTITY?.trim()) {
    console.info("[automation-keeper] disabled; set AUTOMATION_KEEPER_IDENTITY to enable scheduled execution");
    return;
  }
  void runDueAutomations();
  setInterval(() => void runDueAutomations(), POLL_INTERVAL_MS).unref();
}
