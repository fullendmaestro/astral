import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





export const TreasuryError = {
  1: {message:"InvalidAmount"},
  2: {message:"InsufficientBalance"},
  3: {message:"NoMembers"},
  4: {message:"InvalidThreshold"},
  5: {message:"DuplicateMember"},
  6: {message:"NotMember"},
  7: {message:"ProposalNotFound"},
  8: {message:"AlreadyApproved"},
  9: {message:"AlreadyExecuted"},
  10: {message:"NotAllApproved"},
  11: {message:"ExceedsPolicyLimit"},
  12: {message:"AutomationNotFound"},
  13: {message:"AutomationNotDue"},
  14: {message:"AutomationDisabled"}
}


export interface AutomationProposal {
  amount_per_run: i128;
  approvals: Array<string>;
  automation_id: Option<u32>;
  created_by: string;
  id: u32;
  interval_seconds: u64;
  to: string;
  token: string;
  total_amount: i128;
}


export interface WithdrawalProposal {
  amount: i128;
  approvals: Array<string>;
  executed: boolean;
  id: u32;
  to: string;
  token: string;
}






export interface WithdrawalAutomation {
  amount_per_run: i128;
  created_by: string;
  enabled: boolean;
  id: u32;
  interval_seconds: u64;
  next_run_at: u64;
  remaining_amount: i128;
  to: string;
  token: string;
}

