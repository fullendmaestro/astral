import {FactoryError, ContractEvent} from './types.js';
import {Result, Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address, xdr} from '@stellar/stellar-sdk';

export interface Client {
  create_vault(args: { creator: string | Address; salt: Uint8Array; members: Array<string | Address>; threshold: number }, options?: MethodOptions): Promise<AssembledTransaction<Result<string, FactoryError>>>;
}

export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAABAAAAAAAAAAAAAAADEZhY3RvcnlFcnJvcgAAAAQAAAAAAAAACU5vTWVtYmVycwAAAAAAAAEAAAAAAAAAEEludmFsaWRUaHJlc2hvbGQAAAACAAAAAAAAAA9EdXBsaWNhdGVNZW1iZXIAAAAAAwAAAAAAAAAQQ3JlYXRvck5vdE1lbWJlcgAAAAQ=", "AAAABQAAAAAAAAAAAAAADFZhdWx0Q3JlYXRlZAAAAAEAAAANdmF1bHRfY3JlYXRlZAAAAAAAAAIAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAAEAAAAAAAAABXZhdWx0AAAAAAAAEwAAAAEAAAAC", "AAAAAAAAAAAAAAAMY3JlYXRlX3ZhdWx0AAAABAAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAARzYWx0AAAD7gAAACAAAAAAAAAAB21lbWJlcnMAAAAD6gAAABMAAAAAAAAACXRocmVzaG9sZAAAAAAAAAQAAAABAAAD6QAAABMAAAfQAAAADEZhY3RvcnlFcnJvcg==", "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAEAAAAAAAAAD3ZhdWx0X3dhc21faGFzaAAAAAPuAAAAIAAAAAA="]),
      options
    );
  }

   static deploy<T = Client>(args: { vault_wasm_hash: Uint8Array }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(args, options);
  }
  public readonly fromJson = {
    create_vault : this.txFromJson<Result<string, FactoryError>>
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
   * Build a topics filter row for the "VaultCreated" event, for use in `Api.EventFilter.topics` when calling `server.getEvents`. Omitted fields match any value.
   */
  vaultCreatedEventFilter(topicValues?: { creator?: string | Address; vault?: string | Address }): string[] {
    return this.spec.eventTopicFilter("VaultCreated", topicValues);
  }
}