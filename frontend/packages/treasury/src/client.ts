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
  10: {message:"NotAllApproved"}
}


export interface WithdrawalProposal {
  amount: i128;
  approvals: Array<string>;
  executed: boolean;
  id: u32;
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
   * Construct and simulate a get_member_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_member_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a approve_withdrawal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  approve_withdrawal: ({member, proposal_id}: {member: string, proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a execute_withdrawal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  execute_withdrawal: ({member, proposal_id}: {member: string, proposal_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<boolean>>>

  /**
   * Construct and simulate a get_proposal_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_proposal_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a propose_withdrawal transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  propose_withdrawal: ({proposer, token, to, amount}: {proposer: string, token: string, to: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<u32>>>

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
        "AAAABAAAAAAAAAAAAAAADVRyZWFzdXJ5RXJyb3IAAAAAAAAKAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAAAQAAAAAAAAATSW5zdWZmaWNpZW50QmFsYW5jZQAAAAACAAAAAAAAAAlOb01lbWJlcnMAAAAAAAADAAAAAAAAABBJbnZhbGlkVGhyZXNob2xkAAAABAAAAAAAAAAPRHVwbGljYXRlTWVtYmVyAAAAAAUAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAYAAAAAAAAAEFByb3Bvc2FsTm90Rm91bmQAAAAHAAAAAAAAAA9BbHJlYWR5QXBwcm92ZWQAAAAACAAAAAAAAAAPQWxyZWFkeUV4ZWN1dGVkAAAAAAkAAAAAAAAADk5vdEFsbEFwcHJvdmVkAAAAAAAK",
        "AAAAAQAAAAAAAAAAAAAAEldpdGhkcmF3YWxQcm9wb3NhbAAAAAAABgAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAlhcHByb3ZhbHMAAAAAAAPqAAAAEwAAAAAAAAAIZXhlY3V0ZWQAAAABAAAAAAAAAAJpZAAAAAAABAAAAAAAAAACdG8AAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxBcHByb3ZlZAAAAAAAAQAAABN3aXRoZHJhd2FsX2FwcHJvdmVkAAAAAAQAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAA5hcHByb3ZhbF9jb3VudAAAAAAABAAAAAAAAAAAAAAACGV4ZWN1dGVkAAAAAQAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxFeGVjdXRlZAAAAAAAAQAAABN3aXRoZHJhd2FsX2V4ZWN1dGVkAAAAAAQAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxQcm9wb3NlZAAAAAAAAQAAABN3aXRoZHJhd2FsX3Byb3Bvc2VkAAAAAAUAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAhwcm9wb3NlcgAAABMAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAAAAAAAAAAAAAHZGVwb3NpdAAAAAADAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAABGZyb20AAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAAJaXNfbWVtYmVyAAAAAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAE=",
        "AAAAAAAAAAAAAAALZ2V0X2JhbGFuY2UAAAAAAQAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAQAAAAs=",
        "AAAAAAAAAAAAAAALZ2V0X21lbWJlcnMAAAAAAAAAAAEAAAPqAAAAEw==",
        "AAAAAAAAAAAAAAAMZ2V0X3Byb3Bvc2FsAAAAAQAAAAAAAAALcHJvcG9zYWxfaWQAAAAABAAAAAEAAAPpAAAH0AAAABJXaXRoZHJhd2FsUHJvcG9zYWwAAAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==",
        "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAAAAAAACXRocmVzaG9sZAAAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAANZ2V0X3RocmVzaG9sZAAAAAAAAAAAAAABAAAABA==",
        "AAAAAAAAAAAAAAAQZ2V0X21lbWJlcl9jb3VudAAAAAAAAAABAAAABA==",
        "AAAAAAAAAAAAAAASYXBwcm92ZV93aXRoZHJhd2FsAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAAAEAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAASZXhlY3V0ZV93aXRoZHJhd2FsAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAAAEAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=",
        "AAAAAAAAAAAAAAASZ2V0X3Byb3Bvc2FsX2NvdW50AAAAAAAAAAAAAQAAAAQ=",
        "AAAAAAAAAAAAAAAScHJvcG9zZV93aXRoZHJhd2FsAAAAAAAEAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAACdG8AAAAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAEAAAPpAAAABAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==" ]),
      options
    )
  }
  public readonly fromJSON = {
    deposit: this.txFromJSON<Result<void>>,
        is_member: this.txFromJSON<boolean>,
        get_balance: this.txFromJSON<i128>,
        get_members: this.txFromJSON<Array<string>>,
        get_proposal: this.txFromJSON<Result<WithdrawalProposal>>,
        get_threshold: this.txFromJSON<u32>,
        get_member_count: this.txFromJSON<u32>,
        approve_withdrawal: this.txFromJSON<Result<boolean>>,
        execute_withdrawal: this.txFromJSON<Result<boolean>>,
        get_proposal_count: this.txFromJSON<u32>,
        propose_withdrawal: this.txFromJSON<Result<u32>>
  }
}