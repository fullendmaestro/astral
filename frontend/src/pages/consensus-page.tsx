const MOCK_PROPOSALS = [
  {
    id: "PROP-014",
    title: "Allocate 15,000 XLM to Q1 Developer Grants",
    approvals: "2 / 3",
    status: "Pending",
  },
  {
    id: "PROP-013",
    title: "Add treasurer signer key to Operations Vault",
    approvals: "3 / 3",
    status: "Approved",
  },
  {
    id: "PROP-012",
    title: "Rebalance reserve allocation threshold to 25%",
    approvals: "1 / 3",
    status: "In review",
  },
]

export function ConsensusPage() {
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold">Recent Proposals</h2>
        </div>
        <ul className="divide-y divide-border">
          {MOCK_PROPOSALS.map((proposal) => (
            <li
              key={proposal.id}
              className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-mono text-xs text-muted-foreground">
                  {proposal.id}
                </p>
                <p className="mt-0.5 text-sm font-medium">{proposal.title}</p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono text-muted-foreground tabular-nums">
                  {proposal.approvals}
                </span>
                <span className="rounded-full border border-border bg-muted px-2.5 py-1 font-medium text-foreground">
                  {proposal.status}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default ConsensusPage
