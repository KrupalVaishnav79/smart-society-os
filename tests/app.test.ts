import { expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { makeApp } from "../apps/api/app.ts";
import { connect } from "../apps/api/store.ts";
const setup = randomUUID(),
  password = randomUUID();
const app = makeApp(
  await connect(undefined, ":memory:"),
  randomUUID(),
  setup,
  false,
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
