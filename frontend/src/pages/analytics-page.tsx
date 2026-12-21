import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const MOCK_METRICS = [
  { label: "30d Inflows", value: "+48,200 XLM", note: "Dummy figure" },
  { label: "30d Outflows", value: "-19,750 XLM", note: "Dummy figure" },
  { label: "Net Flow", value: "+28,450 XLM", note: "Dummy figure" },
]

const MOCK_EVENTS = [
  {
    id: "EVT-104",
    action: "Inbound deposit to Reserve Vault",
    amount: "+12,000 XLM",
    time: "2 hours ago",
  },
  {
    id: "EVT-103",
    action: "Grant disbursement executed",
    amount: "-4,500 XLM",
    time: "Yesterday",
  },
  {
    id: "EVT-102",
    action: "Quorum policy snapshot recorded",
    amount: "Audit log",
    time: "3 days ago",
  },
]

export function AnalyticsPage() {
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {MOCK_METRICS.map((metric) => (
          <Card key={metric.label} className="gap-1">
            <CardHeader>
              <CardDescription className="text-xs font-medium">
                {metric.label}
              </CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {metric.value}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{metric.note}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold">Audit Activity</h2>
        </div>
        <ul className="divide-y divide-border">
          {MOCK_EVENTS.map((event) => (
            <li
              key={event.id}
              className="flex flex-col justify-between gap-1 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div>
                <p className="text-sm font-medium">{event.action}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {event.id} · {event.time}
                </p>
              </div>
              <span className="font-mono text-xs font-medium text-foreground tabular-nums">
                {event.amount}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default AnalyticsPage
