import {Address} from '@stellar/stellar-sdk';

    /**
 * Error Enum: FactoryError
 */
export const FactoryError = {
  1 : { message: "NoMembers" },
  2 : { message: "InvalidThreshold" },
  3 : { message: "DuplicateMember" },
  4 : { message: "CreatorNotMember" }
}
export type FactoryError =
  (typeof FactoryError)[keyof typeof FactoryError]

/**
 * Event: VaultCreated
 */
export interface VaultCreatedEvent {
  name: "VaultCreated";
  data: {
    creator: string;
    vault: string;
  };
}
    export type ContractEvent = VaultCreatedEvent;
    