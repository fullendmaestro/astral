use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _},
    token::StellarAssetClient,
    vec, Address, Env,
};

fn setup() -> (Env, Vec<Address>, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();

    let members = vec![&env, Address::generate(&env), Address::generate(&env)];
    let user = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(token_admin.clone())
        .address();
    let contract_id = env.register(TreasuryContract, (members.clone(), 2_u32));
    (env, members, user, token, contract_id)
}

#[test]
fn withdrawals_execute_after_the_member_threshold_approves() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    StellarAssetClient::new(&env, &token).mint(&user, &1_000);

    client.deposit(&token, &user, &600);
    assert_eq!(client.get_balance(&token), 600);
    assert_eq!(client.get_proposal_count(), 0);

    let proposal_id = client.propose_withdrawal(&members.get(0).unwrap(), &token, &user, &250);
    assert_eq!(client.get_proposal_count(), 1);
    assert_eq!(client.get_balance(&token), 600);
    assert!(!client.get_proposal(&proposal_id).executed);

    assert!(!client.approve_withdrawal(&members.get(1).unwrap(), &proposal_id));
    assert!(!client.get_proposal(&proposal_id).executed);
    assert!(client.execute_withdrawal(&members.get(0).unwrap(), &proposal_id));
    assert_eq!(client.get_balance(&token), 350);
    assert_eq!(TokenClient::new(&env, &token).balance(&user), 650);
    assert!(client.get_proposal(&proposal_id).executed);
}

#[test]
fn rejects_zero_or_negative_amounts() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);

    assert_eq!(
        client.try_deposit(&token, &user, &0),
        Err(Ok(TreasuryError::InvalidAmount))
    );
    assert_eq!(
        client.try_deposit(&token, &user, &-1),
        Err(Ok(TreasuryError::InvalidAmount))
    );
    assert_eq!(
        client.try_propose_withdrawal(&members.get(0).unwrap(), &token, &user, &0),
        Err(Ok(TreasuryError::InvalidAmount))
    );
}

#[test]
fn withdrawal_policy_limits_proposals_and_can_be_updated_by_a_member() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    assert_eq!(client.get_max_withdrawal_amount(), i128::MAX);
    client.set_max_withdrawal_amount(&members.get(0).unwrap(), &100);
    assert_eq!(client.get_max_withdrawal_amount(), 100);
    assert_eq!(
        client.try_propose_withdrawal(&members.get(0).unwrap(), &token, &user, &101),
        Err(Ok(TreasuryError::ExceedsPolicyLimit))
    );
    assert_eq!(client.get_proposal_count(), 0);
    client.propose_withdrawal(&members.get(0).unwrap(), &token, &user, &100);
}

#[test]
fn insufficient_balance_does_not_execute_an_approved_proposal() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);

    let proposal_id = client.propose_withdrawal(&members.get(0).unwrap(), &token, &user, &1);
    assert!(!client.approve_withdrawal(&members.get(1).unwrap(), &proposal_id));
    assert_eq!(client.get_proposal(&proposal_id).approvals.len(), 2);
    assert_eq!(
        client.try_execute_withdrawal(&members.get(0).unwrap(), &proposal_id),
        Err(Ok(TreasuryError::InsufficientBalance))
    );
    assert!(!client.get_proposal(&proposal_id).executed);
}

#[test]
fn non_members_cannot_propose_or_approve_withdrawals() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    let outsider = Address::generate(&env);

    assert_eq!(
        client.try_propose_withdrawal(&outsider, &token, &user, &1),
        Err(Ok(TreasuryError::NotMember))
    );

    let proposal_id = client.propose_withdrawal(&members.get(0).unwrap(), &token, &user, &1);
    assert_eq!(
        client.try_approve_withdrawal(&outsider, &proposal_id),
        Err(Ok(TreasuryError::NotMember))
    );
    let automation_proposal_id = client.propose_automation(
        &members.get(0).unwrap(),
        &token,
        &user,
        &1,
        &10,
        &3600,
    );
    assert_eq!(
        client.try_approve_automation(&outsider, &automation_proposal_id),
        Err(Ok(TreasuryError::NotMember))
    );
}

#[test]
fn members_must_authorize_proposals_and_approvals() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    let proposer = members.get(0).unwrap();
    env.mock_auths(&[]);

    assert!(matches!(
        client.try_propose_withdrawal(&proposer, &token, &user, &1),
        Err(Err(_))
    ));

    env.mock_all_auths();
    let proposal_id = client.propose_withdrawal(&proposer, &token, &user, &1);
    env.mock_auths(&[]);
    assert!(matches!(
        client.try_approve_withdrawal(&members.get(1).unwrap(), &proposal_id),
        Err(Err(_))
    ));
}

