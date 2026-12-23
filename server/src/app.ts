import express from "express";
import type { Health } from "@chess-hub/shared";
import type { Db } from "./db/connect.ts";
import { databaseVersion } from "./db/migrate.ts";

/** Builds the server without starting it, so tests can use it directly. */
export function createApp(db: Db) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());

  app.get("/api/health", (_request, response) => {
    const health: Health = { status: "ok", databaseVersion: databaseVersion(db) };
    response.json(health);
  });

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "No such address" });
  });

  return app;
}
