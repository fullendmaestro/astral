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
 * Error Enum: TreasuryError
 */
export const TreasuryError = {
  1 : { message: "InvalidAmount" },
  2 : { message: "InsufficientBalance" },
  3 : { message: "NoMembers" },
  4 : { message: "InvalidThreshold" },
  5 : { message: "DuplicateMember" },
  6 : { message: "NotMember" },
  7 : { message: "ProposalNotFound" },
  8 : { message: "AlreadyApproved" },
  9 : { message: "AlreadyExecuted" },
  10 : { message: "NotAllApproved" },
  11 : { message: "ExceedsPolicyLimit" }
}
export type TreasuryError = (typeof TreasuryError)[keyof typeof TreasuryError]

/**
 * Struct: WithdrawalProposal
 */
export interface WithdrawalProposal {
  amount: bigint;
  approvals: Array<string>;
  executed: boolean;
  id: number;
  to: string;
  token: string;
}

/**
 * Event: WithdrawalApproved
 */
export interface WithdrawalApprovedEvent {
  name: "WithdrawalApproved";
  data: {
    proposal_id: number;
    member: string;
    approval_count?: number;
    executed?: boolean;
  };
}

/**
 * Event: WithdrawalExecuted
 */
export interface WithdrawalExecutedEvent {
  name: "WithdrawalExecuted";
  data: {
    proposal_id: number;
    token: string;
    to: string;
    amount?: bigint;
  };
}

/**
 * Event: WithdrawalProposed
 */
export interface WithdrawalProposedEvent {
  name: "WithdrawalProposed";
  data: {
    proposal_id: number;
    proposer: string;
    token?: string;
    to?: string;
    amount?: bigint;
  };
}
    export type ContractEvent = DepositedEvent | WithdrawalApprovedEvent | WithdrawalExecutedEvent | WithdrawalProposedEvent;

