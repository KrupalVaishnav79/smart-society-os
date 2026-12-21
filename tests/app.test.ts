import mongoose from "mongoose";
import { afterAll, expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { makeApp } from "../apps/api/app.ts";
import { connect } from "../apps/api/store.ts";
const setup = randomUUID(),
  password = randomUUID();
const port = process.env.TEST_MONGO_PORT;
if (port && !/^\d+$/.test(port)) throw Error("Invalid test port");
const inbox = new Map<string, string>();
afterAll(async () => {
  if (port) await mongoose.disconnect();
});
const app = makeApp(
  await connect(port ? "mongodb://127.0.0.1:" + port : undefined, ":memory:"),
  randomUUID(),
  setup,
  false,
  async (to, action, code) => {
    inbox.set(to + action, code);
  },
);
const post = (path: string, data: object, cookie = "") =>
  request(app)
    .post("/api/" + path)
    .set("X-Trishank", "1")
    .set("Cookie", cookie)
    .send(data);
const view = (cookie: string) =>
  request(app).get("/api/workspace").set("Cookie", cookie);
async function login(email: string) {
  return (await post("login", { email, password }).expect(200)).headers[
    "set-cookie"
  ][0].split(";")[0];
}
async function register(society: string) {
  const email = society + "@example.com";
  await post("register", { email, password, society, setup }).expect(201);
  return login(email);
}
it("protects registration and private reads", async () => {
  await post("register", {
    society: "East",
    email: "a@example.com",
    password,
    setup: "bad",
  }).expect(403);
  await view("").expect(401);
  await request(app).post("/api/login").send({}).expect(403);
});
it("isolates two tenants and protects unique units", async () => {
  const a = await register("north"),
    b = await register("south");
  const unit = {
    kind: "unit",
    label: "B-101",
    detail: "Maisonette",
    tenantId: "forged",
  };
  await post("entries", unit, a).expect(201);
  await post("entries", unit, a).expect(409);
  expect((await view(a)).text).toContain("Maisonette");
  expect((await view(b)).text).not.toContain("Maisonette");
  await post("entries", unit, b).expect(201);
});
it("enforces read only membership, audits and revokes sessions", async () => {
  const a = await register("west"),
    email = "viewer@example.com";
  await post("entries", { kind: "viewer", email, password }, a).expect(201);
  const b = await login(email);
  const notice = { kind: "notice", label: "Water", detail: "Restored" };
  await post("entries", notice, b).expect(403);
  await post("entries", notice, a).expect(201);
  const result = await view(b);
  expect(result.body.items).toHaveLength(1);
  expect(result.text).toContain("Restored");
  expect(result.text).not.toContain("actor");
  await post("logout", {}, b).expect(200);
  await view(b).expect(401);
  const audit = await view(a);
  expect(audit.text).toContain("Signed out");
  expect(audit.text).not.toContain("hash");
});
it("scopes invitations and grants, rejects reused codes and suspended sessions", async () => {
  const admin = await register("central"),
    email = "owner@example.com";
  const invite = { action: "invite", email };
  await post("security", invite, admin).expect(200);
  const code = inbox.get(email + "invite");
  await view("session=" + code).expect(401);
  await post("redeem", { code, password }).expect(200);
  await post("redeem", { code, password }).expect(409);
  const member = await login(email);
  const grant = {
    action: "access",
    email,
    suspended: false,
    grants: ["notice"],
  };
  await post("security", grant, member).expect(403);
  await post("security", grant, await register("elsewhere")).expect(404);
  await post("security", grant, admin).expect(200);
  await view(member).expect(401);
  const fresh = await login(email);
  await post(
    "entries",
    { kind: "notice", label: "Gym", detail: "Open" },
    fresh,
  ).expect(201);
  await post(
    "entries",
    { kind: "unit", label: "A1", detail: "Private" },
    fresh,
  ).expect(403);
  await post("security", { ...grant, suspended: true }, admin).expect(200);
  await view(fresh).expect(401);
  await post("login", { email, password }).expect(401);
}, 20000);
it("verifies email, rotates credentials once under contention, and revokes devices", async () => {
  const first = await register("lake"),
    email = "lake@example.com";
  await post("security", { action: "verify" }, first).expect(200);
  await post("redeem", { code: inbox.get(email + "verify") }).expect(200);
  await view(first).expect(401);
  const current = await login(email),
    other = await login(email);
  const { body } = await request(app)
    .get("/api/security")
    .set("Cookie", current)
    .expect(200);
  expect(body.verified).toBe(true);
  const device = body.history.find((h: any) => h.active && !h.current);
  await post("security", { action: "revoke", id: device.id }, current).expect(
    200,
  );
  await view(other).expect(401);
  await post("recover", { email }).expect(202);
  const code = inbox.get(email + "reset"),
    next = randomUUID();
  const results = await Promise.all(
    [1, 2].map(() => post("redeem", { code, password: next })),
  );
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  await view(current).expect(401);
  const response = await post("login", { email, password: next }).expect(200);
  const cookie = response.headers["set-cookie"][0].split(";")[0];
  await post(
    "security",
    { action: "password", current: next, password },
    cookie,
  ).expect(200);
  await view(cookie).expect(401);
}, 25000);
