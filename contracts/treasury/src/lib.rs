#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, Env,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const INSTANCE_BUMP_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const INSTANCE_BUMP_TO: u32 = 120 * DAY_IN_LEDGERS;

#[contracttype]
enum DataKey {
    Owner,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TreasuryError {
    InvalidAmount = 1,
    InsufficientBalance = 2,
}

#[contractevent(topics = ["deposit"], data_format = "single-value")]
pub struct Deposited {
    #[topic]
    pub token: Address,
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["withdraw"], data_format = "single-value")]
pub struct Withdrawn {
    #[topic]
    pub token: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contract]
pub struct TreasuryContract;

#[contractimpl]
impl TreasuryContract {
    pub fn __constructor(env: Env, owner: Address) {
        owner.require_auth();
        env.storage().instance().set(&DataKey::Owner, &owner);
    }

    pub fn get_owner(env: Env) -> Address {
        Self::owner(&env)
    }

    pub fn get_balance(env: Env, token: Address) -> i128 {
        Self::bump_instance_ttl(&env);
        TokenClient::new(&env, &token).balance(&env.current_contract_address())
    }

    pub fn deposit(
        env: Env,
        token: Address,
        from: Address,
        amount: i128,
    ) -> Result<(), TreasuryError> {
        Self::bump_instance_ttl(&env);
        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }

        from.require_auth();
        TokenClient::new(&env, &token).transfer(&from, &env.current_contract_address(), &amount);
        Deposited {
            token,
            from,
            amount,
        }
        .publish(&env);
        Ok(())
    }

    pub fn withdraw(
        env: Env,
        token: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), TreasuryError> {
        Self::bump_instance_ttl(&env);
        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }

        Self::owner(&env).require_auth();
        let token_client = TokenClient::new(&env, &token);
        let balance = token_client.balance(&env.current_contract_address());
        if amount > balance {
            return Err(TreasuryError::InsufficientBalance);
        }

        token_client.transfer(&env.current_contract_address(), &to, &amount);
        Withdrawn { token, to, amount }.publish(&env);
        Ok(())
    }
}

impl TreasuryContract {
    fn owner(env: &Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Owner)
            .expect("treasury owner must be initialized")
    }

    fn bump_instance_ttl(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_TO);
    }
}

#[cfg(test)]
mod test;