export interface Client {
  /**
   * Construct and simulate a deposit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  deposit: ({token, from, amount}: {token: string, from: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a is_member transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  is_member: ({member}: {member: string}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a add_member transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  add_member: ({proposer, member}: {proposer: string, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_balance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_balance: ({token}: {token: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a get_members transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_members: (options?: MethodOptions) => Promise<AssembledTransaction<Array<string>>>

  /**
   * Construct and simulate a get_proposal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_proposal: ({proposal_id}: {proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<WithdrawalProposal>>>

  /**
   * Construct and simulate a get_threshold transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_threshold: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a get_automation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_automation: ({automation_id}: {automation_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<WithdrawalAutomation>>>

  /**
   * Construct and simulate a get_member_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_member_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a cancel_automation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  cancel_automation: ({member, automation_id}: {member: string, automation_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a approve_automation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  approve_automation: ({member, proposal_id}: {member: string, proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Option<u32>>>>

  /**
   * Construct and simulate a approve_withdrawal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  approve_withdrawal: ({member, proposal_id}: {member: string, proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a execute_automation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Permissionless keeper entrypoint; the stored grant is the authorization.
   */
  execute_automation: ({automation_id}: {automation_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a execute_withdrawal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  execute_withdrawal: ({member, proposal_id}: {member: string, proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a get_proposal_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_proposal_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a propose_automation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Propose a recurring transfer. It activates when the vault threshold approves it.
   */
  propose_automation: ({member, token, to, amount_per_run, total_amount, interval_seconds}: {member: string, token: string, to: string, amount_per_run: i128, total_amount: i128, interval_seconds: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a propose_withdrawal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  propose_withdrawal: ({proposer, token, to, amount}: {proposer: string, token: string, to: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

  /**
   * Construct and simulate a get_automation_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_automation_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a get_automation_proposal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_automation_proposal: ({proposal_id}: {proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<AutomationProposal>>>

  /**
   * Construct and simulate a get_max_withdrawal_amount transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_max_withdrawal_amount: (options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a set_max_withdrawal_amount transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  set_max_withdrawal_amount: ({member, amount}: {member: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_automation_proposal_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_automation_proposal_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {members, threshold}: {members: Array<string>, threshold: u32},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({members, threshold}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABQAAAAAAAAAAAAAACURlcG9zaXRlZAAAAAAAAAEAAAAHZGVwb3NpdAAAAAADAAAAAAAAAAV0b2tlbgAAAAAAABMAAAABAAAAAAAAAARmcm9tAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAA",
        "AAAABAAAAAAAAAAAAAAADVRyZWFzdXJ5RXJyb3IAAAAAAAAOAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAAAQAAAAAAAAATSW5zdWZmaWNpZW50QmFsYW5jZQAAAAACAAAAAAAAAAlOb01lbWJlcnMAAAAAAAADAAAAAAAAABBJbnZhbGlkVGhyZXNob2xkAAAABAAAAAAAAAAPRHVwbGljYXRlTWVtYmVyAAAAAAUAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAYAAAAAAAAAEFByb3Bvc2FsTm90Rm91bmQAAAAHAAAAAAAAAA9BbHJlYWR5QXBwcm92ZWQAAAAACAAAAAAAAAAPQWxyZWFkeUV4ZWN1dGVkAAAAAAkAAAAAAAAADk5vdEFsbEFwcHJvdmVkAAAAAAAKAAAAAAAAABJFeGNlZWRzUG9saWN5TGltaXQAAAAAAAsAAAAAAAAAEkF1dG9tYXRpb25Ob3RGb3VuZAAAAAAADAAAAAAAAAAQQXV0b21hdGlvbk5vdER1ZQAAAA0AAAAAAAAAEkF1dG9tYXRpb25EaXNhYmxlZAAAAAAADg==",
        "AAAAAQAAAAAAAAAAAAAAEkF1dG9tYXRpb25Qcm9wb3NhbAAAAAAACQAAAAAAAAAOYW1vdW50X3Blcl9ydW4AAAAAAAsAAAAAAAAACWFwcHJvdmFscwAAAAAAA+oAAAATAAAAAAAAAA1hdXRvbWF0aW9uX2lkAAAAAAAD6AAAAAQAAAAAAAAACmNyZWF0ZWRfYnkAAAAAABMAAAAAAAAAAmlkAAAAAAAEAAAAAAAAABBpbnRlcnZhbF9zZWNvbmRzAAAABgAAAAAAAAACdG8AAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAMdG90YWxfYW1vdW50AAAACw==",
        "AAAAAQAAAAAAAAAAAAAAEldpdGhkcmF3YWxQcm9wb3NhbAAAAAAABgAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAlhcHByb3ZhbHMAAAAAAAPqAAAAEwAAAAAAAAAIZXhlY3V0ZWQAAAABAAAAAAAAAAJpZAAAAAAABAAAAAAAAAACdG8AAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAABQAAAAAAAAAAAAAAEkF1dG9tYXRpb25FeGVjdXRlZAAAAAAAAQAAABNhdXRvbWF0aW9uX2V4ZWN1dGVkAAAAAAUAAAAAAAAADWF1dG9tYXRpb25faWQAAAAAAAAEAAAAAQAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAQAAAAAAAAACdG8AAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAAAAABByZW1haW5pbmdfYW1vdW50AAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxBcHByb3ZlZAAAAAAAAQAAABN3aXRoZHJhd2FsX2FwcHJvdmVkAAAAAAQAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAA5hcHByb3ZhbF9jb3VudAAAAAAABAAAAAAAAAAAAAAACGV4ZWN1dGVkAAAAAQAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxFeGVjdXRlZAAAAAAAAQAAABN3aXRoZHJhd2FsX2V4ZWN1dGVkAAAAAAQAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxQcm9wb3NlZAAAAAAAAQAAABN3aXRoZHJhd2FsX3Byb3Bvc2VkAAAAAAUAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAhwcm9wb3NlcgAAABMAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAAAQAAAAAAAAAAAAAAFFdpdGhkcmF3YWxBdXRvbWF0aW9uAAAACQAAAAAAAAAOYW1vdW50X3Blcl9ydW4AAAAAAAsAAAAAAAAACmNyZWF0ZWRfYnkAAAAAABMAAAAAAAAAB2VuYWJsZWQAAAAAAQAAAAAAAAACaWQAAAAAAAQAAAAAAAAAEGludGVydmFsX3NlY29uZHMAAAAGAAAAAAAAAAtuZXh0X3J1bl9hdAAAAAAGAAAAAAAAABByZW1haW5pbmdfYW1vdW50AAAACwAAAAAAAAACdG8AAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAAAAAAAAAAAHZGVwb3NpdAAAAAADAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAABGZyb20AAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAJaXNfbWVtYmVyAAAAAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAE=",
        "AAAAAAAAAAAAAAAKYWRkX21lbWJlcgAAAAAAAgAAAAAAAAAIcHJvcG9zZXIAAAATAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAALZ2V0X2JhbGFuY2UAAAAAAQAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAQAAAAs=",
        "AAAAAAAAAAAAAAALZ2V0X21lbWJlcnMAAAAAAAAAAAEAAAPqAAAAEw==",
        "AAAAAAAAAAAAAAAMZ2V0X3Byb3Bvc2FsAAAAAQAAAAAAAAALcHJvcG9zYWxfaWQAAAAABAAAAAEAAAPpAAAH0AAAABJXaXRoZHJhd2FsUHJvcG9zYWwAAAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAAAAAAACXRocmVzaG9sZAAAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAANZ2V0X3RocmVzaG9sZAAAAAAAAAAAAAABAAAABA==",
        "AAAAAAAAAAAAAAAOZ2V0X2F1dG9tYXRpb24AAAAAAAEAAAAAAAAADWF1dG9tYXRpb25faWQAAAAAAAAEAAAAAQAAA+kAAAfQAAAAFFdpdGhkcmF3YWxBdXRvbWF0aW9uAAAH0AAAAA1UcmVhc3VyeUVycm9yAAAA",
        "AAAAAAAAAAAAAAAQZ2V0X21lbWJlcl9jb3VudAAAAAAAAAABAAAABA==",
        "AAAAAAAAAAAAAAARY2FuY2VsX2F1dG9tYXRpb24AAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAADWF1dG9tYXRpb25faWQAAAAAAAAEAAAAAQAAA+kAAAACAAAH0AAAAA1UcmVhc3VyeUVycm9yAAAA",
        "AAAAAAAAAAAAAAASYXBwcm92ZV9hdXRvbWF0aW9uAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAA+gAAAAEAAAH0AAAAA1UcmVhc3VyeUVycm9yAAAA",
        "AAAAAAAAAAAAAAASYXBwcm92ZV93aXRoZHJhd2FsAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAAAEAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAEhQZXJtaXNzaW9ubGVzcyBrZWVwZXIgZW50cnlwb2ludDsgdGhlIHN0b3JlZCBncmFudCBpcyB0aGUgYXV0aG9yaXphdGlvbi4AAAASZXhlY3V0ZV9hdXRvbWF0aW9uAAAAAAABAAAAAAAAAA1hdXRvbWF0aW9uX2lkAAAAAAAABAAAAAEAAAPpAAAAAQAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAASZXhlY3V0ZV93aXRoZHJhd2FsAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAAAEAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAASZ2V0X3Byb3Bvc2FsX2NvdW50AAAAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAAFBQcm9wb3NlIGEgcmVjdXJyaW5nIHRyYW5zZmVyLiBJdCBhY3RpdmF0ZXMgd2hlbiB0aGUgdmF1bHQgdGhyZXNob2xkIGFwcHJvdmVzIGl0LgAAABJwcm9wb3NlX2F1dG9tYXRpb24AAAAAAAYAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAOYW1vdW50X3Blcl9ydW4AAAAAAAsAAAAAAAAADHRvdGFsX2Ftb3VudAAAAAsAAAAAAAAAEGludGVydmFsX3NlY29uZHMAAAAGAAAAAQAAA+kAAAAEAAAH0AAAAA1UcmVhc3VyeUVycm9yAAAA",
        "AAAAAAAAAAAAAAAScHJvcG9zZV93aXRoZHJhd2FsAAAAAAAEAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAACdG8AAAAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAEAAAPpAAAABAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAUZ2V0X2F1dG9tYXRpb25fY291bnQAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAAAAAAAAXZ2V0X2F1dG9tYXRpb25fcHJvcG9zYWwAAAAAAQAAAAAAAAALcHJvcG9zYWxfaWQAAAAABAAAAAEAAAPpAAAH0AAAABJBdXRvbWF0aW9uUHJvcG9zYWwAAAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAAZZ2V0X21heF93aXRoZHJhd2FsX2Ftb3VudAAAAAAAAAAAAAABAAAACw==",
        "AAAAAAAAAAAAAAAZc2V0X21heF93aXRoZHJhd2FsX2Ftb3VudAAAAAAAAAIAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAQAAA+kAAAACAAAH0AAAAA1UcmVhc3VyeUVycm9yAAAA",
        "AAAAAAAAAAAAAAAdZ2V0X2F1dG9tYXRpb25fcHJvcG9zYWxfY291bnQAAAAAAAAAAAAAAQAAAAQ=" ]),
      options
    )
  }
  public readonly fromJSON = {
    deposit: this.txFromJSON<Result<void>>,
        is_member: this.txFromJSON<boolean>,
        add_member: this.txFromJSON<Result<void>>,
        get_balance: this.txFromJSON<i128>,
        get_members: this.txFromJSON<Array<string>>,
        get_proposal: this.txFromJSON<Result<WithdrawalProposal>>,
        get_threshold: this.txFromJSON<u32>,
        get_automation: this.txFromJSON<Result<WithdrawalAutomation>>,
        get_member_count: this.txFromJSON<u32>,
        cancel_automation: this.txFromJSON<Result<void>>,
        approve_automation: this.txFromJSON<Result<Option<u32>>>,
        approve_withdrawal: this.txFromJSON<Result<boolean>>,
        execute_automation: this.txFromJSON<Result<boolean>>,
        execute_withdrawal: this.txFromJSON<Result<boolean>>,
        get_proposal_count: this.txFromJSON<u32>,
        propose_automation: this.txFromJSON<Result<u32>>,
        propose_withdrawal: this.txFromJSON<Result<u32>>,
        get_automation_count: this.txFromJSON<u32>,
        get_automation_proposal: this.txFromJSON<Result<AutomationProposal>>,
        get_max_withdrawal_amount: this.txFromJSON<i128>,
        set_max_withdrawal_amount: this.txFromJSON<Result<void>>,
        get_automation_proposal_count: this.txFromJSON<u32>
  }
}