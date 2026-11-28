// Step 4: Suppliers. Owner: Kash (IDEA.md).
// Prices and lead times come from backend/suppliers.py (Toronto supplier records). Each price is
// tagged published or estimate; estimates stay marked (≈) until a supplier's quote confirms them.
// Outreach: one email per supplier covering everything it makes for us, plus call / text when we
// have a number. The user edits and approves every message before it goes anywhere.
import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, ExternalLink, Mail, MessageSquare, Phone } from "lucide-react";
import { Button, Empty, Segmented } from "../shell/ui.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset } from "../shell/project.js";
import "./suppliers.css";
import { useCountUp } from "../shell/motion.js";

const PLAN_META = {
  best_value: { label: "Best value", why: "Lowest total" },
  safest_timing: { label: "Safest timing", why: "Most days to spare" },
  one_stop: { label: "One-stop shop", why: "Fewest orders to manage" },
};
// Catalog ids the Toronto supplier list covers. Everything else goes straight to quote requests.
const SOURCED = new Set(["tshirt", "tote", "sticker", "mug", "poster"]);
const ITEM_NAME = { tshirt: "T-shirt", tote: "Tote bag", sticker: "Laptop sticker", mug: "Mug", poster: "Poster" };

const money = (n, cents = true) => "$" + Number(n || 0).toLocaleString("en-CA", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const day = (iso) => (iso ? new Date(iso + "T00:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : "");
const longDay = (iso) => (iso ? new Date(iso + "T00:00").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" }) : "[date]");
const colourName = (hex) => GARMENT_COLORS.find((c) => c.hex === hex)?.name || null;
const businessDaysBetween = (a, b) => {
  let n = 0;
  for (let d = new Date(a + "T00:00"); d < new Date(b + "T00:00"); d.setDate(d.getDate() + 1)) {
    const wd = new Date(d.getTime() + 864e5).getDay();
    if (wd && wd < 6) n++;
  }
  return n;
};

function useVendors() {
  const [vendors, setVendors] = useState({});
  useEffect(() => {
    fetch("/api/suppliers/vendors")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setVendors(Object.fromEntries(d.vendors.map((v) => [v.id, v]))))
      .catch(() => {});
  }, []);
  return vendors;
}

function CountMoney({ value, cents = true }) {
  return <>{money(useCountUp(value), cents)}</>;
}

// ---------------------------------------------------------------- message drafts

function itemLine(project, item, qty) {
  const d = project.designs[item.id] || {};
  const bits = [`${qty} × ${item.name}`];
  const c = colourName(d.color);
  if (c) bits.push(c.toLowerCase());
  const area = d.area || item.areas?.[0];
  if (area) bits.push(area === "Full" ? "full print" : `logo on the ${area.toLowerCase()}`);
  return "- " + bits.join(", ");
}

function emailDraft(project, vendorName, lines, neededBy) {
  const o = project.org;
  const org = o.name || "our event";
  return {
    subject: `Quote request: ${org} merch, needed by ${longDay(neededBy)}`,
    body: [
      vendorName ? `Hi ${vendorName} team,` : "Hi there,",
      "",
      `We're organising ${org}, a ${(o.eventType || "event").toLowerCase()} for ${o.headcount || "[headcount]"} people on ${longDay(o.date)}. Could you quote:`,
      "",
      ...lines,
      "",
      `We need everything in hand by ${longDay(neededBy)}${project.suppliers.location ? `, delivered to or picked up in ${project.suppliers.location}` : ""}.`,
      "Please include unit price at this quantity, setup fees, production time and shipping. Our print-ready logo is attached.",
      "",
      "Thanks,",
      `The ${org} team`,
    ].join("\n"),
  };
}

function smsDraft(project, vendorName, count, neededBy) {
  const org = project.org.name || "our event";
  return `Hi ${vendorName}, this is the ${org} team. Could you quote ${count} item${count > 1 ? "s" : ""} of event merch with our logo, needed by ${day(neededBy)}? Happy to send details by email.`;
}

const gmailUrl = (to, subject, body) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
const mailtoUrl = (to, subject, body) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
const telUrl = (phone) => `tel:${phone.replace(/[^\d+]/g, "")}`;
const smsUrl = (phone, text) => `sms:${phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------- step

export default function SuppliersStep({ project, update }) {
  const items = selectedItems(project);
  const s = project.suppliers;
  const vendors = useVendors();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const headcount = Number(project.org.headcount) || 0;
  const qtyOf = (id) => Number(s.qty?.[id]) || headcount;
  const buffer = String(s.buffer || "2");

  const sourced = items.filter((i) => SOURCED.has(i.id));
  const unsourced = items.filter((i) => !SOURCED.has(i.id));
  const result = s.plan || null;
  const plan = result?.plans?.find((p) => p.strategy === s.strategy) || result?.plans?.[0] || null;

  const inputsKey = JSON.stringify([sourced.map((i) => [i.id, qtyOf(i.id)]), project.org.date, project.org.budget, buffer]);
  const setMsg = (key, patch) => update("suppliers", (cur) => ({ ...cur, messages: { ...cur.messages, [key]: { ...cur.messages[key], ...patch } } }));

  async function findSuppliers() {
    setError("");
    if (!project.org.date) return setError("Add the event date in Organisation first.");
    if (!sourced.length) return update("suppliers", { plan: null });
    const body = {
      items: sourced.map((i) => ({ type: i.id, qty: qtyOf(i.id) })),
      event_date: project.org.date,
      buffer_days: Number(buffer),
      allow_rush: true,
    };
    if (String(project.org.budget || "").trim()) body.budget = project.org.budget;
    setBusy(true);
    try {
      const r = await fetch("/api/suppliers/plan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.detail || "The supplier service returned an error.");
      // functional update: keep whatever plan the user (or VoiceOS) picked meanwhile
      update("suppliers", (cur) => ({ ...cur, plan: data, plannedFor: inputsKey, strategy: cur.strategy || "best_value", searchedAt: new Date().toISOString() }));
    } catch (e) {
      setError(e.message === "Failed to fetch" ? "Couldn't reach the supplier service. Is the backend running?" : e.message);
    } finally {
      setBusy(false);
    }
  }

  // After a first search, re-price automatically when quantities, date, budget or buffer change.
  useEffect(() => {
    if (s.plan && s.plannedFor !== inputsKey && !busy) findSuppliers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputsKey]);

  if (!items.length) {
    return (
      <Empty title="Nothing to source yet" action={<a className="vf-btn vf-btn-primary" href="#/flow/ideas">Pick merch ideas</a>}>
        Select merch in step 2 and design it in step 3, then find suppliers here.
      </Empty>
    );
  }

  return (
    <div className="vf-sup">
      <OrderBar {...{ project, update, items, qtyOf, buffer, busy, result, findSuppliers, error, headcount }} />
      {busy && !result && (
        <div className="vf-sup-skeleton" aria-label="Comparing suppliers" role="status">
          <div className="vf-sup-sk-row">{[0, 1, 2].map((i) => <span key={i} className="vf-sk" style={{ height: 96 }} />)}</div>
          <span className="vf-sk" style={{ height: 18, width: "60%" }} />
          <span className="vf-sk" style={{ height: 18, width: "80%" }} />
          <span className="vf-sk" style={{ height: 18, width: "45%" }} />
        </div>
      )}
      {result && <PlanView result={result} plan={plan} project={project} update={update} buffer={buffer} />}
      {(plan || unsourced.length > 0) && (
        <Outreach project={project} plan={plan} unsourced={unsourced} qtyOf={qtyOf} vendors={vendors} setMsg={setMsg} update={update} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- order bar

function OrderBar({ project, update, items, qtyOf, buffer, busy, result, findSuppliers, error, headcount }) {
  const s = project.suppliers;
  const o = project.org;
  return (
    <section className="vf-sup-order" aria-label="What we're ordering">
      <div className="vf-sup-order-items">
        {items.map((i) => (
          <label key={i.id} className="vf-sup-chip">
            <input className="vf-sup-in" type="number" min="1" value={qtyOf(i.id)} aria-label={`${i.name} quantity`}
              onChange={(e) => update("suppliers", (cur) => ({ ...cur, qty: { ...cur.qty, [i.id]: Math.max(1, parseInt(e.target.value, 10) || 1) } }))} />
            <span>{i.name}</span>
            {!SOURCED.has(i.id) && <em>quote only</em>}
          </label>
        ))}
      </div>
      <div className="vf-sup-order-controls">
        <label className="vf-sup-near">
          <span>Near</span>
          <input className="vf-sup-in" value={s.location || ""} onChange={(e) => update("suppliers", { location: e.target.value })} placeholder="Toronto, ON" />
        </label>
        <div className="vf-sup-buffer">
          <span>Buffer</span>
          <Segmented label="Safety buffer" options={[{ id: "1", name: "1 day" }, { id: "2", name: "2 days" }]}
            value={buffer} onChange={(v) => update("suppliers", { buffer: v })} />
        </div>
        <Button variant="primary" onClick={findSuppliers} disabled={busy}>{busy ? "Comparing…" : result ? "Compare again" : "Find suppliers"}</Button>
      </div>
      <p className="vf-sup-context">
        Quantities start at the headcount{headcount ? ` (${headcount})` : ""}. {o.date ? `Event ${longDay(o.date)}` : "No event date yet"}
        {o.budget ? `, ${money(o.budget, false)} budget incl. HST.` : ", no budget set."}
      </p>
      {error && <p className="vf-sup-error" role="alert">{error}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- plans

function PlanView({ result, plan, project, update, buffer }) {
  const budget = Number(project.org.budget) || 0;
  return (
    <section className="vf-sup-plan-view" aria-label="Plans">
      {(result.unfulfillable?.length > 0 || result.over_budget) && (
        <div className="vf-sup-alert" role="alert">
          {result.unfulfillable?.map((u) => (
            <p key={u.item.type}>
              <strong>{ITEM_NAME[u.item.type] || u.item.type} × {u.item.qty}</strong>{" "}
              {u.soonest ? `can't arrive in time. Earliest is ${day(u.soonest.arrival)} via ${u.soonest.vendor}${u.soonest.speed === "rush" ? " (rush)" : ""}.` : "isn't in our Toronto list yet."}
            </p>
          ))}
          {result.over_budget && <p>No plan fits {money(budget, false)}. These are the closest; try fewer items or a later date.</p>}
        </div>
      )}

      {result.plans.length > 0 && (
        <div className="vf-sup-plans" role="tablist" aria-label="Choose a plan"
          style={{ "--n": result.plans.length, "--idx": Math.max(0, result.plans.indexOf(plan)) }}>
          <span className="vf-sup-plan-ind" aria-hidden="true" />
          {result.plans.map((p) => {
            const meta = PLAN_META[p.strategy] || { label: p.label, why: "" };
            const on = p === plan;
            return (
              <button key={p.strategy} type="button" role="tab" aria-selected={on} className={`vf-sup-plan ${on ? "on" : ""}`}
                onClick={() => update("suppliers", { strategy: p.strategy })}>
                <span className="vf-sup-plan-top">{meta.label}{on && <Check size={14} aria-hidden="true" />}</span>
                <span className="vf-sup-plan-total"><CountMoney value={p.summary.total} cents={false} /></span>
                <span className="vf-sup-plan-why">{meta.why}</span>
                <span className="vf-sup-plan-facts">
                  {p.summary.vendor_count} supplier{p.summary.vendor_count === 1 ? "" : "s"} · in hand {day(p.summary.all_arrive_by)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {plan && (
        <div className="vf-sup-body">
          <PlanTable key={plan.strategy + (project.suppliers.searchedAt || "")} plan={plan} />
          <aside className="vf-sup-aside">
            <Receipt plan={plan} budget={budget} />
            <Timeline plan={plan} eventDate={project.org.date} buffer={buffer} />
          </aside>
        </div>
      )}

      {plan && (plan.backups.length > 0 || plan.tier_tips.length > 0) && (
        <div className="vf-sup-extras">
          {plan.backups.length > 0 && (
            <div>
              <h3 className="vf-sup-h">If a supplier falls through</h3>
              <ul className="vf-sup-rows">
                {plan.backups.map((b) => (
                  <li key={b.item_type}>
                    <span>{ITEM_NAME[b.item_type] || b.item_type}</span>
                    <span className="vf-sup-dim">{b.vendor}</span>
                    <span className="vf-sup-num">{b.cost_delta === 0 ? "same price" : `${money(Math.abs(b.cost_delta), false)} ${b.cost_delta > 0 ? "more" : "less"}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.tier_tips.length > 0 && (
            <div>
              <h3 className="vf-sup-h">Price breaks</h3>
              <ul className="vf-sup-tips">{plan.tier_tips.map((t) => <li key={t.item_type + t.vendor}>{t.message.split(":")[0]} <span className="vf-sup-dim">at {t.vendor}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function PlanTable({ plan }) {
  // One group per supplier: that's also one quote request below.
  const groups = [];
  for (const l of plan.lines) {
    let g = groups.find((x) => x.id === l.vendor_id);
    if (!g) groups.push((g = { id: l.vendor_id, name: l.vendor, pickup: l.pickup, lines: [] }));
    g.lines.push(l);
  }
  const anyEstimate = plan.lines.some((l) => l.price_confidence === "estimate");
  return (
    <div className="vf-sup-table-wrap">
      <table className="vf-sup-table">
        <thead>
          <tr><th>Item</th><th className="vf-sup-num">Qty</th><th className="vf-sup-num">Each</th><th className="vf-sup-num">Subtotal</th></tr>
        </thead>
        {groups.map((g) => {
          const orderBy = g.lines.map((l) => l.order_by).sort()[0];
          return (
            <tbody key={g.id}>
              <tr className="vf-sup-group vf-sup-in-row" style={{ "--i": plan.lines.indexOf(g.lines[0]) + groups.indexOf(g) }}>
                <th colSpan={4} scope="rowgroup">
                  <span className="vf-sup-vendor">{g.name}</span>
                  <span className="vf-sup-dim">{g.pickup ? "Pickup" : "Shipped"} · order by <strong>{day(orderBy)}</strong></span>
                </th>
              </tr>
              {g.lines.map((l) => {
                const est = l.price_confidence === "estimate";
                return (
                  <tr key={l.item_type} className="vf-sup-in-row" style={{ "--i": plan.lines.indexOf(l) + groups.indexOf(g) }}>
                    <td>{ITEM_NAME[l.item_type] || l.item_type}{l.speed === "rush" && <span className="vf-sup-rush">rush</span>}</td>
                    <td className="vf-sup-num">{l.qty}</td>
                    <td className="vf-sup-num" title={est ? "Estimate: confirm by quote" : undefined}>{est && <span className="vf-sup-approx">≈</span>}{money(l.unit_price)}</td>
                    <td className="vf-sup-num">{est && <span className="vf-sup-approx">≈</span>}{money(l.subtotal)}</td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
      {anyEstimate && <p className="vf-sup-legend"><span className="vf-sup-approx">≈</span> estimate from public pricing. The supplier's quote confirms it.</p>}
    </div>
  );
}

function Receipt({ plan, budget }) {
  const s = plan.summary;
  const share = budget ? Math.min(1, s.total / budget) : 0;
  return (
    <div className="vf-sup-receipt">
      <dl>
        <dt>Merch</dt><dd>{money(s.merch)}</dd>
        <dt>Shipping</dt><dd>{s.shipping ? money(s.shipping) : "—"}</dd>
        {s.duties > 0 && <><dt>Duties</dt><dd>{money(s.duties)}</dd></>}
        <dt>HST 13%</dt><dd>{money(s.tax)}</dd>
      </dl>
      <div className="vf-sup-total"><span>Total</span><strong><CountMoney value={s.total} /></strong></div>
      {budget > 0 && (
        <div className="vf-sup-budget">
          <div className={`vf-sup-bar ${plan.within_budget ? "" : "over"}`} role="img" aria-label={`${Math.round(share * 100)}% of budget`}>
            <span style={{ width: `${share * 100}%` }} key={Math.round(share * 1000)} />
          </div>
          <p>{plan.within_budget ? `${money(plan.budget_left, false)} left of ${money(budget, false)}` : `${money(-plan.budget_left, false)} over ${money(budget, false)}`}</p>
        </div>
      )}
    </div>
  );
}

function Timeline({ plan, eventDate, buffer }) {
  const firstOrder = plan.lines.map((l) => l.order_by).sort()[0];
  const inHand = plan.summary.all_arrive_by;
  const spare = eventDate ? businessDaysBetween(inHand, eventDate) : null;
  const points = [
    { label: "Last order", date: firstOrder },
    { label: "All in hand", date: inHand },
    { label: "Event", date: eventDate },
  ].filter((p) => p.date);
  return (
    <div className="vf-sup-timeline">
      <ol>
        {points.map((p) => (
          <li key={p.label} style={{ "--i": points.indexOf(p) }}><span className="vf-sup-dot" aria-hidden="true" /><span className="vf-sup-tl-label">{p.label}</span><span className="vf-sup-tl-date">{day(p.date)}</span></li>
        ))}
      </ol>
      {spare != null && (
        <p>{spare} business day{spare === 1 ? "" : "s"} between delivery and the event ({buffer} required). Room to switch to a backup if a box is late or lost.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- outreach

function Outreach({ project, plan, unsourced, qtyOf, vendors, setMsg, update }) {
  const itemsById = Object.fromEntries(selectedItems(project).map((i) => [i.id, i]));
  const neededBy = plan?.summary?.all_arrive_by || project.org.date;

  // One request per supplier in the chosen plan, plus one open request per item we couldn't source.
  const requests = useMemo(() => {
    const byVendor = {};
    for (const l of plan?.lines || []) {
      (byVendor[l.vendor_id] ||= { key: `vendor-${l.vendor_id}`, vendorId: l.vendor_id, name: l.vendor, lines: [] }).lines.push(l);
    }
    const out = Object.values(byVendor).map((r) => ({
      ...r,
      itemLines: r.lines.map((l) => itemLine(project, itemsById[l.item_type] || { name: l.item_type, id: l.item_type, areas: [] }, l.qty)),
      summary: r.lines.map((l) => `${l.qty} ${(ITEM_NAME[l.item_type] || l.item_type).toLowerCase()}${l.qty === 1 ? "" : "s"}`).join(", "),
      count: r.lines.length,
      orderBy: r.lines.map((l) => l.order_by).sort()[0],
    }));
    for (const i of unsourced) {
      // A recommended vendor that makes this item but doesn't publish prices gets the request directly.
      const maker = Object.values(vendors).find((v) => v.recommended && v.quote_only?.includes(i.id));
      out.push({ key: `open-${i.id}`, vendorId: maker?.id || null, name: maker?.name || "", lines: [],
        itemLines: [itemLine(project, i, qtyOf(i.id))], summary: `${qtyOf(i.id)} ${i.name.toLowerCase()}s`, count: 1,
        open: maker ? null : i.name, quoteFor: maker ? i.name : null });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, unsourced.map((i) => i.id).join(), project.designs, project.org, vendors]);

  const firstPending = requests.find((r) => !project.suppliers.messages[r.key]?.approved)?.key;
  const [openKey, setOpenKey] = useState(firstPending);
  if (!requests.length) return null;
  const approved = requests.filter((r) => project.suppliers.messages[r.key]?.approved).length;

  return (
    <section className="vf-sup-outreach" aria-label="Contact suppliers">
      <div className="vf-sup-outreach-head">
        <h2 className="vf-section-title">Contact suppliers</h2>
        <span className="vf-sup-dim">{approved} of {requests.length} approved</span>
      </div>
      <p className="vf-sup-dim vf-sup-outreach-note">Every message is a draft until you approve it, and nothing sends until you press send in your own email or phone.</p>
      <ul className="vf-sup-requests">
        {requests.map((r) => (
          <Request key={r.key} r={r} project={project} vendor={vendors[r.vendorId]} neededBy={neededBy}
            open={openKey === r.key} onToggle={() => setOpenKey(openKey === r.key ? null : r.key)} setMsg={setMsg} update={update} />
        ))}
      </ul>
    </section>
  );
}

function Request({ r, project, vendor, neededBy, open, onToggle, setMsg, update }) {
  const saved = project.suppliers.messages[r.key] || {};
  const draft = emailDraft(project, r.name, r.itemLines, neededBy);
  const to = saved.to ?? vendor?.contact?.email ?? "";
  const subject = saved.subject ?? draft.subject;
  const body = saved.body ?? draft.body;
  const phone = vendor?.contact?.phone || "";
  const sms = saved.sms ?? smsDraft(project, r.name, r.count, neededBy);
  const site = vendor?.source_urls?.[0];
  const [copied, setCopied] = useState("");

  const copy = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 1500); } catch { /* select manually */ }
  };
  const approve = () => {
    const now = !saved.approved;
    setMsg(r.key, { approved: now, to, subject, body });
    if (now) addAsset(update, { kind: "message", title: `${webOnly ? "Online order" : "Quote request"} · ${r.name || r.open}`, step: "suppliers", text: webOnly ? r.itemLines.join("\n") : `To: ${to}\nSubject: ${subject}\n\n${body}` });
  };
  const webOnly = !!vendor && !vendor.contact?.email && vendor.contact?.order_method === "web";
  const home = site ? new URL(site).origin : "";
  const status = saved.approved ? (webOnly ? "Ordered" : "Approved") : webOnly ? "Order online" : "Draft";

  return (
    <li className={`vf-sup-req ${open ? "open" : ""}`}>
      <button type="button" className="vf-sup-req-head" aria-expanded={open} onClick={onToggle}>
        <span className="vf-sup-req-name">{r.open ? `${r.open}: supplier needed` : r.name}</span>
        <span className="vf-sup-req-what">{r.summary}{r.quoteFor ? " · price by quote" : ""}{r.orderBy ? ` · order by ${day(r.orderBy)}` : ""}</span>
        <span className={`vf-sup-status ${saved.approved ? "ok" : ""}`}>{saved.approved && <Check size={13} aria-hidden="true" />}{status}</span>
        <ChevronDown className="vf-sup-chev" size={16} aria-hidden="true" />
      </button>

      {open && webOnly && (
        <div className="vf-sup-req-body">
          <p className="vf-sup-web-note">{r.name} takes orders on its website, so there's no email to send. Order these there{r.orderBy ? ` by ${day(r.orderBy)}` : ""}:</p>
          <pre className="vf-sup-spec">{r.itemLines.join("\n")}</pre>
          <div className="vf-sup-send">
            <a className="vf-btn vf-btn-primary" href={home} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /> Order on {r.name.replace(/ Canada$/, "")}</a>
            <span className="vf-sup-send-links">
              <button type="button" className="vf-sup-link" onClick={() => copy("spec", r.itemLines.join("\n"))}><Copy size={14} aria-hidden="true" />{copied === "spec" ? "Copied" : "Copy the list"}</button>
              <button type="button" className="vf-sup-link" onClick={approve}>{saved.approved ? "Mark as not ordered" : "Mark as ordered"}</button>
            </span>
          </div>
        </div>
      )}

      {open && !webOnly && (
        <div className="vf-sup-req-body">
          <div className="vf-sup-mailhead">
            <label><span>To</span>
              <input className="vf-sup-in" type="email" value={to} placeholder={r.open ? "Supplier's email" : "Their email (see website)"} onChange={(e) => setMsg(r.key, { to: e.target.value })} />
            </label>
            <label><span>Subject</span>
              <input className="vf-sup-in" value={subject} onChange={(e) => setMsg(r.key, { subject: e.target.value })} />
            </label>
          </div>
          <textarea className="vf-sup-letter" aria-label="Message" rows={Math.min(15, body.split("\n").length + 1)} value={body}
            onChange={(e) => setMsg(r.key, { body: e.target.value })} />

          <div className="vf-sup-send">
            {!saved.approved ? (
              <Button variant="primary" onClick={approve}><Check size={16} aria-hidden="true" /> Approve</Button>
            ) : (
              <>
                <a className="vf-btn vf-btn-primary" href={gmailUrl(to, subject, body)} target="_blank" rel="noreferrer"><Mail size={16} aria-hidden="true" /> Send with Gmail</a>
                <a className="vf-btn vf-btn-secondary" href={mailtoUrl(to, subject, body)}>Mail app</a>
              </>
            )}
            <span className="vf-sup-send-links">
              <button type="button" className="vf-sup-link" onClick={() => copy("email", `To: ${to}\nSubject: ${subject}\n\n${body}`)}><Copy size={14} aria-hidden="true" />{copied === "email" ? "Copied" : "Copy"}</button>
              {phone && <a className="vf-sup-link" href={telUrl(phone)}><Phone size={14} aria-hidden="true" />Call {phone}</a>}
              {phone && saved.approved && <a className="vf-sup-link" href={smsUrl(phone, sms)}><MessageSquare size={14} aria-hidden="true" />Text</a>}
              {site && <a className="vf-sup-link" href={site} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden="true" />Website</a>}
              {saved.approved && <button type="button" className="vf-sup-link" onClick={approve}>Undo approval</button>}
            </span>
          </div>
        </div>
      )}
    </li>
  );
}
