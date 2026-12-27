#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token::TokenClient,
    Address, Env, Vec,
};

const DAY_IN_LEDGERS: u32 = 17_280;
const INSTANCE_BUMP_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
const INSTANCE_BUMP_TO: u32 = 120 * DAY_IN_LEDGERS;

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Member(Address),
    MemberAt(u32),
    MemberCount,
    Threshold,
    ProposalCount,
    Proposal(u32),
    MaxWithdrawalAmount,
    AutomationCount,
    Automation(u32),
    AutomationProposalCount,
    AutomationProposal(u32),
}

#[contracttype]
#[derive(Clone)]
pub struct WithdrawalProposal {
    pub id: u32,
    pub token: Address,
    pub to: Address,
    pub amount: i128,
    pub approvals: Vec<Address>,
    pub executed: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct WithdrawalAutomation {
    pub id: u32,
    pub token: Address,
    pub to: Address,
    pub amount_per_run: i128,
    pub remaining_amount: i128,
    pub interval_seconds: u64,
    pub next_run_at: u64,
    pub enabled: bool,
    pub created_by: Address,
}

#[contracttype]
#[derive(Clone)]
pub struct AutomationProposal {
    pub id: u32,
    pub token: Address,
    pub to: Address,
    pub amount_per_run: i128,
    pub total_amount: i128,
    pub interval_seconds: u64,
    pub approvals: Vec<Address>,
    pub automation_id: Option<u32>,
    pub created_by: Address,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum TreasuryError {
    InvalidAmount = 1,
    InsufficientBalance = 2,
    NoMembers = 3,
    InvalidThreshold = 4,
    DuplicateMember = 5,
    NotMember = 6,
    ProposalNotFound = 7,
    AlreadyApproved = 8,
    AlreadyExecuted = 9,
    NotAllApproved = 10,
    ExceedsPolicyLimit = 11,
    AutomationNotFound = 12,
    AutomationNotDue = 13,
    AutomationDisabled = 14,
}

#[contractevent(topics = ["deposit"], data_format = "single-value")]
pub struct Deposited {
    #[topic]
    pub token: Address,
    #[topic]
    pub from: Address,
    pub amount: i128,
}

#[contractevent(topics = ["withdrawal_proposed"])]
pub struct WithdrawalProposed {
    #[topic]
    pub proposal_id: u32,
    #[topic]
    pub proposer: Address,
    pub token: Address,
    pub to: Address,
    pub amount: i128,
}

#[contractevent(topics = ["withdrawal_approved"])]
pub struct WithdrawalApproved {
    #[topic]
    pub proposal_id: u32,
    #[topic]
    pub member: Address,
    pub approval_count: u32,
    pub executed: bool,
}

#[contractevent(topics = ["withdrawal_executed"])]
pub struct WithdrawalExecuted {
    #[topic]
    pub proposal_id: u32,
    #[topic]
    pub token: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
}

#[contractevent(topics = ["automation_executed"])]
pub struct AutomationExecuted {
    #[topic]
    pub automation_id: u32,
    #[topic]
    pub token: Address,
    #[topic]
    pub to: Address,
    pub amount: i128,
    pub remaining_amount: i128,
}

#[contract]
pub struct TreasuryContract;

#[contractimpl]
impl TreasuryContract {
    fn threshold(env: &Env) -> u32 {
        env.storage().instance().get(&DataKey::Threshold)
            .expect("treasury threshold must be initialized")
    }

    fn activate_automation(env: &Env, proposal: &AutomationProposal) -> u32 {
        let id: u32 = env.storage().instance().get(&DataKey::AutomationCount)
            .expect("automation counter must be initialized");
        let next_id = id.checked_add(1).expect("automation ID overflow");
        let automation = WithdrawalAutomation {
            id,
            token: proposal.token.clone(),
            to: proposal.to.clone(),
            amount_per_run: proposal.amount_per_run,
            remaining_amount: proposal.total_amount,
            interval_seconds: proposal.interval_seconds,
            next_run_at: env.ledger().timestamp().saturating_add(proposal.interval_seconds),
            enabled: true,
            created_by: proposal.created_by.clone(),
        };
        Self::set_automation(env, &automation);
        env.storage().instance().set(&DataKey::AutomationCount, &next_id);
        id
    }

