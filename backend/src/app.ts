import cors from "cors";
import express from "express";
import { vaultRouter } from "./routes/vaults.ts";
import { automationRouter } from "./routes/automations.ts";

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  }),
);
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use("/api/vaults", vaultRouter);
app.use("/api/automations", automationRouter);

app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error("[api] request failed", error);
    response.status(500).json({ error: "The request could not be completed." });
  },
);

export default app;
