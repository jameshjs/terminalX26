// Step 4: Suppliers. Owner: Kash (IDEA.md).
// Prices and lead times come from backend/suppliers.py (Toronto supplier records). Each price is
// tagged published or estimate; estimates stay marked until a supplier's quote confirms them.
// Outreach: one email per supplier covering everything it makes for us, plus call / text when we
// have a number. The user edits and approves every message before it goes anywhere.
import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Empty, Field, Note, Segmented } from "../shell/ui.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset } from "../shell/project.js";
import "./suppliers.css";

const STRATEGY_LABEL = { best_value: "Best value", safest_timing: "Safest timing", one_stop: "One-stop shop" };
// Catalog ids the Toronto supplier list covers. Everything else goes straight to quote requests.
const SOURCED = new Set(["tshirt", "tote", "sticker", "mug"]);

const money = (n) => "$" + Number(n || 0).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (iso) => (iso ? new Date(iso + "T00:00").toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" }) : "");
const longDay = (iso) => (iso ? new Date(iso + "T00:00").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" }) : "[date]");
const colourName = (hex) => GARMENT_COLORS.find((c) => c.hex === hex)?.name || null;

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
      `Hi ${vendorName} team,`,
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
    <>
      <Card title="What we're ordering">
        <div className="vf-sup-qty">
          {items.map((i) => (
            <label key={i.id} className="vf-sup-qty-row">
              <span>{i.name}{!SOURCED.has(i.id) && <span className="vf-muted"> · quote only</span>}</span>
              <input type="number" min="1" value={qtyOf(i.id)} aria-label={`${i.name} quantity`}
                onChange={(e) => update("suppliers", (cur) => ({ ...cur, qty: { ...cur.qty, [i.id]: Math.max(1, parseInt(e.target.value, 10) || 1) } }))} />
            </label>
          ))}
        </div>
        <div className="vf-row vf-row-end">
          <Field label="Suppliers near">
            <input value={s.location || ""} onChange={(e) => update("suppliers", { location: e.target.value })} placeholder="Toronto, ON" />
          </Field>
          <Field label="Safety buffer" hint="Everything arrives this early, in case a package is late or stolen.">
            <Segmented label="Safety buffer" options={[{ id: "1", name: "1 business day" }, { id: "2", name: "2 business days" }]}
              value={buffer} onChange={(v) => update("suppliers", { buffer: v })} />
          </Field>
          <Button variant="primary" onClick={findSuppliers} disabled={busy}>{busy ? "Comparing…" : result ? "Compare again" : "Find suppliers"}</Button>
        </div>
        <Note>Quantities start at your headcount ({headcount || "not set"}). Event {project.org.date ? longDay(project.org.date) : "date not set"}, budget {project.org.budget ? money(project.org.budget) : "not set"} including HST.</Note>
        {error && <p className="vf-sup-error" role="alert">{error}</p>}
      </Card>

      {result && <Plans result={result} plan={plan} project={project} update={update} buffer={buffer} />}
      {(plan || unsourced.length > 0) && (
        <Outreach project={project} plan={plan} unsourced={unsourced} qtyOf={qtyOf} vendors={vendors} setMsg={setMsg} update={update} />
      )}
    </>
  );
}

// ---------------------------------------------------------------- plans

