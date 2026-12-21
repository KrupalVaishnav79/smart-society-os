import { useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Building2,
  ArrowRight,
  LogOut,
  Layers,
  Megaphone,
  Users,
  History,
} from "lucide-react";
import "./style.css";
const client = new QueryClient();
import { api, Security, Recovery, Access } from "./security.tsx";
import { ShieldCheck } from "lucide-react";
const pages = {
  unit: ["Units", Layers],
  notice: ["Notices", Megaphone],
  viewer: ["Members", Users],
  security: ["Security", ShieldCheck],
  audit: ["Activity", History],
} as const;
type Page = keyof typeof pages;
type Item = {
  label: string;
  detail: string;
  kind: string;
  actor: string;
  created: number;
};
function App() {
  const {
    data: w,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ["workspace"],
    queryFn: () => api("workspace"),
    retry: false,
  });
  const [signup, setSignup] = useState(false),
    [page, setPage] = useState<Page>("unit"),
    [search, filter] = useState(""),
    [msg, set] = useState(""),
    [busy, wait] = useState(false);
  const [mode, choose] = useState<"recover" | "redeem" | null>(null);
  const admin = w?.role === "admin";
  const items: Item[] = w?.items || [];
  const shown = items
    .filter((i) => page === "audit" || i.kind === page)
    .filter((i) =>
      [i.label, i.detail, i.actor, i.kind]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
    );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = Object.fromEntries(new FormData(form));
    wait(true);
    set("");
    try {
      if (w && page === "viewer" && w.mail)
        await api("security", { action: "invite", ...fields });
      else if (w) await api("entries", { kind: page, ...fields });
      else {
        if (signup) await api("register", fields);
        await api("login", { email: fields.email, password: fields.password });
        setSignup(false);
      }
      form.reset();
      filter("");
      await refetch();
    } catch (err) {
      set((err as Error).message);
    } finally {
      wait(false);
    }
  }
  const credentials = (
    <>
      <label>
        Email address
        <input name="email" type="email" required autoComplete="username" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          minLength={12}
          required
          placeholder="At least 12 characters"
          autoComplete={w || signup ? "new-password" : "current-password"}
        />
      </label>
    </>
  );
  const brand = (
    <div className="brand">
      <Building2 size={36} />
      <div>
        TRISHANK<small>Smart Living 360</small>
      </div>
    </div>
  );
  if (isPending) return <main>Connecting…</main>;
  if (error)
    return (
      <main>
        Connection failed. <button onClick={() => refetch()}>Retry</button>
      </main>
    );
  if (!w)
    return (
      <div className="login">
        <aside>
          {brand}
          <div>
            <small>RESIDENTIAL MANAGEMENT</small>
            <h1>
              One home for your <em>community.</em>
            </h1>
            <p>
              Organize society units, share announcements and keep track of who
              has access.
            </p>
          </div>
          <footer>Trishank Consultancy · Gujarat, India</footer>
        </aside>
        <main>
          {mode ? (
            <Recovery mode={mode} close={() => choose(null)} />
          ) : (
            <form onSubmit={submit}>
              <small>SOCIETY PORTAL</small>
              <h2>{signup ? "Register society" : "Welcome back"}</h2>
              {signup && (
                <>
                  <label>
                    Society name
                    <input required name="society" minLength={2} />
                  </label>
                  <label>
                    Provisioning code
                    <input type="password" required name="setup" />
                  </label>
                </>
              )}
              {credentials}
              <strong role="alert">{msg}</strong>
              <button disabled={busy}>
                {signup ? "Create society" : "Sign in"} <ArrowRight size={18} />
              </button>
              <button
                className="link"
                type="button"
                onClick={() => {
                  setSignup(!signup);
                  set("");
                }}
              >
                {signup ? "Back to sign in" : "Register a society"}
              </button>
              {!signup && (
                <div className="actions">
                  <button type="button" onClick={() => choose("recover")}>
                    Forgot password?
                  </button>
                  <button type="button" onClick={() => choose("redeem")}>
                    Use email code
                  </button>
                </div>
              )}
            </form>
          )}
        </main>
      </div>
    );
  return (
    <div className="shell">
      <aside>
        {brand}
        <nav>
          {(Object.keys(pages) as Page[]).map((p) => {
            const [title, Icon] = pages[p];
            return (
              (admin || p === "unit" || p === "notice" || p === "security") && (
                <button
                  key={p}
                  aria-pressed={page === p}
                  onClick={() => {
                    setPage(p);
                    filter("");
                    set("");
                  }}
                >
                  <Icon size={18} />
                  {title}
                </button>
              )
            );
          })}
        </nav>
        <button
          onClick={async () => {
            try {
              await api("logout", {});
              location.reload();
            } catch {
              set("Could not sign out");
            }
          }}
        >
          <LogOut size={18} />
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <div>
            <small>{w.role} workspace</small>
            <h2>{w.society}</h2>
          </div>
          {w.email}
        </header>
        {page === "security" ? (
          <Security email={w.email} />
        ) : (
          <>
            <section>
              {(["unit", "notice"] as const).map((k) => (
                <article key={k}>
                  {pages[k][0]}
                  <b>{items.filter((i) => i.kind === k).length}</b>
                </article>
              ))}
            </section>
            <header>
              <h2>{pages[page][0]}</h2>
              <input
                aria-label="Search"
                type="search"
                placeholder="Search records"
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </header>
            <strong role="alert">{msg}</strong>
            <div className="content">
              <div>
                {shown.length === 0 && (
                  <article>{search ? "No matches" : "No records yet"}</article>
                )}
                {shown.map((i, index) => (
                  <article
                    key={i.created + "-" + i.kind + "-" + i.label + "-" + index}
                  >
                    <small>
                      {new Date(i.created).toLocaleString("en-IN")}{" "}
                      {page === "audit" && " · " + i.kind}
                    </small>
                    <h3>{i.kind === "viewer" ? i.detail : i.label}</h3>
                    {i.kind !== "viewer" && <p>{i.detail}</p>}
                    {page === "audit" && i.actor}
                    {page === "viewer" && admin && (
                      <Access member={i} refresh={refetch} />
                    )}
                  </article>
                ))}
              </div>
              {(admin || w.grants?.includes(page)) && page !== "audit" && (
                <form key={page} onSubmit={submit}>
                  <h3>
                    {page === "viewer"
                      ? w.mail
                        ? "Invite member"
                        : "Add read-only member"
                      : page === "unit"
                        ? "Add unit"
                        : "New notice"}
                  </h3>
                  {page === "viewer" ? (
                    w.mail ? (
                      <label>
                        Member email
                        <input name="email" type="email" required />
                      </label>
                    ) : (
                      credentials
                    )
                  ) : (
                    <>
                      <label>
                        {page === "unit" ? "Tower and unit number" : "Subject"}
                        <input
                          name="label"
                          required
                          minLength={2}
                          maxLength={90}
                        />
                      </label>
                      <label>
                        {page === "unit" ? "Unit type" : "Message"}
                        <textarea name="detail" required maxLength={1500} />
                      </label>
                    </>
                  )}
                  <button disabled={busy}>
                    {page === "notice"
                      ? "Publish"
                      : page === "viewer" && w.mail
                        ? "Send invitation"
                        : "Add record"}
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
