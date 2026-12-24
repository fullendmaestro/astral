export type VaultMember = {
  address: string;
  name: string;
  role: "admin" | "treasurer" | "signer";
}

export type VaultRow = {
  contract_id: string;
  name: string;
  network: "testnet" | "mainnet";
  creator: string;
  threshold: number;
  members: VaultMember[];
  transaction_hash: string;
  created_at: string;
}

export type Database = {
  public: {
    Tables: {
      vaults: {
        Row: VaultRow;
        Insert: Omit<VaultRow, "created_at"> & { created_at?: string };
        Update: Partial<Omit<VaultRow, "contract_id" | "created_at">>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
