#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, BytesN,
    ContractExecutable, Env, Map, Vec,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const INSTANCE_BUMP_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const INSTANCE_BUMP_TO: u32 = 120 * DAY_IN_LEDGERS;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    VaultWasmHash,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum FactoryError {
    NoMembers = 1,
    InvalidThreshold = 2,
    DuplicateMember = 3,
    CreatorNotMember = 4,
}

#[contractevent(topics = ["vault_created"])]
pub struct VaultCreated {
    #[topic]
    pub creator: Address,
    #[topic]
    pub vault: Address,
}

#[contract]
pub struct TreasuryFactory;

#[contractimpl]
impl TreasuryFactory {
    pub fn __constructor(env: Env, vault_wasm_hash: BytesN<32>) {
        env.storage()
            .instance()
            .set(&DataKey::VaultWasmHash, &vault_wasm_hash);
    }

    pub fn create_vault(
        env: Env,
        creator: Address,
        salt: BytesN<32>,
        members: Vec<Address>,
        threshold: u32,
    ) -> Result<Address, FactoryError> {
        Self::bump_instance_ttl(&env);
        Self::validate_vault_config(&env, &creator, &members, threshold)?;
        creator.require_auth();

        let wasm_hash: BytesN<32> = env
            .storage()
            .instance()
            .get(&DataKey::VaultWasmHash)
            .expect("vault WASM hash must be initialized");
        let vault = env
            .deployer()
            .with_current_contract(salt)
            .deploy_contract(ContractExecutable::Wasm(wasm_hash), (members, threshold));

        VaultCreated {
            creator,
            vault: vault.clone(),
        }
        .publish(&env);
        Ok(vault)
    }
}

impl TreasuryFactory {
    fn validate_vault_config(
        env: &Env,
        creator: &Address,
        members: &Vec<Address>,
        threshold: u32,
    ) -> Result<(), FactoryError> {
        if members.is_empty() {
            return Err(FactoryError::NoMembers);
        }
        if threshold == 0 || threshold > members.len() {
            return Err(FactoryError::InvalidThreshold);
        }

        let mut creator_is_member = false;
        let mut seen = Map::<Address, bool>::new(env);
        for index in 0..members.len() {
            let member = members.get(index).unwrap();
            if &member == creator {
                creator_is_member = true;
            }
            if seen.contains_key(member.clone()) {
                return Err(FactoryError::DuplicateMember);
            }
            seen.set(member, true);
        }

        if !creator_is_member {
            return Err(FactoryError::CreatorNotMember);
        }
        Ok(())
    }

    fn bump_instance_ttl(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_TO);
    }
}

#[cfg(test)]
mod test;
