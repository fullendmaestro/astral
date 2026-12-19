import * as StellarSdk from "@stellar/stellar-sdk"

export const config = {
  network: "testnet",
  horizonUrl: "https://horizon-testnet.stellar.org",
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: StellarSdk.Networks.TESTNET,
}

export const USDC = {
  code: "USDC",
  issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  contractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  decimals: 7,
}

export const treasuryContractId =
  process.env.NEXT_PUBLIC_TREASURY_CONTRACT_ID ??
  "CDO34WQEITVUQ42YEDSE5C45LOJTVJA2PX6DBN4WDJSLY37N3HKZLXLY"

export const rpc = new StellarSdk.rpc.Server(config.rpcUrl)
export const horizon = new StellarSdk.Horizon.Server(config.horizonUrl)

export async function establishUsdcTrustline(
  address: string,
  sign: (xdr: string) => Promise<string>
) {
  const account = await horizon.loadAccount(address)
  const transaction = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(
      StellarSdk.Operation.changeTrust({
        asset: new StellarSdk.Asset(USDC.code, USDC.issuer),
      })
    )
    .setTimeout(180)
    .build()

  const signedXdr = await sign(transaction.toXDR())
  const signedTransaction = StellarSdk.TransactionBuilder.fromXDR(
    signedXdr,
    config.networkPassphrase
  ) as StellarSdk.Transaction
  const result = await horizon.submitTransaction(signedTransaction)
  return result.hash
}
