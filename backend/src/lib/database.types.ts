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

export type WithdrawalAutomationRow = {
  id: string;
  network: "testnet" | "mainnet";
  contract_id: string;
  automation_id: number | null;
  name: string;
  token: string;
  recipient: string;
  amount: string;
  interval_seconds: number;
  next_run_at: string;
  enabled: boolean;
  created_by: string;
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
      withdrawal_automations: {
        Row: WithdrawalAutomationRow;
        Insert: Omit<WithdrawalAutomationRow, "id" | "created_at" | "enabled"> & {
          id?: string; created_at?: string; enabled?: boolean;
        };
        Update: Partial<Omit<WithdrawalAutomationRow, "id" | "created_at">>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
