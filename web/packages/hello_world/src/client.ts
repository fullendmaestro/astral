import {
  Spec,
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  ExternalExecutableRef,
} from "@stellar/stellar-sdk/contract"

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- Generated bindings merge contract methods onto the client type.
export interface Client {
  hello(
    args: { to: string },
    options?: MethodOptions
  ): Promise<AssembledTransaction<Array<string>>>
}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- Generated bindings merge contract methods onto the client type.
export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec([
        "AAAAAAAAAAAAAAAFaGVsbG8AAAAAAAABAAAAAAAAAAJ0bwAAAAAAEAAAAAEAAAPqAAAAEA==",
      ]),
      options
    )
  }

  static deploy<T = Client>(
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        salt?: Uint8Array
        address?: string
      } & (
        | {
            wasmHash: Uint8Array | string
            format?: "hex" | "base64"
            externalRef?: never
          }
        | {
            externalRef: ExternalExecutableRef
            wasmHash?: never
            format?: never
          }
      )
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }

  readonly fromJson = {
    hello: this.txFromJson<Array<string>>,
  }

  /** @deprecated Use fromJson instead. */
  readonly fromJSON = this.fromJson
}
