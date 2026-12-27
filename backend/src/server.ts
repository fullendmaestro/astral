import "dotenv/config";
import app from "./app.ts";
import { getSupabaseConfig } from "./config.ts";
import { getSupabaseClient } from "./lib/supabase.ts";
import { startAutomationKeeper } from "./lib/automation-keeper.ts";

getSupabaseConfig();
getSupabaseClient();

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`Astral backend listening on port ${port}`);
  startAutomationKeeper();
});
