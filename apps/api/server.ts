import { delivery } from "./security.ts";
import { makeApp } from "./app.ts";
import { connect } from "./store.ts";
import { config, diagnose } from "./startup.ts";
import { mkdirSync } from "node:fs";
const local =
  process.argv.includes("--local") &&
  !process.env.RENDER &&
  process.env.NODE_ENV !== "production";
async function start() {
  const { secret, setup, uri } = config(process.env, local);
  if (local) mkdirSync(".data", { recursive: true });
  const db = await connect(uri, local ? ".data/local.sqlite" : undefined);
  const port = Number(process.env.PORT || 3000);
  makeApp(db, secret, setup, !local, delivery(local)).listen(
    port,
    local ? "127.0.0.1" : "0.0.0.0",
    () => console.log("Trishank listening on", port),
  );
}
start().catch((err) => {
  console.error("Startup failed.", diagnose(err));
  process.exit(1);
});
