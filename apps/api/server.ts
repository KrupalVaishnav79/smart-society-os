import { makeApp } from "./app.ts";
import { connect } from "./store.ts";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
const local =
  process.argv.includes("--local") &&
  !process.env.RENDER &&
  process.env.NODE_ENV !== "production";
async function start() {
  const secret = local ? randomUUID() : process.env.JWT_SECRET;
  const setup = local ? "local-development" : process.env.SETUP_CODE;
  if (!secret || secret.length < 32 || !setup || setup.length < 16)
    throw Error();
  if (local) mkdirSync(".data", { recursive: true });
  const db = await connect(
    local ? undefined : process.env.MONGODB_URI,
    local ? ".data/local.sqlite" : undefined,
  );
  const port = Number(process.env.PORT || 3000);
  makeApp(db, secret, setup, !local).listen(
    port,
    local ? "127.0.0.1" : "0.0.0.0",
    () => console.log("Trishank listening on", port),
  );
}
start().catch(() => {
  console.error(
    "Startup failed. Check JWT_SECRET, SETUP_CODE, MONGODB_URI, DNS and Atlas access.",
  );
  process.exit(1);
});