#[test]
fn does_not_count_the_same_member_twice() {
    let (env, members, user, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    let proposer = members.get(0).unwrap();
    let proposal_id = client.propose_withdrawal(&proposer, &token, &user, &1);

    assert_eq!(
        client.try_approve_withdrawal(&proposer, &proposal_id),
        Err(Ok(TreasuryError::AlreadyApproved))
    );
}

#[test]
fn exposes_member_set_and_threshold() {
    let (env, members, _user, _token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);

    assert_eq!(client.get_members(), members);
    assert_eq!(client.get_member_count(), 2);
    assert_eq!(client.get_threshold(), 2);
    assert!(client.is_member(&members.get(0).unwrap()));
    assert!(!client.is_member(&Address::generate(&env)));
}

#[test]
fn threshold_one_proposal_can_be_executed_by_a_member() {
    let env = Env::default();
    env.mock_all_auths();
    let member = Address::generate(&env);
    let user = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let token = env
        .register_stellar_asset_contract_v2(token_admin)
        .address();
    let contract_id = env.register(TreasuryContract, (vec![&env, member.clone()], 1_u32));
    let client = TreasuryContractClient::new(&env, &contract_id);
    StellarAssetClient::new(&env, &token).mint(&user, &100);
    client.deposit(&token, &user, &100);

    let proposal_id = client.propose_withdrawal(&member, &token, &user, &40);

    assert!(!client.get_proposal(&proposal_id).executed);
    assert!(client.execute_withdrawal(&member, &proposal_id));
    assert!(client.get_proposal(&proposal_id).executed);
    assert_eq!(client.get_balance(&token), 60);
}

#[test]
fn recurring_automation_executes_with_a_finite_budget_and_can_be_cancelled() {
    let (env, members, recipient, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    StellarAssetClient::new(&env, &token).mint(&contract_id, &250);

    let proposal_id = client.propose_automation(
        &members.get(0).unwrap(),
        &token,
        &recipient,
        &100,
        &250,
        &3600,
    );
    assert_eq!(client.get_automation_count(), 0);
    let pending = client.get_automation_proposal(&proposal_id);
    assert_eq!(pending.approvals.len(), 1);
    assert_eq!(pending.automation_id, None);
    let automation_id = client.approve_automation(&members.get(1).unwrap(), &proposal_id).unwrap();
    assert_eq!(client.get_automation_count(), 1);
    assert_eq!(client.get_automation_count(), 1);
    assert_eq!(
        client.try_execute_automation(&automation_id),
        Err(Ok(TreasuryError::AutomationNotDue))
    );

    env.ledger().with_mut(|ledger| ledger.timestamp += 3600);
    env.mock_auths(&[]);
    assert!(client.execute_automation(&automation_id));
    assert_eq!(client.get_balance(&token), 150);
    assert_eq!(
        client.get_automation(&automation_id).remaining_amount,
        150
    );

    env.ledger().with_mut(|ledger| ledger.timestamp += 3600);
    assert!(client.execute_automation(&automation_id));
    env.ledger().with_mut(|ledger| ledger.timestamp += 3600);
    assert!(client.execute_automation(&automation_id));
    let automation = client.get_automation(&automation_id);
    assert_eq!(automation.remaining_amount, 0);
    assert!(!automation.enabled);
}

#[test]
fn recurring_automation_rechecks_the_withdrawal_policy() {
    let (env, members, recipient, token, contract_id) = setup();
    let client = TreasuryContractClient::new(&env, &contract_id);
    StellarAssetClient::new(&env, &token).mint(&contract_id, &250);

    let proposal_id = client.propose_automation(
        &members.get(0).unwrap(),
        &token,
        &recipient,
        &100,
        &250,
        &3600,
    );
    let automation_id = client.approve_automation(&members.get(1).unwrap(), &proposal_id).unwrap();
    client.set_max_withdrawal_amount(&members.get(0).unwrap(), &50);
    env.ledger().with_mut(|ledger| ledger.timestamp += 3600);

    assert_eq!(
        client.try_execute_automation(&automation_id),
        Err(Ok(TreasuryError::ExceedsPolicyLimit))
    );
    assert_eq!(client.get_automation(&automation_id).remaining_amount, 250);

    client.cancel_automation(&members.get(0).unwrap(), &automation_id);
    assert!(!client.get_automation(&automation_id).enabled);
}

#[test]
#[should_panic(expected = "Error(Contract, #4)")]
fn rejects_a_threshold_above_the_member_count() {
    let env = Env::default();
    env.register(
        TreasuryContract,
        (vec![&env, Address::generate(&env)], 2_u32),
    );
}
