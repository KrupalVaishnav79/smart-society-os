import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
export async function api(route: string, body?: object) {
  const r = await fetch(
    "/api/" + route,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Trishank": "1" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (r.status === 401 && route === "workspace") return null;
  if (r.status === 429)
    throw Error("Too many attempts. Please try again in 10 minutes.");
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("Service unavailable. Please retry.");
  const data = await r.json();
  if (!r.ok) throw Error(data.error);
  return data;
}
function useAction() {
  const [status, set] = useState(""),
    [busy, wait] = useState(false);
  const run = async (fn: () => Promise<string>) => {
    wait(true);
    set("");
    try {
      set(await fn());
    } catch (err) {
      set((err as Error).message);
    } finally {
      wait(false);
    }
  };
  return { run, busy, message: <p role="status">{status}</p> };
}
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
export function Recovery({
  close,
  mode,
}: {
  close: () => void;
  mode: "recover" | "redeem";
}) {
  const { busy, message, run } = useAction();
  return (
    <form
      onSubmit={(e) => {
        const fields = values(e);
        void run(async () => {
          await api(mode, fields);
          return mode === "recover"
            ? "If your account has a verified email, check your inbox for a code."
            : "Code accepted. Return to sign in.";
        });
      }}
    >
      <h2>{mode === "recover" ? "Reset password" : "Use email code"}</h2>
      {mode === "recover" ? (
        <label>
          Verified email
          <input required type="email" name="email" />
        </label>
      ) : (
        <>
          <label>
            One-time code
            <textarea required name="code" autoComplete="one-time-code" />
          </label>
          <label>
            New password
            <input
              name="password"
              type="password"
              placeholder="At least 12 characters"
              minLength={12}
              autoComplete="new-password"
            />
          </label>
          <p>
            Set a password for invitations and resets. Leave blank for email
            verification.
          </p>
        </>
      )}
      {message}
      <button disabled={busy}>
        {mode === "recover" ? "Send recovery email" : "Confirm code"}
      </button>
      <button type="button" className="link" onClick={close}>
        Back to sign in
      </button>
    </form>
  );
}
type Device = {
  id: string;
  device: string;
  when: number;
  current: boolean;
  active: boolean;
};
export function Security({ email }: { email: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["security", email],
    queryFn: () => api("security"),
    retry: false,
    gcTime: 0,
  });
  const { busy, message, run } = useAction();
  if (!data)
    return <article>{error ? error.message : "Loading sessions…"}</article>;
  return (
    <>
      <h2>Account security</h2>
      {message}
      <div className="content">
        <div>
          <article>
            <small>
              {data.verified ? "Email verified" : "Email unverified"}
            </small>
            <h3>{email}</h3>
            {!data.verified &&
              (data.mail ? (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("security", { action: "verify" });
                      return "Check your inbox. Sign out and choose Use email code.";
                    })
                  }
                >
                  Send verification code
                </button>
              ) : (
                <p>Email delivery is not configured.</p>
              ))}
          </article>
          <form
            onSubmit={(e) => {
              const fields = values(e);
              void run(async () => {
                await api("security", { action: "password", ...fields });
                location.reload();
                return "Sign in again.";
              });
            }}
          >
            <h3>Change password</h3>
            <label>
              Current password
              <input
                type="password"
                required
                name="current"
                autoComplete="current-password"
              />
            </label>
            <label>
              New password
              <input
                type="password"
                required
                minLength={12}
                name="password"
                autoComplete="new-password"
              />
            </label>
            <button disabled={busy}>Change and sign out everywhere</button>
          </form>
        </div>
        <div>
          <h3>Recent sign-ins</h3>
          {data.history.map((s: Device) => (
            <article key={s.id}>
              <small>
                {s.current ? "This session" : s.active ? "Active" : "Ended"}
              </small>
              <h3>{new Date(s.when).toLocaleString("en-IN")}</h3>
              <details>
                <summary>Device details</summary>
                {s.device || "Unknown device"}
              </details>
              {s.active && !s.current && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("security", { action: "revoke", id: s.id });
                      await refetch();
                      return "Session ended.";
                    })
                  }
                >
                  End session
                </button>
              )}
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
export function Access({
  member,
  refresh,
}: {
  member: {
    detail: string;
    grants?: string[];
    suspended?: boolean;
    pending?: boolean;
  };
  refresh: () => Promise<unknown>;
}) {
  const { busy, message, run } = useAction();
  return (
    <details>
      <summary>
        {member.suspended
          ? "Suspended"
          : member.pending
            ? "Invitation pending"
            : "Active"}{" "}
        · Manage access
      </summary>
      <form
        onSubmit={(e) => {
          const fields = values(e);
          void run(async () => {
            await api("security", {
              action: "access",
              email: member.detail,
              suspended: !!fields.suspended,
              grants: ["unit", "notice"].filter((k) => fields[k]),
            });
            await refresh();
            return "Permissions updated. Existing sessions ended.";
          });
        }}
      >
        {["unit", "notice"].map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              name={k}
              defaultChecked={member.grants?.includes(k)}
            />{" "}
            {k === "unit" ? "Add units" : "Publish notices"}
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            name="suspended"
            defaultChecked={member.suspended}
          />{" "}
          Suspend sign-in
        </label>
        <button disabled={busy}>Save permissions</button>
        {member.pending && !member.suspended && (
          <button
            disabled={busy}
            type="button"
            className="link"
            onClick={() =>
              run(async () => {
                await api("security", {
                  action: "invite",
                  email: member.detail,
                });
                return "Invitation sent.";
              })
            }
          >
            Resend invitation
          </button>
        )}
        {message}
      </form>
    </details>
  );
}
