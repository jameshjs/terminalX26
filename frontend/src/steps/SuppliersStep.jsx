// Step 4: Suppliers. Owner: Kash (IDEA.md). Exa search, cost comparison, email and SMS outreach.
import React, { useState } from "react";
import { Button, Card, Empty, Field, Note } from "../shell/ui.jsx";
import { GARMENT_COLORS, selectedItems } from "../shell/catalog.js";
import { addAsset } from "../shell/project.js";

// Placeholder rows until Exa search is connected. Never put invented prices here.
function placeholderSuppliers(item, location) {
  return [1, 2].map((n) => ({
    id: `${item.id}-sample-${n}`,
    itemId: item.id,
    name: `Sample supplier ${n}`,
    location,
    moq: null,
    leadTime: null,
    unitPrice: null,
    contact: null,
    placeholder: true,
  }));
}

function colourName(hex) {
  return GARMENT_COLORS.find((c) => c.hex === hex)?.name || hex || "to confirm";
}

function placement(area) {
  return area === "Full" ? "covering the whole item" : `on the ${area.toLowerCase()}`;
}

function drafts(project, item, supplier) {
  const o = project.org;
  const d = project.designs[item.id] || {};
  const org = o.name || "our event";
  const qty = o.headcount || "[quantity]";
  const date = o.date ? new Date(o.date + "T00:00").toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric" }) : "[date]";
  const email = {
    subject: `Quote request: ${qty} ${item.name.toLowerCase()}s for ${org}`,
    body: [
      `Hi ${supplier.name},`,
      "",
      `We're organising ${org}, a ${(o.eventType || "event").toLowerCase()} for ${o.headcount || "[headcount]"} people on ${date}. We'd like a quote for:`,
      "",
      `- Item: ${item.name}`,
      `- Quantity: ${qty}`,
      `- Colour: ${colourName(d.color)}`,
      `- Print: our logo ${placement(d.area || item.areas[0])}`,
      `- Needed by: ${date}`,
      "",
      `Could you send your unit price at this quantity, any setup fees, the lead time, and shipping to ${project.suppliers.location || "Toronto"}? Our print-ready logo file is attached.`,
      "",
      "Thanks,",
      `The ${org} team`,
    ].join("\n"),
  };
  const sms = `Hi, this is the ${org} team. Could you quote ${qty} ${item.name.toLowerCase()}s with our logo, needed by ${date}? We can send details by email.`;
  return { email, sms };
}

export default function SuppliersStep({ project, update }) {
  const items = selectedItems(project);
  const [copied, setCopied] = useState("");
  const s = project.suppliers;

  if (!items.length) {
    return (
      <Empty title="Nothing to source yet" action={<a className="vf-btn vf-btn-primary" href="#/flow/ideas">Pick merch ideas</a>}>
        Select merch in step 2 and design it in step 3, then find suppliers here.
      </Empty>
    );
  }

  const search = () =>
    update("suppliers", { searched: items.flatMap((i) => placeholderSuppliers(i, s.location || "Toronto, ON")) });

  const setMsg = (key, patch) => update("suppliers", (cur) => ({ ...cur, messages: { ...cur.messages, [key]: { ...cur.messages[key], ...patch } } }));

  const approve = (key, kind, item, text) => {
    const already = s.messages[key]?.approved;
    setMsg(key, { approved: !already });
    if (!already) addAsset(update, { kind: "message", title: `${kind} · ${item.name}`, itemId: item.id, step: "suppliers", text });
  };

  const copy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1500);
    } catch { /* clipboard blocked: user can select the text */ }
  };

  const budget = Number(project.org.budget) || 0;

  return (
    <>
      <Card title="Search">
        <div className="vf-row vf-row-end">
          <Field label="Suppliers near">
            <input value={s.location} onChange={(e) => update("suppliers", { location: e.target.value })} placeholder="Toronto, ON" />
          </Field>
          <Button variant="primary" onClick={search}>{s.searched.length ? "Search again" : "Search suppliers"}</Button>
        </div>
        <Note>Exa search isn't connected yet, so the results below are placeholder rows that show the layout. They are not real suppliers or prices.</Note>
      </Card>

      {s.searched.length > 0 && (
        <>
          <section className="vf-section">
            <h2 className="vf-section-title">Results and cost</h2>
            {items.map((item) => {
              const rows = s.searched.filter((r) => r.itemId === item.id);
              return (
                <Card key={item.id} title={item.name} aside={<span className="vf-muted">{project.org.headcount || "?"} needed{project.designs[item.id]?.saved ? "" : " · design not saved yet"}</span>}>
                  <div className="vf-table-wrap">
                    <table className="vf-table">
                      <thead><tr><th>Supplier</th><th>Min. order</th><th>Lead time</th><th>Unit price</th><th>Total</th></tr></thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td>{r.name}{r.placeholder && <span className="vf-muted"> · placeholder</span>}<div className="vf-muted">{r.location}</div></td>
                            <td>{r.moq ?? "Ask in email"}</td>
                            <td>{r.leadTime ?? "Ask in email"}</td>
                            <td>{r.unitPrice != null ? `$${r.unitPrice}` : "Ask in email"}</td>
                            <td>{r.unitPrice != null ? `$${(r.unitPrice * (Number(project.org.headcount) || 0)).toLocaleString()}` : "Waiting for quote"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              );
            })}
            <Note>Budget: {budget ? `$${budget.toLocaleString()}` : "not set"}. Totals fill in as quotes come back.</Note>
          </section>

          <section className="vf-section">
            <h2 className="vf-section-title">Quote requests</h2>
            <Note>One email and one text per item, to the first supplier. Approve each one. Sending isn't connected yet, so approved messages are saved to Assets.</Note>
            {items.map((item) => {
              const supplier = s.searched.find((r) => r.itemId === item.id);
              if (!supplier) return null;
              const { email, sms } = drafts(project, item, supplier);
              const ek = `${item.id}-email`, sk = `${item.id}-sms`;
              const emailText = `Subject: ${email.subject}\n\n${email.body}`;
              return (
                <div key={item.id} className="vf-grid-2">
                  <Card title={`Email · ${item.name}`} aside={s.messages[ek]?.approved && <span className="vf-ok">Approved</span>}>
                    <p className="vf-strong">{email.subject}</p>
                    <pre className="vf-draft">{email.body}</pre>
                    <div className="vf-control-row">
                      <Button variant={s.messages[ek]?.approved ? "secondary" : "primary"} onClick={() => approve(ek, "Email", item, emailText)}>
                        {s.messages[ek]?.approved ? "Undo approval" : "Approve"}
                      </Button>
                      <Button variant="plain" onClick={() => copy(ek, emailText)}>{copied === ek ? "Copied" : "Copy"}</Button>
                    </div>
                  </Card>
                  <Card title={`SMS · ${item.name}`} aside={s.messages[sk]?.approved && <span className="vf-ok">Approved</span>}>
                    <pre className="vf-draft">{sms}</pre>
                    <div className="vf-control-row">
                      <Button variant={s.messages[sk]?.approved ? "secondary" : "primary"} onClick={() => approve(sk, "SMS", item, sms)}>
                        {s.messages[sk]?.approved ? "Undo approval" : "Approve"}
                      </Button>
                      <Button variant="plain" onClick={() => copy(sk, sms)}>{copied === sk ? "Copied" : "Copy"}</Button>
                    </div>
                  </Card>
                </div>
              );
            })}
          </section>
        </>
      )}
    </>
  );
}
