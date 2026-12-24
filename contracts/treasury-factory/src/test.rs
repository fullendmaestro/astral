use super::*;
use soroban_sdk::{testutils::Address as _, vec};

#[test]
fn factory_rejects_creator_not_in_the_member_set() {
    let env = Env::default();
    env.mock_all_auths();
    let creator = Address::generate(&env);
    let member = Address::generate(&env);
    let wasm_hash = BytesN::from_array(&env, &[0; 32]);
    let factory_id = env.register(TreasuryFactory, (wasm_hash,));
    let factory = TreasuryFactoryClient::new(&env, &factory_id);

    assert_eq!(
        factory.try_create_vault(
            &creator,
            &BytesN::from_array(&env, &[1; 32]),
            &vec![&env, member],
            &1,
        ),
        Err(Ok(FactoryError::CreatorNotMember))
    );
}

#[test]
fn factory_rejects_duplicate_members() {
    let env = Env::default();
    env.mock_all_auths();
    let creator = Address::generate(&env);
    let second_member = Address::generate(&env);
    let wasm_hash = BytesN::from_array(&env, &[0; 32]);
    let factory_id = env.register(TreasuryFactory, (wasm_hash,));
    let factory = TreasuryFactoryClient::new(&env, &factory_id);

    assert_eq!(
        factory.try_create_vault(
            &creator,
            &BytesN::from_array(&env, &[1; 32]),
            &vec![&env, creator.clone(), second_member, creator.clone()],
            &2,
        ),
        Err(Ok(FactoryError::DuplicateMember))
    );
}

#[test]
fn factory_requires_creator_authorization() {
    let env = Env::default();
    let creator = Address::generate(&env);
    let wasm_hash = BytesN::from_array(&env, &[0; 32]);
    let factory_id = env.register(TreasuryFactory, (wasm_hash,));
    let factory = TreasuryFactoryClient::new(&env, &factory_id);
    env.mock_auths(&[]);

    assert!(matches!(
        factory.try_create_vault(
            &creator,
            &BytesN::from_array(&env, &[1; 32]),
            &vec![&env, creator.clone()],
            &1,
        ),
        Err(Err(_))
    ));
}
