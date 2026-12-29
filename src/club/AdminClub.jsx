import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { read, table, rpc, money, date, useLoad } from "./api";
import { Price } from "./Price";
import "./club.css";
const path = "/admin/private-club";
function Report({ d, plan }) {
  const gross = d.costs == null ? null : d.revenue - d.costs,
    contribution =
      gross == null || d.expenses == null ? null : gross - d.expenses;
  const percent = (n) => (n == null ? "—" : n + "%");
  return (
    <>
      <div className="cols">
        {Object.entries({
          "Total members": d.members,
          Active: d.active,
          "Pending approvals": d.pending,
          Expired: d.expired,
          "Rejected payments": d.rejected,
          "Expiring in 30 days": d.expiring,
          "Verified fees": money(d.fees),
          "Club expenses": money(plan.overhead),
          "Member orders": d.orders,
          "Member savings": money(d.savings),
          "Delivered merchandise revenue": money(d.revenue),
          "Product costs": money(d.costs),
          "Gross profit": money(gross),
          "Variable costs": money(d.expenses),
          "Estimated contribution": money(contribution),
          "Orders per member": d.members
            ? (d.orders / d.members).toFixed(2)
            : "—",
          "Repeat buyers": percent(d.repeat),
          "Renewal rate": percent(d.renewal_rate),
        }).map(([k, v]) => (
          <article key={k}>
            <small>{k}</small>
            <h3>{v}</h3>
          </article>
        ))}
      </div>
      <p>
        Lifetime figures. Order counts and savings exclude cancelled, returned
        and refunded orders. Revenue and contribution use delivered merchandise
        only, excluding delivery. Incomplete costs are unavailable. Repeat rate
        counts buyers with multiple orders. Renewal rate measures first renewals
        among members whose first term ended.
      </p>
      <p>
        Fees are revenue. Net profit is unavailable without all operating costs.
      </p>
    </>
  );
}
function Settings({ plan, run }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const values = new FormData(e.currentTarget),
          patch = { updated_at: new Date().toISOString() };
        for (const key of values.keys())
          patch[key] =
            typeof plan[key] === "number" || key === "overhead"
              ? values.get(key) === ""
                ? null
                : +values.get(key)
              : values.get(key).trim();
        for (const k of ["enabled", "renewals"]) patch[k] = values.has(k);
        run(() =>
          read(table("plan").update(patch).eq("id", true).select().single()),
        );
      }}
    >
      <section>
        <h3>Membership & payment</h3>
        {["enabled", "renewals"].map((k) => (
          <label key={k}>
            <input name={k} type="checkbox" defaultChecked={plan[k]} />
            {k === "enabled" ? "Accept applications" : "Allow renewal"}
          </label>
        ))}
        <div className="cols">
          {Object.entries({
            fee: "Fee (PKR)",
            days: "Duration in days",
            renew_days: "Early renewal window (days)",
            bank: "Bank",
            holder: "Account title",
            account: "Account number",
            overhead: "Lifetime club expenses (optional)",
            target: "Default minimum contribution",
            expenses: "Default variable expenses",
            processing: "Default processing cost",
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                required={k !== "overhead"}
                name={k}
                defaultValue={plan[k] ?? ""}
                type={
                  ["account", "bank", "holder"].includes(k) ? "text" : "number"
                }
                min={["fee", "days"].includes(k) ? 1 : 0}
              />
            </label>
          ))}
        </div>
        <p>
          Pricing defaults apply to new price rules only. Closing applications
          preserves existing benefits.
        </p>
        <label>
          Terms
          <textarea rows={5} required name="terms" defaultValue={plan.terms} />
        </label>
        <button>Save settings</button>
      </section>
    </form>
  );
}
export default function AdminClub({ products }) {
  const tab = location.pathname.slice(path.length).split("/")[1] || "";
  const [search, filter] = useState(""),
    [state, status] = useState(""),
    [day, when] = useState(""),
    [selected, select] = useState(""),
    [message, note] = useState(""),
    [busy, lock] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const plan = await read(table("plan").select("*").single());
    if (!tab) return { plan, d: await rpc("report") };
    if (["settings", "pricing"].includes(tab)) return { plan };
    const rows = await read(
      table("payments").select("*").order("created_at", { ascending: false }),
    );
    if (tab === "payments") return { plan, rows };
    const members = await read(
      table("members").select("*").order("created_at", { ascending: false }),
    );
    return {
      plan,
      rows: members.map((m) => {
        const r = rows.find((a) => a.user_id === m.user_id);
        return {
          ...m,
          name: r?.name,
          contact: r?.contact,
          status: m.suspended
            ? "suspended"
            : Date.parse(m.expires) > Date.now()
              ? "active"
              : r?.status === "under_review"
                ? "under_review"
                : m.code
                  ? "expired"
                  : r?.status || "pending payment",
        };
      }),
    };
  }, tab);
  async function run(fn, refresh = true) {
    if (busy) return;
    lock(true);
    note("");
    try {
      await fn();
      if (refresh) {
        note("Saved.");
        reload();
      }
    } catch (e) {
      note(e.message);
    } finally {
      lock(false);
    }
  }
  const product = products.find((p) => p.id === selected);
  const rows = data?.rows?.filter(
    (r) =>
      (!day || (r.paid_on || r.created_at).slice(0, 10) === day) &&
      (!state || state === r.status) &&
      [r.name, r.contact, r.ref, r.code, r.user_id]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className="ypc">
      <small>Yasraf · Administration</small>
      <h2>Private Club</h2>
      <nav>
        {["", "members", "payments", "pricing", "settings"].map((t) => (
          <a
            key={t}
            href={path + (t ? "/" + t : "")}
            aria-current={t === tab ? "page" : undefined}
          >
            {t ? t[0].toUpperCase() + t.slice(1) : "Overview"}
          </a>
        ))}
      </nav>
      <p role="status">{busy ? "Saving…" : message}</p>
      {!data ? (
        error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={reload}>Retry</button>
          </>
        ) : (
          "Loading…"
        )
      ) : (
        <>
          {!tab && <Report {...data} />}
          {tab === "settings" && <Settings plan={data.plan} run={run} />}
          {tab === "pricing" && (
            <>
              <label>
                Product
                <select
                  value={selected}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Choose an article</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              {product && (
                <Price
                  key={selected}
                  standalone
                  id={selected}
                  retail={product.price}
                />
              )}
            </>
          )}
          {rows && (
            <>
              <div className="cols">
                <label>
                  Search
                  <input
                    value={search}
                    onChange={(e) => filter(e.target.value)}
                    placeholder="Name, contact, ID or reference"
                  />
                </label>
                <label>
                  Status
                  <select
                    value={state}
                    onChange={(e) => status(e.target.value)}
                  >
                    <option value="">All</option>
                    {[...new Set(data.rows.map((r) => r.status))].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {tab === "payments" ? "Payment" : "Registration"} date
                  <input
                    type="date"
                    value={day}
                    onChange={(e) => when(e.target.value)}
                  />
                </label>
              </div>
              {!rows.length && <p>No matching records.</p>}
              {rows.map((r) => (
                <article key={r.id || r.user_id}>
                  <small>
                    {r.code || r.user_id} · {r.status}
                  </small>
                  <h3>{r.name || "Pending application"}</h3>
                  <p>{r.contact}</p>
                  {tab === "payments" ? (
                    <>
                      <p>
                        {money(r.fee)} · {r.days} days · {date(r.paid_on)} · Ref{" "}
                        {r.ref || "—"} · {r.renewal ? "Renewal" : "New"}
                      </p>
                      <p>{r.reason}</p>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const { signedUrl } = await read(
                              supabase.storage
                                .from("club-proofs")
                                .createSignedUrl(r.proof, 60, {
                                  download: true,
                                }),
                            );
                            const a = document.createElement("a");
                            a.href = signedUrl;
                            a.rel = "noreferrer";
                            a.click();
                          }, false)
                        }
                      >
                        Download private receipt
                      </button>
                      {r.status === "under_review" && (
                        <>
                          <button
                            disabled={busy}
                            onClick={() =>
                              window.confirm(
                                "Verified this transfer on the bank statement and checked for reuse?",
                              ) &&
                              run(() =>
                                rpc("review_payment", {
                                  payment: r.id,
                                  approve: true,
                                }),
                              )
                            }
                          >
                            Approve
                          </button>
                          <button
                            disabled={busy}
                            onClick={() => {
                              const reason_text = window.prompt(
                                "Rejection reason shown to customer",
                              );
                              if (reason_text?.trim())
                                run(() =>
                                  rpc("review_payment", {
                                    payment: r.id,
                                    approve: false,
                                    reason_text,
                                  }),
                                );
                            }}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <p>
                        {date(r.starts)} — {date(r.expires)}
                      </p>
                      <button
                        disabled={busy}
                        onClick={() =>
                          window.confirm("Change membership access?") &&
                          run(() =>
                            rpc("suspend", {
                              member_uid: r.user_id,
                              paused: !r.suspended,
                            }),
                          )
                        }
                      >
                        {r.suspended ? "Restore" : "Suspend"}
                      </button>
                    </>
                  )}
                </article>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
