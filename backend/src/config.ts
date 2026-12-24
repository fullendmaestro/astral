export function getSupabaseConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be configured",
    );
  }

  return { url, key };
}

export function getSupabaseSecretConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SECRET_KEY?.trim();

  if (!url || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be configured");
  }

  return { url, key };
}

export function getStellarConfig(env: NodeJS.ProcessEnv = process.env) {
  const networkValue = (env.STELLAR_NETWORK ?? "testnet").trim().toLowerCase();
  let network: "testnet" | "mainnet";
  if (networkValue === "testnet") {
    network = "testnet";
  } else if (networkValue === "mainnet") {
    network = "mainnet";
  } else {
    throw new Error("STELLAR_NETWORK must be testnet or mainnet");
  }
  const rpcUrl = env.STELLAR_RPC_URL?.trim();
  const networkPassphrase = env.STELLAR_NETWORK_PASSPHRASE?.trim();
  const factoryId = env.TREASURY_FACTORY_ID?.trim();

  if (!factoryId) {
    throw new Error("TREASURY_FACTORY_ID must be configured");
  }

  return {
    network,
    rpcUrl:
      rpcUrl ??
      (network === "testnet"
        ? "https://soroban-testnet.stellar.org"
        : undefined),
    networkPassphrase:
      networkPassphrase ??
      (network === "testnet"
        ? "Test SDF Network ; September 2015"
        : "Public Global Stellar Network ; September 2015"),
    factoryId,
  };
}
