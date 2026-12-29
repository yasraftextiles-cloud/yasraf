import React, { useState, useImperativeHandle, forwardRef } from "react";
import { table, read, money, useLoad } from "./api";
import "./club.css";
export const Price = forwardRef(function Price(
  { id, retail, onDirty, standalone = false },
  ref,
) {
  const { data, error, reload } = useLoad(async () => {
    const defaults = await read(
      table("plan").select("target,expenses,processing").single(),
    );
    const existing = id
      ? await read(
          table("prices").select("*").eq("product_id", id).maybeSingle(),
        )
      : null;
    return existing || { ...defaults, cost: "", price: "", enabled: false };
  }, id);
  const [patch, set] = useState({}),
    [msg, note] = useState("");
  const q = { ...data, ...patch };
  function change(key, value) {
    onDirty?.();
    set((prev) => ({ ...prev, [key]: value, confirmed: false }));
    note("");
  }
  const cost = +q.cost + +q.expenses + +q.processing,
    suggested = cost + +q.target;
  const manual = +q.price !== suggested;
  function prepare() {
    if (!Object.keys(patch).length && !standalone) return null;
    if (
      !data ||
      !q.cost ||
      !q.price ||
      ["cost", "expenses", "processing", "target", "price"].some(
        (k) => q[k] === "" || !Number.isSafeInteger(+q[k]) || +q[k] < 0,
      ) ||
      +q.cost <= 0 ||
      +q.price <= 0 ||
      !Number(retail) ||
      +q.price >= +retail
    )
      throw Error(
        "Check club costs and enter a positive whole member price below retail.",
      );
    if (
      manual &&
      !window.confirm(
        "Override the suggestion? Member contribution will be " +
          money(+q.price - cost) +
          " per unit.",
      )
    )
      throw Error("Override cancelled.");
    if (!standalone) return { ...q, confirmed: manual };
    return async (product_id) => {
      if (!product_id) throw Error("Missing product ID");
      await read(
        table("prices")
          .upsert({
            ...q,
            product_id,
            confirmed: manual,
            updated_at: new Date().toISOString(),
          })
          .select()
          .single(),
      );
    };
  }
  useImperativeHandle(ref, () => ({ prepare }));
  return (
    <div className="ypc compact">
      <section>
        <h3>Private Club pricing</h3>
        {!data ? (
          error ? (
            <>
              <p role="alert">{error}</p>
              <button type="button" onClick={reload}>
                Retry
              </button>
            </>
          ) : (
            "Loading…"
          )
        ) : (
          <>
            <label>
              <input
                type="checkbox"
                checked={q.enabled}
                onChange={(e) => change("enabled", e.target.checked)}
              />
              Offer member pricing
            </label>
            <p>
              Retail {money(retail)} · One price cap per suit. A cheaper package
              or variant keeps its lower price. Use the highest applicable unit
              cost.
            </p>
            <div className="cols">
              {Object.entries({
                cost: "Product cost",
                expenses: "Variable expenses",
                processing: "Processing cost",
                target: "Minimum contribution",
                price: "Member price",
              }).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={q[k]}
                    onChange={(e) => change(k, e.target.value)}
                  />
                </label>
              ))}
            </div>
            {!!+q.cost && (
              <>
                <button
                  type="button"
                  onClick={() => change("price", suggested)}
                >
                  Use suggestion · {money(suggested)}
                </button>
                <p>
                  Retail contribution {money(retail - cost)} · Gross profit{" "}
                  {money(retail - q.cost)}
                </p>
                {!!+q.price && (
                  <>
                    <p>
                      Member gross profit {money(q.price - q.cost)} ·
                      Contribution {money(q.price - cost)} · Margin{" "}
                      {(((q.price - cost) * 100) / q.price).toFixed(1)}% ·
                      Saving {money(retail - q.price)}
                    </p>
                    {q.price < suggested && (
                      <p role="alert">
                        Below minimum contribution. Review before overriding.
                      </p>
                    )}
                  </>
                )}
              </>
            )}
            {standalone && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await prepare()(id);
                    note("Pricing saved.");
                  } catch (e) {
                    note(e.message);
                  }
                }}
              >
                Save pricing
              </button>
            )}
            <p role="status">{msg}</p>
          </>
        )}
      </section>
    </div>
  );
});
