import type { Express } from "express";
import { randomUUID } from "node:crypto";
import { appendFile } from "node:fs/promises";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Store, Entry } from "./store.ts";

export type Mail = (to: string, action: string, code: string) => Promise<void>;
export function delivery(local: boolean): Mail | undefined {
  if (local)
    return async (to, action, code) =>
      appendFile(
        ".data/mail.jsonl",
        JSON.stringify({ to, action, code }) + "\n",
        { mode: 0o600 },
      );
  const { RESEND_API_KEY, MAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !MAIL_FROM) return;
  return async (to, action, code) => {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [to],
        subject: "Trishank Smart Living 360 · " + action,
        text:
          "Open your society portal and choose Use email code. Paste this one-time code within 20 minutes. Never share it. If you did not request this, ignore the email.\n\n" +
          code,
      }),
    });
    if (!result.ok) throw Error("Mail delivery failed");
  };
}
export const email = z.string().trim().toLowerCase().email().max(254);
export const password = z
  .string()
  .min(12)
  .refine((p) => Buffer.byteLength(p) <= 72);
function reject(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}
export function security(app: Express, db: Store, secret: string, mail?: Mail) {
  const audience = "trishank-email";
  const send = async (user: Entry, action: string) => {
    if (!mail) return reject(409, "Email delivery is not configured");
    const code = jwt.sign(
      {
        sub: user.key,
        tenant: user.tenantId,
        revision: user.revision ?? 0,
        action,
      },
      secret,
      { audience, expiresIn: "20m", jwtid: randomUUID() },
    );
    await mail(user.key, action, code);
  };
  async function update(
    user: Entry,
    changes: Parameters<Store["revise"]>[1],
    label: string,
    actor = user.key,
  ) {
    if (!(await db.revise(user, changes)))
      reject(409, "Account changed. Please try again.");
    await db.add({
      tenantId: user.tenantId,
      kind: "security",
      key: randomUUID(),
      created: Date.now(),
      actor,
      label,
      detail: user.key,
    });
  }
  app.use(
    ["/api/recover", "/api/redeem", "/api/security"],
    rateLimit({ windowMs: 600000, limit: 20 }),
  );
  app.post("/api/recover", async (req, res) => {
    if (!mail) return reject(409, "Email delivery is not configured");
    const [user] = await db.list({ key: email.parse(req.body?.email) });
    if (
      user &&
      !user.suspended &&
      ["admin", "viewer"].includes(user.kind) &&
      user.verified
    )
      void send(user, "reset").catch(() =>
        console.warn("Recovery email delivery failed"),
      );
    res.status(202).json({ ok: true });
  });
  app.post("/api/redeem", async (req, res) => {
    const body = z
      .object({
        code: z.string().trim().max(2000),
        password: z.string().optional(),
      })
      .parse(req.body);
    let token: jwt.JwtPayload;
    try {
      token = jwt.verify(body.code, secret, {
        audience,
        algorithms: ["HS256"],
      }) as jwt.JwtPayload;
    } catch {
      return reject(400, "Invalid or expired code");
    }
    const [user] = await db.list({ key: token.sub, tenantId: token.tenant });
    if (!user || user.suspended || (user.revision ?? 0) !== token.revision)
      return reject(409, "Code expired or already used");
    const change =
      token.action === "verify"
        ? {}
        : { hash: await bcrypt.hash(password.parse(body.password), 12) };
    await update(
      user,
      { ...change, verified: true },
      token.action === "verify"
        ? "Email verified"
        : token.action === "invite"
          ? "Invitation accepted"
          : "Password reset",
    );
    res.json({ ok: true });
  });
  return function protectedRoutes() {
    app.get("/api/security", async (_, res) => {
      const u: Entry = res.locals.user;
      const logins = await db.list({
        tenantId: u.tenantId,
        actor: u.key,
        kind: "login",
      });
      const revoked = new Set(
        (
          await db.list({ tenantId: u.tenantId, actor: u.key, kind: "logout" })
        ).map((e) => e.key),
      );
      res.json({
        verified: !!u.verified,
        mail: !!mail,
        history: logins
          .slice(0, 25)
          .map((e) => ({
            id: e.key,
            device: e.detail,
            when: e.created,
            current: "revoked:" + e.key === res.locals.key,
            active:
              e.created + 14400000 > Date.now() &&
              !revoked.has("revoked:" + e.key) &&
              (e.revision ?? 0) === (u.revision ?? 0),
          })),
      });
    });
    app.post("/api/security", async (req, res) => {
      const u: Entry = res.locals.user;
      const body = z
        .discriminatedUnion("action", [
          z.object({ action: z.literal("verify") }),
          z.object({
            action: z.literal("password"),
            current: password,
            password,
          }),
          z.object({ action: z.literal("revoke"), id: z.string().uuid() }),
          z.object({ action: z.literal("invite"), email }),
          z.object({
            action: z.literal("access"),
            email,
            suspended: z.boolean(),
            grants: z.array(z.enum(["unit", "notice"])).max(2),
          }),
        ])
        .parse(req.body);
      if (body.action === "verify") await send(u, "verify");
      else if (body.action === "password") {
        if (!(await bcrypt.compare(body.current, u.hash!)))
          reject(403, "Incorrect password");
        await update(
          u,
          { hash: await bcrypt.hash(body.password, 12) },
          "Password changed",
        );
      } else if (body.action === "revoke") {
        const [login] = await db.list({
          key: body.id,
          tenantId: u.tenantId,
          actor: u.key,
          kind: "login",
        });
        if (!login) reject(404, "Session not found");
        await db.add({
          key: "revoked:" + login.key,
          tenantId: u.tenantId,
          kind: "logout",
          actor: u.key,
          created: Date.now(),
          label: "Session revoked",
          detail: "",
        });
      } else {
        if (u.kind !== "admin") reject(403, "Administrator required");
        let [member] = await db.list({ key: body.email });
        if (body.action === "invite") {
          if (!mail) reject(409, "Email delivery is not configured");
          if (!member) {
            member = {
              key: body.email,
              tenantId: u.tenantId,
              actor: u.key,
              kind: "viewer",
              created: Date.now(),
              label: u.label,
              detail: body.email,
            };
            await db.add(member);
          }
          if (
            member.tenantId !== u.tenantId ||
            member.kind !== "viewer" ||
            member.suspended ||
            member.hash
          )
            reject(409, "Cannot invite this account");
          await send(member, "invite");
        } else {
          if (
            !member ||
            member.kind !== "viewer" ||
            member.tenantId !== u.tenantId
          )
            reject(404, "Member not found");
          await update(
            member,
            { suspended: body.suspended, grants: body.grants },
            body.suspended ? "Member suspended" : "Member access updated",
            u.key,
          );
        }
      }
      res.json({ ok: true });
    });
  };
}