    pub fn __constructor(
        env: Env,
        members: Vec<Address>,
        threshold: u32,
    ) -> Result<(), TreasuryError> {
        if members.is_empty() {
            return Err(TreasuryError::NoMembers);
        }
        if threshold == 0 || threshold > members.len() {
            return Err(TreasuryError::InvalidThreshold);
        }

        let mut member_index = 0_u32;
        for member in members.iter() {
            let key = DataKey::Member(member.clone());
            if env.storage().persistent().has(&key) {
                return Err(TreasuryError::DuplicateMember);
            }
            env.storage().persistent().set(&key, &());
            Self::bump_persistent_ttl(&env, &key);
            let index_key = DataKey::MemberAt(member_index);
            env.storage().persistent().set(&index_key, &member);
            Self::bump_persistent_ttl(&env, &index_key);
            member_index += 1;
        }

        env.storage()
            .instance()
            .set(&DataKey::MemberCount, &members.len());
        env.storage()
            .instance()
            .set(&DataKey::Threshold, &threshold);
        env.storage()
            .instance()
            .set(&DataKey::ProposalCount, &0_u32);
        env.storage()
            .instance()
            .set(&DataKey::MaxWithdrawalAmount, &i128::MAX);
        env.storage().instance().set(&DataKey::AutomationCount, &0_u32);
        env.storage().instance().set(&DataKey::AutomationProposalCount, &0_u32);
        Ok(())
    }

    pub fn get_members(env: Env) -> Vec<Address> {
        Self::bump_instance_ttl(&env);
        let member_count: u32 = env
            .storage()
            .instance()
            .get(&DataKey::MemberCount)
            .expect("treasury members must be initialized");
        let mut members = Vec::new(&env);
        for index in 0..member_count {
            let key = DataKey::MemberAt(index);
            let member: Address = env
                .storage()
                .persistent()
                .get(&key)
                .expect("treasury member index must be initialized");
            Self::bump_persistent_ttl(&env, &key);
            members.push_back(member);
        }
        members
    }

    pub fn get_member_count(env: Env) -> u32 {
        Self::bump_instance_ttl(&env);
        env.storage()
            .instance()
            .get(&DataKey::MemberCount)
            .expect("treasury members must be initialized")
    }

    pub fn get_threshold(env: Env) -> u32 {
        Self::bump_instance_ttl(&env);
        env.storage()
            .instance()
            .get(&DataKey::Threshold)
            .expect("treasury threshold must be initialized")
    }

    pub fn get_proposal_count(env: Env) -> u32 {
        Self::bump_instance_ttl(&env);
        env.storage()
            .instance()
            .get(&DataKey::ProposalCount)
            .expect("proposal counter must be initialized")
    }

    pub fn get_max_withdrawal_amount(env: Env) -> i128 {
        Self::bump_instance_ttl(&env);
        env.storage()
            .instance()
            .get(&DataKey::MaxWithdrawalAmount)
            .expect("withdrawal policy must be initialized")
    }