function Plans({ result, plan, project, update, buffer }) {
  const label = (t) => ({ tshirt: "T-shirt", tote: "Tote bag", sticker: "Laptop sticker", mug: "Mug", poster: "Poster" }[t] || t);
  return (
    <section className="vf-section">
      <h2 className="vf-section-title">Who makes what</h2>
      {result.unfulfillable?.length > 0 && (
        <div className="vf-sup-alert" role="alert">
          {result.unfulfillable.map((u) => (
            <p key={u.item.type}>
              <strong>{label(u.item.type)} × {u.item.qty}</strong>{" "}
              {u.soonest ? `can't arrive in time. The earliest is ${day(u.soonest.arrival)} via ${u.soonest.vendor}${u.soonest.speed === "rush" ? " (rush)" : ""}.` : "isn't in our Toronto supplier list yet; ask for quotes below."}
            </p>
          ))}
        </div>
      )}
      {result.over_budget && <div className="vf-sup-alert">No plan fits the {money(project.org.budget)} budget. These are the closest. Try fewer items or a later date.</div>}

      {result.plans.length > 0 && (
        <>
          <div className="vf-sup-plans" role="tablist" aria-label="Plans">
            {result.plans.map((p) => (
              <button key={p.strategy} type="button" role="tab" aria-selected={p === plan} className={`vf-sup-plan ${p === plan ? "on" : ""}`}
                onClick={() => update("suppliers", { strategy: p.strategy })}>
                <span className="vf-sup-plan-name">{STRATEGY_LABEL[p.strategy] || p.label}</span>
                <span className="vf-sup-plan-total">{money(p.summary.total)}</span>
                <span className="vf-muted">{p.summary.vendor_count} supplier{p.summary.vendor_count === 1 ? "" : "s"} · {p.summary.min_slack_days} spare day{p.summary.min_slack_days === 1 ? "" : "s"}</span>
              </button>
            ))}
          </div>

          {plan && (
            <div className="vf-sup-grid">
              <Card>
                <div className="vf-table-wrap">
                  <table className="vf-table">
                    <thead><tr><th>Item</th><th>Supplier</th><th className="vf-num">Unit</th><th className="vf-num">Subtotal</th><th className="vf-num">Order by</th></tr></thead>
                    <tbody>
                      {plan.lines.map((l) => (
                        <tr key={l.item_type}>
                          <td><span className="vf-strong">{label(l.item_type)}</span><div className="vf-muted">× {l.qty}</div></td>
                          <td>
                            {l.vendor}
                            <div className="vf-sup-tags">
                              <span className={`vf-sup-tag ${l.pickup ? "ok" : ""}`}>{l.pickup ? "Pickup" : "Shipped"}</span>
                              {l.speed === "rush" && <span className="vf-sup-tag warn">Rush</span>}
                              {l.price_confidence === "estimate" && <span className="vf-sup-tag" title="Not from a published price list. Confirm by quote.">Est. price</span>}
                            </div>
                          </td>
                          <td className="vf-num">{money(l.unit_price)}</td>
                          <td className="vf-num vf-strong">{money(l.subtotal)}</td>
                          <td className="vf-num"><span className="vf-strong">{day(l.order_by)}</span><div className="vf-muted">{l.pickup ? "ready" : "arrives"} {day(l.arrival)} if ordered today</div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <div className="vf-sup-side">
                <Card title="Total">
                  <dl className="vf-sup-sum">
                    <dt>Merch</dt><dd>{money(plan.summary.merch)}</dd>
                    <dt>Shipping</dt><dd>{plan.summary.shipping ? money(plan.summary.shipping) : "Free / pickup"}</dd>
                    {plan.summary.duties > 0 && <><dt>Duties</dt><dd>{money(plan.summary.duties)}</dd></>}
                    <dt>HST 13%</dt><dd>{money(plan.summary.tax)}</dd>
                    <dt className="vf-sup-total">Total</dt><dd className="vf-sup-total">{money(plan.summary.total)}</dd>
                    {plan.budget_left != null && <><dt>{plan.within_budget ? "Under budget" : "Over budget"}</dt><dd className={plan.within_budget ? "vf-ok" : "vf-sup-bad"}>{money(Math.abs(plan.budget_left))}</dd></>}
                  </dl>
                </Card>
                <Card title="Safety buffer">
                  <p className="vf-sup-p">Everything is in hand by <strong>{day(plan.summary.all_arrive_by)}</strong>, at least {buffer} business day{buffer === "1" ? "" : "s"} before the event{plan.summary.min_slack_days ? `, plus ${plan.summary.min_slack_days} spare` : ""}. A late or lost package still leaves time for the backup supplier.</p>
                </Card>
              </div>
            </div>
          )}

          {plan && (plan.backups.length > 0 || plan.tier_tips.length > 0) && (
            <div className="vf-grid-2">
              {plan.backups.length > 0 && (
                <Card title="Backups">
                  <ul className="vf-sup-list">
                    {plan.backups.map((b) => (
                      <li key={b.item_type}><span className="vf-strong">{label(b.item_type)}:</span> {b.vendor} ({b.cost_delta >= 0 ? "+" : "−"}{money(Math.abs(b.cost_delta))}, {b.pickup ? "ready" : "arrives"} {day(b.arrival)}) if {b.replaces} falls through</li>
                    ))}
                  </ul>
                </Card>
              )}
              {plan.tier_tips.length > 0 && (
                <Card title="Price breaks">
                  <ul className="vf-sup-list">{plan.tier_tips.map((t) => <li key={t.item_type + t.vendor}>{t.message} at {t.vendor}</li>)}</ul>
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </section>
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
      count: r.lines.length,
      orderBy: r.lines.map((l) => l.order_by).sort()[0],
      needsQuote: r.lines.some((l) => l.quote_required || l.price_confidence === "estimate"),
    }));
    for (const i of unsourced) {
      out.push({ key: `open-${i.id}`, vendorId: null, name: "", lines: [], itemLines: [itemLine(project, i, qtyOf(i.id))], count: 1, open: i.name });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, unsourced.map((i) => i.id).join(), project.designs, project.org]);

  if (!requests.length) return null;

  return (
    <section className="vf-section">
      <h2 className="vf-section-title">Contact suppliers</h2>
      <Note>Edit anything, then send from your own email or phone. Nothing goes out until you open it and press send. Approved messages are saved to Assets. Attach the print-ready logo from Assets.</Note>
      {requests.map((r) => (
        <Request key={r.key} r={r} project={project} vendor={vendors[r.vendorId]} neededBy={neededBy} setMsg={setMsg} update={update} />
      ))}
    </section>
  );
}

function Request({ r, project, vendor, neededBy, setMsg, update }) {
  const saved = project.suppliers.messages[r.key] || {};
  const draft = emailDraft(project, r.name || "there", r.itemLines, neededBy);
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
    if (now) addAsset(update, { kind: "message", title: `Quote request · ${r.name || r.open}`, step: "suppliers", text: `To: ${to}\nSubject: ${subject}\n\n${body}` });
  };

  return (
    <Card
      title={r.open ? `${r.open}: find a supplier` : r.name}
      aside={
        <span className="vf-sup-head-aside">
          {r.orderBy && <span className="vf-muted">Order by {day(r.orderBy)}</span>}
          {saved.approved && <span className="vf-ok">Approved</span>}
        </span>
      }
    >
      {r.open && <Note>Not in our Toronto supplier list yet. Add a supplier's email, or search for one and paste it here.</Note>}
      <div className="vf-sup-mail">
        <Field label="To">
          <input type="email" value={to} placeholder={site ? "Find the email on their site →" : "supplier@example.com"} onChange={(e) => setMsg(r.key, { to: e.target.value })} />
        </Field>
        <Field label="Subject">
          <input value={subject} onChange={(e) => setMsg(r.key, { subject: e.target.value })} />
        </Field>
        <Field label="Message">
          <textarea rows={Math.min(16, body.split("\n").length + 1)} value={body} onChange={(e) => setMsg(r.key, { body: e.target.value })} />
        </Field>
      </div>
      <div className="vf-control-row vf-sup-actions">
        <Button variant={saved.approved ? "secondary" : "primary"} onClick={approve}>{saved.approved ? "Undo approval" : "Approve"}</Button>
        <a className={`vf-btn vf-btn-secondary ${saved.approved ? "" : "is-disabled"}`} aria-disabled={!saved.approved} href={saved.approved ? gmailUrl(to, subject, body) : undefined} target="_blank" rel="noreferrer">Open in Gmail</a>
        <a className={`vf-btn vf-btn-secondary ${saved.approved ? "" : "is-disabled"}`} aria-disabled={!saved.approved} href={saved.approved ? mailtoUrl(to, subject, body) : undefined}>Email app</a>
        <Button variant="plain" onClick={() => copy("email", `To: ${to}\nSubject: ${subject}\n\n${body}`)}>{copied === "email" ? "Copied" : "Copy"}</Button>
        {site && <a className="vf-btn vf-btn-plain" href={site} target="_blank" rel="noreferrer">Their website</a>}
      </div>

      {phone && (
        <div className="vf-sup-phone">
          <Field label={`Text or call · ${phone}`}>
            <textarea rows={3} value={sms} onChange={(e) => setMsg(r.key, { sms: e.target.value })} />
          </Field>
          <div className="vf-control-row">
            <a className={`vf-btn vf-btn-secondary ${saved.approved ? "" : "is-disabled"}`} aria-disabled={!saved.approved} href={saved.approved ? smsUrl(phone, sms) : undefined}>Text</a>
            <a className="vf-btn vf-btn-secondary" href={telUrl(phone)}>Call</a>
            <Button variant="plain" onClick={() => copy("sms", sms)}>{copied === "sms" ? "Copied" : "Copy text"}</Button>
          </div>
        </div>
      )}
      {!saved.approved && <p className="vf-hint vf-sup-hint">Approve to unlock sending.</p>}
    </Card>
  );
}
