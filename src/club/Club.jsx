import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { money, date, read, rpc, table, useLoad, receipt } from "./api";
import "./club.css";
const join = "/private-club/payment",
  account = "/account/membership";
function Landing({ plan: p, member }) {
  return (
    <>
      <section className="card">
        <small>Yasraf Textiles · Membership</small>
        <h1>YASRAF PRIVATE CLUB</h1>
        <p>Member prices, even when you choose just one suit.</p>
        <h2>
          {money(p.fee)}{" "}
          <span style={{ fontSize: 16 }}>
            {" "}
            / {p.days === 365 ? "year" : p.days + " days"}
          </span>
        </h2>
        {member ? (
          <a className="cta" href={account}>
            My Membership
          </a>
        ) : p.enabled ? (
          <a className="cta" href={join}>
            Become a Member
          </a>
        ) : (
          <p>Applications are currently closed.</p>
        )}
      </section>
      <div className="cols">
        <article>
          <small>01 · Your wardrobe</small>
          <h3>One suit is enough</h3>Shop eligible designs at member prices with
          no minimum quantity.
        </article>
        <article>
          <small>02 · Your account</small>
          <h3>Automatic pricing</h3>Sign in to see your price. Your orders and
          savings stay together in My Membership.
        </article>
      </div>
      <section>
        <h2>How it works</h2>
        <p>1. Sign in or create your account.</p>
        <p>2. Transfer {money(p.fee)} and submit your receipt.</p>
        <p>
          3. After approval, sign in to shop at member prices for {p.days} days.
        </p>
      </section>
      <section>
        <small>Illustrative pricing only</small>
        <h2>One suit, two prices</h2>
        <div className="cols">
          <span>Retail · PKR 4,799</span>
          <strong>Club · PKR 3,899</strong>
          <span>You save PKR 900</span>
        </div>
        <p>Prices vary by article. Your membership fee is separate.</p>
      </section>
      <h2>Frequently asked questions</h2>
      <details>
        <summary>When can I start shopping?</summary>After an administrator
        verifies your transfer. Track your application in My Membership.
      </details>
      <details>
        <summary>Does every design qualify?</summary>Only selected designs
        qualify. If the regular package price is lower, you keep that price.
      </details>
      <details>
        <summary>Will I be charged again?</summary>No automatic payments.{" "}
        {p.renewals
          ? "Request renewal in your account from " +
            p.renew_days +
            " days before expiry. Remaining time carries over."
          : "Renewals are currently paused."}
      </details>
      <h2>Membership terms</h2>
      <p style={{ whiteSpace: "pre-line" }}>{p.terms}</p>
    </>
  );
}
function Pay({ user, profile, p, reload }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, copy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const fields = new FormData(e.currentTarget),
        file = fields.get("file"),
        ext = await receipt(file);
      await rpc("submit", {});
      const path = user.id + "/" + crypto.randomUUID() + "." + ext;
      await read(
        supabase.storage
          .from("club-proofs")
          .upload(path, file, { upsert: false, contentType: file.type }),
      );
      await rpc("submit", {
        proof_path: path,
        payment_date: fields.get("paid"),
        reference_no: fields.get("ref"),
        expected_fee: p.fee,
        expected_days: p.days,
      });
      reload();
    } catch (err) {
      setError(
        err.message +
          " Check My Membership before retrying. Do not transfer twice.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1>Bank transfer</h1>
      <section className="card">
        <small>
          {p.bank} · {p.holder}
        </small>
        <h2>{p.account}</h2>
        <button
          className="cta"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(p.account);
              copy(true);
            } catch {
              setError("Select and copy the account number manually.");
            }
          }}
        >
          {copied ? "Copied" : "Copy Account Number"}
        </button>
        <h3>
          Transfer {money(p.fee)} for {p.days} days
        </h3>
      </section>
      <p>
        Save your receipt after transferring. Upload it below and wait for
        manual verification before shopping at club prices.
      </p>
      <form onSubmit={submit}>
        <section>
          <div className="cols">
            <label>
              Customer name
              <input
                readOnly
                value={
                  profile?.full_name ||
                  user.user_metadata?.full_name ||
                  user.email ||
                  user.phone
                }
              />
            </label>
            <label>
              Registered email or phone
              <input readOnly value={user.email || user.phone} />
            </label>
          </div>
          <div className="cols">
            <label>
              Transaction reference (optional)
              <input name="ref" maxLength={120} />
            </label>
            <label>
              Payment date
              <input
                type="date"
                name="paid"
                required
                max={new Date().toLocaleDateString("sv-SE", {
                  timeZone: "Asia/Karachi",
                })}
              />
            </label>
          </div>
          <label>
            Payment receipt · JPG, PNG or PDF up to 5 MB
            <input
              name="file"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              required
            />
          </label>
          <p>{p.terms}</p>
          <label>
            <input type="checkbox" required />I accept the membership terms.
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy}>
            {busy ? "Submitting…" : "Submit Payment"}
          </button>{" "}
          <a href={account}>My Membership</a>
        </section>
      </form>
    </>
  );
}
export default function Club({ user, profile, path }) {
  const { data, error, reload } = useLoad(async () => {
    const plan = await rpc("info");
    if (!user) return { plan };
    const [s, m, payments, events] = await Promise.all([
      rpc("status"),
      read(table("members").select("*").eq("user_id", user.id).maybeSingle()),
      ...["payments", "events"].map((t) =>
        read(
          table(t)
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false }),
        ),
      ),
    ]);
    return { plan, s, m, payments, events };
  }, [user?.id, path].join("/"));
  if (!data)
    return (
      <div className="ypc">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={reload}>Retry</button>
          </>
        ) : (
          "Loading membership…"
        )}
      </div>
    );
  const { plan: p, s, m, payments, events } = data;
  const pending = payments?.[0]?.status === "under_review";
  const eligible =
    p.enabled && !m?.suspended && !pending && (!m?.code || s.renew);
  return (
    <div className="ypc">
      {path === "/private-club" ? (
        <Landing plan={p} member={m} />
      ) : !user ? (
        <section>
          <h2>Join with your Yasraf account</h2>
          <p>Sign in to continue with your membership.</p>
          <a className="cta" href="/login?continue=club">
            Sign in
          </a>{" "}
          <a href="/register?continue=club">Create account</a>
        </section>
      ) : path === join && eligible ? (
        <Pay user={user} profile={profile} p={p} reload={reload} />
      ) : (
        <>
          <a href="/account">← My Account</a>
          <h2>My Membership</h2>
          {pending && (
            <section role="status">
              <h3>Your payment is under review.</h3>We’ll post the decision
              here. <button onClick={reload}>Refresh status</button>
            </section>
          )}
          <section className="card">
            <small>Yasraf Private Club · {s.state}</small>
            <h2>
              {profile?.full_name ||
                user.user_metadata?.full_name ||
                user.email ||
                user.phone}
            </h2>
            <p>{m?.code || "Awaiting activation"}</p>
            <div className="cols">
              <span>Activated · {date(m?.starts)}</span>
              <span>Expires · {date(m?.expires)}</span>
              <span>{s.days} days remaining</span>
            </div>
            {eligible && (
              <a href={join} className="cta">
                {payments[0]?.status === "rejected"
                  ? "Resubmit payment"
                  : m?.code
                    ? "Renew Membership"
                    : "Become a Member"}
              </a>
            )}
          </section>
          {m?.expires && s.days <= 30 && (
            <p role="status">
              {s.days
                ? "Your membership expires soon."
                : "Your membership has expired."}{" "}
              {date(m.expires)}
            </p>
          )}
          {!p.enabled && <p>Applications and renewals are paused.</p>}
          <h2>Notifications</h2>
          {events.length
            ? events.slice(0, 8).map((e) => (
                <p key={e.id}>
                  {date(e.created_at)} · {e.message}
                </p>
              ))
            : "No updates yet."}
          <section>
            <small>{s.orders.length} member orders · Total savings</small>
            <h2>{money(s.orders.reduce((n, o) => n + Number(o.saved), 0))}</h2>
            {s.orders.map((o) => (
              <p className="row" key={o.order}>
                {date(o.date)} · {o.order} · {money(o.amount)} · Saved{" "}
                {money(o.saved)}
              </p>
            ))}
          </section>
          <h2>Payment history</h2>
          {payments.length
            ? payments.map((r) => (
                <p key={r.id} className="row">
                  {date(r.paid_on)} · {money(r.fee)} ·{" "}
                  {r.status.replace("_", " ")} {r.reason}
                </p>
              ))
            : "No payments yet."}
        </>
      )}
    </div>
  );
}