    pub fn set_max_withdrawal_amount(
        env: Env,
        member: Address,
        amount: i128,
    ) -> Result<(), TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &member)?;
        member.require_auth();
        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }
        env.storage()
            .instance()
            .set(&DataKey::MaxWithdrawalAmount, &amount);
        Ok(())
    }

    pub fn is_member(env: Env, member: Address) -> bool {
        Self::bump_instance_ttl(&env);
        let key = DataKey::Member(member);
        let is_member = env.storage().persistent().has(&key);
        if is_member {
            Self::bump_persistent_ttl(&env, &key);
        }
        is_member
    }

    pub fn add_member(env: Env, proposer: Address, member: Address) -> Result<(), TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &proposer)?;
        proposer.require_auth();

        let member_key = DataKey::Member(member.clone());
        if env.storage().persistent().has(&member_key) {
            return Err(TreasuryError::DuplicateMember);
        }
        let member_count = Self::member_count(&env);
        let index_key = DataKey::MemberAt(member_count);
        env.storage().persistent().set(&member_key, &());
        env.storage().persistent().set(&index_key, &member);
        Self::bump_persistent_ttl(&env, &member_key);
        Self::bump_persistent_ttl(&env, &index_key);
        env.storage()
            .instance()
            .set(&DataKey::MemberCount, &(member_count + 1));
        Ok(())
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

    pub fn propose_withdrawal(
        env: Env,
        proposer: Address,
        token: Address,
        to: Address,
        amount: i128,
    ) -> Result<u32, TreasuryError> {
        Self::bump_instance_ttl(&env);
        if amount <= 0 {
            return Err(TreasuryError::InvalidAmount);
        }
        if amount > Self::max_withdrawal_amount(&env) {
            return Err(TreasuryError::ExceedsPolicyLimit);
        }
        Self::require_member(&env, &proposer)?;
        proposer.require_auth();

        let id: u32 = env
            .storage()
            .instance()
            .get(&DataKey::ProposalCount)
            .expect("proposal counter must be initialized");
        let next_id = id.checked_add(1).expect("proposal ID overflow");
        let proposal = WithdrawalProposal {
            id,
            token: token.clone(),
            to: to.clone(),
            amount,
            approvals: Vec::from_array(&env, [proposer.clone()]),
            executed: false,
        };

        Self::set_proposal(&env, &proposal);
        env.storage()
            .instance()
            .set(&DataKey::ProposalCount, &next_id);
        WithdrawalProposed {
            proposal_id: id,
            proposer,
            token,
            to,
            amount,
        }
        .publish(&env);

        Ok(id)
    }

    pub fn approve_withdrawal(
        env: Env,
        member: Address,
        proposal_id: u32,
    ) -> Result<bool, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &member)?;
        member.require_auth();

        let mut proposal = Self::proposal(&env, proposal_id)?;
        if proposal.executed {
            return Err(TreasuryError::AlreadyExecuted);
        }
        if proposal.approvals.contains(&member) {
            return Err(TreasuryError::AlreadyApproved);
        }

        proposal.approvals.push_back(member.clone());
        let approval_count = proposal.approvals.len();
        let executed = false;
        Self::set_proposal(&env, &proposal);

        WithdrawalApproved {
            proposal_id,
            member,
            approval_count,
            executed,
        }
        .publish(&env);
        Ok(executed)
    }

    pub fn execute_withdrawal(
        env: Env,
        member: Address,
        proposal_id: u32,
    ) -> Result<bool, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &member)?;
        member.require_auth();

        let proposal = Self::proposal(&env, proposal_id)?;
        if proposal.executed {
            return Err(TreasuryError::AlreadyExecuted);
        }
        let threshold: u32 = env
            .storage()
            .instance()
            .get(&DataKey::Threshold)
            .expect("treasury threshold must be initialized");
        if proposal.approvals.len() < threshold {
            return Err(TreasuryError::NotAllApproved);
        }

        Self::execute_withdrawal_inner(&env, &proposal)?;
        Ok(true)
    }

    pub fn get_proposal(env: Env, proposal_id: u32) -> Result<WithdrawalProposal, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::proposal(&env, proposal_id)
    }

    /// Propose a recurring transfer. It activates when the vault threshold approves it.
    pub fn propose_automation(
        env: Env,
        member: Address,
        token: Address,
        to: Address,
        amount_per_run: i128,
        total_amount: i128,
        interval_seconds: u64,
    ) -> Result<u32, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &member)?;
        member.require_auth();
        if amount_per_run <= 0 || total_amount <= 0 || interval_seconds == 0 {
            return Err(TreasuryError::InvalidAmount);
        }
        if amount_per_run > Self::max_withdrawal_amount(&env) {
            return Err(TreasuryError::ExceedsPolicyLimit);
        }
        let id: u32 = env.storage().instance().get(&DataKey::AutomationProposalCount)
            .expect("automation proposal counter must be initialized");
        let next_id = id.checked_add(1).expect("automation ID overflow");
        let mut proposal = AutomationProposal {
            id,
            token,
            to,
            amount_per_run,
            total_amount,
            interval_seconds,
            approvals: Vec::from_array(&env, [member.clone()]),
            automation_id: None,
            created_by: member,
        };
        if proposal.approvals.len() >= Self::threshold(&env) {
            proposal.automation_id = Some(Self::activate_automation(&env, &proposal));
        }
        Self::set_automation_proposal(&env, &proposal);
        env.storage().instance().set(&DataKey::AutomationProposalCount, &next_id);
        Ok(id)
    }

    pub fn approve_automation(
        env: Env,
        member: Address,
        proposal_id: u32,
    ) -> Result<Option<u32>, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &member)?;
        member.require_auth();
        let mut proposal = Self::automation_proposal(&env, proposal_id)?;
        if proposal.automation_id.is_some() {
            return Err(TreasuryError::AlreadyExecuted);
        }
        if proposal.approvals.contains(&member) {
            return Err(TreasuryError::AlreadyApproved);
        }
        proposal.approvals.push_back(member);
        let activated = if proposal.approvals.len() >= Self::threshold(&env) {
            let id = Self::activate_automation(&env, &proposal);
            proposal.automation_id = Some(id);
            Some(id)
        } else {
            None
        };
        Self::set_automation_proposal(&env, &proposal);
        Ok(activated)
    }

    pub fn get_automation_proposal(
        env: Env,
        proposal_id: u32,
    ) -> Result<AutomationProposal, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::automation_proposal(&env, proposal_id)
    }

    pub fn get_automation_proposal_count(env: Env) -> u32 {
        Self::bump_instance_ttl(&env);
        env.storage().instance().get(&DataKey::AutomationProposalCount)
            .expect("automation proposal counter must be initialized")
    }

    pub fn get_automation(env: Env, automation_id: u32) -> Result<WithdrawalAutomation, TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::automation(&env, automation_id)
    }

    pub fn get_automation_count(env: Env) -> u32 {
        Self::bump_instance_ttl(&env);
        env.storage().instance().get(&DataKey::AutomationCount)
            .expect("automation counter must be initialized")
    }

    pub fn is_automation_enabled(env: Env, automation_id: u32) -> bool {
        Self::bump_instance_ttl(&env);
        Self::automation(&env, automation_id)
            .map(|automation| automation.enabled)
            .unwrap_or(false)
    }

    pub fn get_automation_next_run_at(env: Env, automation_id: u32) -> u64 {
        Self::bump_instance_ttl(&env);
        Self::automation(&env, automation_id)
            .map(|automation| automation.next_run_at)
            .unwrap_or(0)
    }

    /// Permissionless keeper entrypoint; the stored grant is the authorization.
    pub fn execute_automation(env: Env, automation_id: u32) -> Result<bool, TreasuryError> {
        Self::bump_instance_ttl(&env);
        let mut automation = Self::automation(&env, automation_id)?;
        if !automation.enabled || automation.remaining_amount <= 0 {
            return Err(TreasuryError::AutomationDisabled);
        }
        if env.ledger().timestamp() < automation.next_run_at {
            return Err(TreasuryError::AutomationNotDue);
        }
        let amount = automation.amount_per_run.min(automation.remaining_amount);
        if amount > Self::max_withdrawal_amount(&env) {
            return Err(TreasuryError::ExceedsPolicyLimit);
        }
        let token_client = TokenClient::new(&env, &automation.token);
        if token_client.balance(&env.current_contract_address()) < amount {
            return Err(TreasuryError::InsufficientBalance);
        }
        token_client.transfer(&env.current_contract_address(), &automation.to, &amount);
        automation.remaining_amount -= amount;
        automation.enabled = automation.remaining_amount > 0;
        automation.next_run_at = env.ledger().timestamp().saturating_add(automation.interval_seconds);
        Self::set_automation(&env, &automation);
        AutomationExecuted {
            automation_id,
            token: automation.token,
            to: automation.to,
            amount,
            remaining_amount: automation.remaining_amount,
        }.publish(&env);
        Ok(true)
    }

    pub fn cancel_automation(env: Env, member: Address, automation_id: u32) -> Result<(), TreasuryError> {
        Self::bump_instance_ttl(&env);
        Self::require_member(&env, &member)?;
        member.require_auth();
        let mut automation = Self::automation(&env, automation_id)?;
        if automation.created_by != member {
            return Err(TreasuryError::NotMember);
        }
        automation.enabled = false;
        Self::set_automation(&env, &automation);
        Ok(())
    }
}

