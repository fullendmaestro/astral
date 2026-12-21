import {Address} from '@stellar/stellar-sdk';

    /**
 * Event: Deposited
 */
export interface DepositedEvent {
  name: "Deposited";
  data: {
    token: string;
    from: string;
    amount: bigint;
  };
}

/**
 * Event: Withdrawn
 */
export interface WithdrawnEvent {
  name: "Withdrawn";
  data: {
    token: string;
    to: string;
    amount: bigint;
  };
}

/**
 * Error Enum: TreasuryError
 */
export const TreasuryError = {
  1 : { message: "InvalidAmount" },
  2 : { message: "InsufficientBalance" }
} as const;

export type TreasuryError = (typeof TreasuryError)[keyof typeof TreasuryError];
    export type ContractEvent = DepositedEvent | WithdrawnEvent;
    