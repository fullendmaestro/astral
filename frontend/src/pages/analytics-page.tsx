import { Link } from "react-router-dom"
import { BarChart3 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function AnalyticsPage() {
  return (
    <section className="flex w-full flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Treasury activity and asset flow reporting.
        </p>
      </div>
      <Card className="mx-auto w-full max-w-3xl">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex size-11 items-center justify-center rounded-full bg-muted">
            <BarChart3 className="size-5 text-muted-foreground" />
          </div>
          <CardTitle>Activity reporting is not available yet</CardTitle>
          <CardDescription className="max-w-lg">
            The current backend stores vault registration metadata only. It does
            not yet index deposit, withdrawal, or historical balance events, so
            this page does not show estimated or placeholder figures.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center pb-6">
          <Button variant="outline" render={<Link to="/vault" />}>
            Return to vaults
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}

export default AnalyticsPage
