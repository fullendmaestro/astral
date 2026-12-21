use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events as _},
    token::StellarAssetClient,
    Address, Env,
};

fn setup() -> (Env, Address, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();

    let owner = Address::generate(&env);
    let user = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(token_admin.clone())
        .address();
    let contract_id = env.register(TreasuryContract, (owner.clone(),));
    (env, owner, user, token, contract_id)
}

#[test]
fn owner_can_deposit_and_withdraw_tokens() {
    let (env, _owner, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    StellarAssetClient::new(&env, &token).mint(&user, &1_000);

    client.deposit(&token, &user, &600);
    assert_eq!(client.get_balance(&token), 600);

    client.withdraw(&token, &user, &250);
    assert!(!env.events().all().events().is_empty());
    assert_eq!(client.get_balance(&token), 350);
    assert_eq!(TokenClient::new(&env, &token).balance(&user), 650);
}

#[test]
fn rejects_zero_or_negative_amounts() {
    let (env, _owner, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);

    assert_eq!(
        client.try_deposit(&token, &user, &0),
        Err(Ok(TreasuryError::InvalidAmount))
    );
    assert_eq!(
        client.try_deposit(&token, &user, &-1),
        Err(Ok(TreasuryError::InvalidAmount))
    );
}

#[test]
fn rejects_withdrawals_over_the_available_balance() {
    let (env, _owner, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);

    assert_eq!(
        client.try_withdraw(&token, &user, &1),
        Err(Ok(TreasuryError::InsufficientBalance))
    );
}

#[test]
fn withdrawal_requires_the_stored_owner() {
    let (env, _owner, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    env.mock_auths(&[]);

    assert!(matches!(
        client.try_withdraw(&token, &user, &1),
        Err(Err(_))
    ));
}

#[test]
fn exposes_the_constructor_owner() {
    let (env, owner, _user, _token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);

    assert_eq!(client.get_owner(), owner);
}
