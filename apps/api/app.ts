import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import cookies from "cookie-parser";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { Store, Entry } from "./store.ts";
import { security, email, password, type Mail } from "./security.ts";
const label = z.string().trim().min(2).max(90);
const account = z.object({ email, password });
const fail = (status: number, message: string) => {
  throw Object.assign(new Error(message), { status });
};
export function makeApp(
  db: Store,
  secret: string,
  setup: string,
  secure = true,
  mail?: Mail,
) {
  const app = express();
  if (process.env.RENDER) app.set("trust proxy", 1);
  app.use(
    helmet({
      strictTransportSecurity: secure ? undefined : false,
      contentSecurityPolicy: secure ? undefined : false,
    }),
    cookies(),
    express.json({ limit: "12kb" }),
  );
  app.get("/healthz", async (_, res) => {
    res.sendStatus((await db.ready()) ? 200 : 503);
  });
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (!req.is("application/json") || req.get("X-Trishank") !== "1")
    )
      fail(403, "Invalid request");
    next();
  });
  app.use(
    ["/api/login", "/api/register"],
    rateLimit({ windowMs: 600000, limit: 25 }),
  );
  const cookie = {
    httpOnly: true,
    sameSite: "strict" as const,
    secure,
    path: "/",
  };
  async function create(data: Entry) {
    try {
      await db.add(data);
    } catch (e: any) {
      if (e.code === 11000 || e.errcode === 1555)
        fail(409, "Already registered");
      throw e;
    }
  }
  app.post("/api/register", async (req, res) => {
    const body = account
      .extend({ society: label, setup: z.string() })
      .parse(req.body);
    if (!setup) fail(503, "Registration disabled");
    if (body.setup !== setup) fail(403, "Invalid provisioning code");
    const tenantId = randomUUID();
    await create({
      kind: "admin",
      tenantId,
      key: body.email,
      actor: body.email,
      label: body.society,
      detail: "",
      hash: await bcrypt.hash(body.password, 12),
      created: Date.now(),
    });
    res.status(201).json({ tenantId });
  });
  app.post("/api/login", async (req, res) => {
    const body = account.parse(req.body);
    const [user] = (await db.list({ key: body.email })).filter(
      (x) => x.kind === "admin" || x.kind === "viewer",
    );
    if (
      !user?.hash ||
      user.suspended ||
      !(await bcrypt.compare(body.password, user.hash))
    )
      return fail(401, "Invalid credentials");
    const key = randomUUID();
    await db.add({
      tenantId: user.tenantId,
      kind: "login",
      key,
      actor: user.key,
      label: "Signed in",
      revision: user.revision ?? 0,
      detail: (req.get("user-agent") || "").slice(0, 200),
      created: Date.now(),
    });
    res
      .cookie(
        "session",
        jwt.sign(
          {
            sub: user.key,
            jti: key,
            role: user.kind,
            revision: user.revision ?? 0,
          },
          secret,
          {
            expiresIn: "4h",
          },
        ),
        { ...cookie, maxAge: 14400000 },
      )
      .json({ ok: true });
  });
  const protectedRoutes = security(app, db, secret, mail);
  app.use("/api", async (req, res, next) => {
    let token: jwt.JwtPayload;
    try {
      token = jwt.verify(req.cookies.session, secret, {
        algorithms: ["HS256"],
      }) as jwt.JwtPayload;
    } catch {
      return fail(401, "Sign in required");
    }
    if (
      token.aud ||
      !token.sub ||
      !token.jti ||
      !["admin", "viewer"].includes(token.role)
    )
      return fail(401, "Invalid session");
    const [user] = await db.list({ kind: token.role, key: token.sub });
    if (
      !user ||
      user.suspended ||
      (user.revision ?? 0) !== (token.revision ?? 0) ||
      (await db.list({ kind: "logout", key: "revoked:" + token.jti })).length
    )
      fail(401, "Session expired");
    res.locals = { user, key: "revoked:" + token.jti };
    next();
  });
  protectedRoutes();
  app.post("/api/logout", async (_, res) => {
    const { user, key } = res.locals;
    await create({
      kind: "logout",
      key,
      tenantId: user.tenantId,
      actor: user.key,
      label: "Signed out",
      detail: "",
      created: Date.now(),
    });
    res.clearCookie("session", cookie).json({ ok: true });
  });
  app.get("/api/workspace", async (_, res) => {
    const user: Entry = res.locals.user;
    const entries = await db.list({ tenantId: user.tenantId });
    res.json({
      society: user.label,
      email: user.key,
      role: user.kind,
      grants: user.grants ?? [],
      mail: !!mail,
      items: entries
        .filter(
          (e) => user.kind === "admin" || ["notice", "unit"].includes(e.kind),
        )
        .map(
          ({
            label,
            detail,
            kind,
            created,
            actor,
            grants,
            suspended,
            hash,
          }) => ({
            ...(kind === "viewer"
              ? { grants: grants ?? [], suspended: !!suspended, pending: !hash }
              : {}),
            label,
            detail,
            kind,
            created,
            actor: user.kind === "admin" ? actor : undefined,
          }),
        ),
    });
  });
  app.post("/api/entries", async (req, res) => {
    const user: Entry = res.locals.user;
    if (
      user.kind !== "admin" &&
      !(
        ["unit", "notice"].includes(req.body?.kind) &&
        user.grants?.includes(req.body.kind)
      )
    )
      fail(403, "Administrator required");
    const body = z
      .discriminatedUnion("kind", [
        account.extend({ kind: z.literal("viewer") }),
        z.object({
          kind: z.enum(["unit", "notice"]),
          label,
          detail: z.string().trim().min(1).max(1500),
        }),
      ])
      .parse(req.body);
    const base = {
      tenantId: user.tenantId,
      actor: user.key,
      created: Date.now(),
    };
    if (body.kind === "viewer") {
      if ((await db.list({ key: body.email })).length)
        fail(409, "Email already used");
      await create({
        ...base,
        kind: "viewer",
        key: body.email,
        hash: await bcrypt.hash(body.password, 12),
        label: user.label,
        detail: body.email,
      });
    } else
      await create({
        ...base,
        ...body,
        key:
          body.kind === "unit"
            ? user.tenantId + "/" + body.label.toLowerCase()
            : randomUUID(),
      });
    res.status(201).json({ ok: true });
  });
  app.use(express.static("apps/web/dist"));
  app.use(((err, req, res, next) => {
    const status = err instanceof z.ZodError ? 400 : err.status || 500;
    res.status(status).json({
      error:
        status === 400
          ? "Check the form fields"
          : status === 503 && err.message === "Registration disabled"
            ? "Registration disabled. Ask the service owner to configure SETUP_CODE."
            : status >= 500
              ? "Service unavailable"
              : err.type
                ? "Invalid request"
                : err.message,
    });
  }) as express.ErrorRequestHandler);
  return app;
}