impl TreasuryContract {
    fn max_withdrawal_amount(env: &Env) -> i128 {
        env.storage()
            .instance()
            .get(&DataKey::MaxWithdrawalAmount)
            .expect("withdrawal policy must be initialized")
    }
    fn member_count(env: &Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::MemberCount)
            .expect("treasury members must be initialized")
    }

    fn require_member(env: &Env, member: &Address) -> Result<(), TreasuryError> {
        let key = DataKey::Member(member.clone());
        if !env.storage().persistent().has(&key) {
            return Err(TreasuryError::NotMember);
        }
        Self::bump_persistent_ttl(env, &key);
        Ok(())
    }

    fn proposal(env: &Env, proposal_id: u32) -> Result<WithdrawalProposal, TreasuryError> {
        let key = DataKey::Proposal(proposal_id);
        let proposal = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(TreasuryError::ProposalNotFound)?;
        Self::bump_persistent_ttl(env, &key);
        Ok(proposal)
    }

    fn set_proposal(env: &Env, proposal: &WithdrawalProposal) {
        let key = DataKey::Proposal(proposal.id);
        env.storage().persistent().set(&key, proposal);
        Self::bump_persistent_ttl(env, &key);
    }

    fn automation(env: &Env, automation_id: u32) -> Result<WithdrawalAutomation, TreasuryError> {
        let key = DataKey::Automation(automation_id);
        let automation = env.storage().persistent().get(&key)
            .ok_or(TreasuryError::AutomationNotFound)?;
        Self::bump_persistent_ttl(env, &key);
        Ok(automation)
    }

    fn set_automation(env: &Env, automation: &WithdrawalAutomation) {
        let key = DataKey::Automation(automation.id);
        env.storage().persistent().set(&key, automation);
        Self::bump_persistent_ttl(env, &key);
    }

    fn automation_proposal(env: &Env, proposal_id: u32) -> Result<AutomationProposal, TreasuryError> {
        let key = DataKey::AutomationProposal(proposal_id);
        let proposal = env.storage().persistent().get(&key)
            .ok_or(TreasuryError::AutomationNotFound)?;
        Self::bump_persistent_ttl(env, &key);
        Ok(proposal)
    }

    fn set_automation_proposal(env: &Env, proposal: &AutomationProposal) {
        let key = DataKey::AutomationProposal(proposal.id);
        env.storage().persistent().set(&key, proposal);
        Self::bump_persistent_ttl(env, &key);
    }

    fn execute_withdrawal_inner(
        env: &Env,
        proposal: &WithdrawalProposal,
    ) -> Result<(), TreasuryError> {
        let token_client = TokenClient::new(env, &proposal.token);
        let balance = token_client.balance(&env.current_contract_address());
        if proposal.amount > balance {
            return Err(TreasuryError::InsufficientBalance);
        }

        token_client.transfer(
            &env.current_contract_address(),
            &proposal.to,
            &proposal.amount,
        );
        let mut executed_proposal = proposal.clone();
        executed_proposal.executed = true;
        Self::set_proposal(env, &executed_proposal);
        WithdrawalExecuted {
            proposal_id: proposal.id,
            token: proposal.token.clone(),
            to: proposal.to.clone(),
            amount: proposal.amount,
        }
        .publish(env);
        Ok(())
    }

    fn bump_instance_ttl(env: &Env) {
        env.storage()
            .instance()
            .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_TO);
    }

    fn bump_persistent_ttl(env: &Env, key: &DataKey) {
        env.storage()
            .persistent()
            .extend_ttl(key, INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_TO);
    }
}

#[cfg(test)]
mod test;
