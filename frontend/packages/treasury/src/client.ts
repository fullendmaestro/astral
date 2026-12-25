import {TreasuryError, WithdrawalProposal, ContractEvent} from './types.js';
import {Result, Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address, xdr} from '@stellar/stellar-sdk';

export interface Client {
  deposit(args: { token: string | Address; from: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<Result<null, TreasuryError>>>;
  is_member(args: { member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<boolean>>;
  add_member(args: { proposer: string | Address; member: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<Result<null, TreasuryError>>>;
  get_balance(args: { token: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  get_members(options?: MethodOptions): Promise<AssembledTransaction<Array<string>>>;
  get_proposal(args: { proposal_id: number }, options?: MethodOptions): Promise<AssembledTransaction<Result<WithdrawalProposal, TreasuryError>>>;
  get_threshold(options?: MethodOptions): Promise<AssembledTransaction<number>>;
  get_member_count(options?: MethodOptions): Promise<AssembledTransaction<number>>;
  approve_withdrawal(args: { member: string | Address; proposal_id: number }, options?: MethodOptions): Promise<AssembledTransaction<Result<boolean, TreasuryError>>>;
  execute_withdrawal(args: { member: string | Address; proposal_id: number }, options?: MethodOptions): Promise<AssembledTransaction<Result<boolean, TreasuryError>>>;
  get_proposal_count(options?: MethodOptions): Promise<AssembledTransaction<number>>;
  propose_withdrawal(args: { proposer: string | Address; token: string | Address; to: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<Result<number, TreasuryError>>>;
  get_max_withdrawal_amount(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
  set_max_withdrawal_amount(args: { member: string | Address; amount: bigint }, options?: MethodOptions): Promise<AssembledTransaction<Result<null, TreasuryError>>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAABQAAAAAAAAAAAAAACURlcG9zaXRlZAAAAAAAAAEAAAAHZGVwb3NpdAAAAAADAAAAAAAAAAV0b2tlbgAAAAAAABMAAAABAAAAAAAAAARmcm9tAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAA", "AAAABAAAAAAAAAAAAAAADVRyZWFzdXJ5RXJyb3IAAAAAAAALAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAAAQAAAAAAAAATSW5zdWZmaWNpZW50QmFsYW5jZQAAAAACAAAAAAAAAAlOb01lbWJlcnMAAAAAAAADAAAAAAAAABBJbnZhbGlkVGhyZXNob2xkAAAABAAAAAAAAAAPRHVwbGljYXRlTWVtYmVyAAAAAAUAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAYAAAAAAAAAEFByb3Bvc2FsTm90Rm91bmQAAAAHAAAAAAAAAA9BbHJlYWR5QXBwcm92ZWQAAAAACAAAAAAAAAAPQWxyZWFkeUV4ZWN1dGVkAAAAAAkAAAAAAAAADk5vdEFsbEFwcHJvdmVkAAAAAAAKAAAAAAAAABJFeGNlZWRzUG9saWN5TGltaXQAAAAAAAs=", "AAAAAQAAAAAAAAAAAAAAEldpdGhkcmF3YWxQcm9wb3NhbAAAAAAABgAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAlhcHByb3ZhbHMAAAAAAAPqAAAAEwAAAAAAAAAIZXhlY3V0ZWQAAAABAAAAAAAAAAJpZAAAAAAABAAAAAAAAAACdG8AAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEw==", "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxBcHByb3ZlZAAAAAAAAQAAABN3aXRoZHJhd2FsX2FwcHJvdmVkAAAAAAQAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAA5hcHByb3ZhbF9jb3VudAAAAAAABAAAAAAAAAAAAAAACGV4ZWN1dGVkAAAAAQAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxFeGVjdXRlZAAAAAAAAQAAABN3aXRoZHJhd2FsX2V4ZWN1dGVkAAAAAAQAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC", "AAAABQAAAAAAAAAAAAAAEldpdGhkcmF3YWxQcm9wb3NlZAAAAAAAAQAAABN3aXRoZHJhd2FsX3Byb3Bvc2VkAAAAAAUAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAAAAAAAAhwcm9wb3NlcgAAABMAAAABAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC", "AAAAAAAAAAAAAAAHZGVwb3NpdAAAAAADAAAAAAAAAAV0b2tlbgAAAAAAABMAAAAAAAAABGZyb20AAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=", "AAAAAAAAAAAAAAAJaXNfbWVtYmVyAAAAAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAE=", "AAAAAAAAAAAAAAAKYWRkX21lbWJlcgAAAAAAAgAAAAAAAAAIcHJvcG9zZXIAAAATAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=", "AAAAAAAAAAAAAAALZ2V0X2JhbGFuY2UAAAAAAQAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAQAAAAs=", "AAAAAAAAAAAAAAALZ2V0X21lbWJlcnMAAAAAAAAAAAEAAAPqAAAAEw==", "AAAAAAAAAAAAAAAMZ2V0X3Byb3Bvc2FsAAAAAQAAAAAAAAALcHJvcG9zYWxfaWQAAAAABAAAAAEAAAPpAAAH0AAAABJXaXRoZHJhd2FsUHJvcG9zYWwAAAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==", "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAAAAAAACXRocmVzaG9sZAAAAAAAAAQAAAABAAAD6QAAAAIAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=", "AAAAAAAAAAAAAAANZ2V0X3RocmVzaG9sZAAAAAAAAAAAAAABAAAABA==", "AAAAAAAAAAAAAAAQZ2V0X21lbWJlcl9jb3VudAAAAAAAAAABAAAABA==", "AAAAAAAAAAAAAAASYXBwcm92ZV93aXRoZHJhd2FsAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAAAEAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=", "AAAAAAAAAAAAAAASZXhlY3V0ZV93aXRoZHJhd2FsAAAAAAACAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAAC3Byb3Bvc2FsX2lkAAAAAAQAAAABAAAD6QAAAAEAAAfQAAAADVRyZWFzdXJ5RXJyb3IAAAA=", "AAAAAAAAAAAAAAASZ2V0X3Byb3Bvc2FsX2NvdW50AAAAAAAAAAAAAQAAAAQ=", "AAAAAAAAAAAAAAAScHJvcG9zZV93aXRoZHJhd2FsAAAAAAAEAAAAAAAAAAhwcm9wb3NlcgAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAACdG8AAAAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAEAAAPpAAAABAAAB9AAAAANVHJlYXN1cnlFcnJvcgAAAA==", "AAAAAAAAAAAAAAAZZ2V0X21heF93aXRoZHJhd2FsX2Ftb3VudAAAAAAAAAAAAAABAAAACw==", "AAAAAAAAAAAAAAAZc2V0X21heF93aXRoZHJhd2FsX2Ftb3VudAAAAAAAAAIAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAQAAA+kAAAACAAAH0AAAAA1UcmVhc3VyeUVycm9yAAAA"]),
      options
    );
  }

   static deploy<T = Client>(args: { members: Array<string | Address>; threshold: number }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(args, options);
  }
  public readonly fromJson = {
    deposit : this.txFromJson<Result<null, TreasuryError>>,  is_member : this.txFromJson<boolean>,  add_member : this.txFromJson<Result<null, TreasuryError>>,  get_balance : this.txFromJson<bigint>,  get_members : this.txFromJson<Array<string>>,  get_proposal : this.txFromJson<Result<WithdrawalProposal, TreasuryError>>,  get_threshold : this.txFromJson<number>,  get_member_count : this.txFromJson<number>,  approve_withdrawal : this.txFromJson<Result<boolean, TreasuryError>>,  execute_withdrawal : this.txFromJson<Result<boolean, TreasuryError>>,  get_proposal_count : this.txFromJson<number>,  propose_withdrawal : this.txFromJson<Result<number, TreasuryError>>,  get_max_withdrawal_amount : this.txFromJson<bigint>,  set_max_withdrawal_amount : this.txFromJson<Result<null, TreasuryError>>
  };

  /** @deprecated Use fromJson instead. */
  public readonly fromJSON = this.fromJson;

  /**
   * Parse a raw contract event (topics + data) into a typed {@link ContractEvent}.
   */
  parseEvent(topics: xdr.ScVal[] | string[], data: xdr.ScVal | string): ContractEvent | undefined {
    return this.spec.parseEvent(topics, data) as ContractEvent | undefined;
  }
  /**
   * Build a topics filter row for the "Deposited" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  depositedEventFilter(topicValues?: { token?: string | Address; from?: string | Address }): string[] {
    return this.spec.eventTopicFilter("Deposited", topicValues);
  }
  /**
   * Build a topics filter row for the "WithdrawalApproved" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  withdrawalApprovedEventFilter(topicValues?: { proposal_id?: number; member?: string | Address }): string[] {
    return this.spec.eventTopicFilter("WithdrawalApproved", topicValues);
  }
  /**
   * Build a topics filter row for the "WithdrawalExecuted" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  withdrawalExecutedEventFilter(topicValues?: { proposal_id?: number; token?: string | Address; to?: string | Address }): string[] {
    return this.spec.eventTopicFilter("WithdrawalExecuted", topicValues);
  }
  /**
   * Build a topics filter row for the "WithdrawalProposed" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  withdrawalProposedEventFilter(topicValues?: { proposal_id?: number; proposer?: string | Address }): string[] {
    return this.spec.eventTopicFilter("WithdrawalProposed", topicValues);
  }
}