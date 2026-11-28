// Tab: Venue. Owner: Ishaq (IDEA.md). Venue layout, food and logistics.
import React from "react";
import { Button, Card, Field, Note } from "../shell/ui.jsx";
import { selectedItems } from "../shell/catalog.js";
import { uid } from "../shell/project.js";

const ZONES = [
  { id: "checkin", name: "Check-in" },
  { id: "merch", name: "Merch table" },
  { id: "food", name: "Food" },
  { id: "posters", name: "Wayfinding posters" },
];

export default function VenueTab({ project, update, title }) {
  const v = project.venue;
  const set = (k) => (e) => update("venue", { [k]: e.target.value });
  const setNested = (group, k) => (e) => update("venue", (cur) => ({ ...cur, [group]: { ...cur[group], [k]: e.target.value } }));
  const headcount = Number(project.org.headcount) || 0;
  const meals = headcount * (Number(v.meals) || 0);
  const snacks = headcount * (Number(v.snacks) || 0);
  const special = ["vegetarian", "vegan", "halal"].reduce((n, k) => n + (Number(v.dietary[k]) || 0), 0);
  const items = selectedItems(project);

  const addRow = () => update("venue", (cur) => ({ ...cur, runSheet: [...cur.runSheet, { id: uid(), time: "", what: "", who: "" }] }));
  const setRow = (id, k, val) => update("venue", (cur) => ({ ...cur, runSheet: cur.runSheet.map((r) => (r.id === id ? { ...r, [k]: val } : r)) }));
  const removeRow = (id) => update("venue", (cur) => ({ ...cur, runSheet: cur.runSheet.filter((r) => r.id !== id) }));
  const setDelivery = (id, patch) => update("venue", (cur) => ({ ...cur, deliveries: { ...cur.deliveries, [id]: { ...cur.deliveries[id], ...patch } } }));

  return (
    <>
      <div className="vf-step-head">
        <p className="vf-step-count">Tab</p>
        <h1>{title}</h1>
        <p className="vf-step-blurb">Organise the venue: where things go, food for everyone, and the run of the day. The wayfinding posters in step 5 use the building and room from here.</p>
      </div>

      <div className="vf-grid-2">
        <Card title="Where">
          <div className="vf-form">
            <div className="vf-row">
              <Field label="Building"><input value={v.building} onChange={set("building")} placeholder="e.g. Student Learning Centre" /></Field>
              <Field label="Room"><input value={v.room} onChange={set("room")} placeholder="e.g. Room 8" /></Field>
            </div>
            <Field label="Address"><input value={v.address} onChange={set("address")} placeholder="Street address" /></Field>
            <Field label="Directions for visitors" hint="Printed on the wayfinding posters.">
              <textarea rows="2" value={v.directions} onChange={set("directions")} placeholder="Which entrance, which floor" />
            </Field>
          </div>
        </Card>
        <Card title="Layout">
          <div className="vf-form">
            {ZONES.map((z) => (
              <Field key={z.id} label={z.name}>
                <input value={v.zones[z.id]} onChange={setNested("zones", z.id)} placeholder="Where in the venue" />
              </Field>
            ))}
          </div>
        </Card>
      </div>

      <div className="vf-grid-2">
        <Card title="Food">
          <div className="vf-form">
            <div className="vf-row">
              <Field label="Meals per person"><input type="number" min="0" value={v.meals} onChange={set("meals")} /></Field>
              <Field label="Snack breaks"><input type="number" min="0" value={v.snacks} onChange={set("snacks")} /></Field>
            </div>
            <div className="vf-stat-row">
              <div><span className="vf-stat">{meals.toLocaleString()}</span><span className="vf-muted">meals</span></div>
              <div><span className="vf-stat">{snacks.toLocaleString()}</span><span className="vf-muted">snack servings</span></div>
            </div>
            {!headcount && <Note>Set the headcount in <a href="#/flow/organisation">Organisation</a> to calculate totals.</Note>}
            <p className="vf-label">Dietary needs (number of people)</p>
            <div className="vf-row vf-row-4">
              {["vegetarian", "vegan", "halal", "allergies"].map((k) => (
                <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                  <input type="number" min="0" value={v.dietary[k]} onChange={setNested("dietary", k)} />
                </Field>
              ))}
            </div>
            {headcount > 0 && <Note>{Math.max(0, headcount - special)} people on the standard menu. Caterer search will reuse the Suppliers step.</Note>}
          </div>
        </Card>

        <Card title="Merch deliveries">
          {items.length ? (
            <ul className="vf-list">
              {items.map((i) => {
                const d = v.deliveries[i.id] || {};
                return (
                  <li key={i.id} className="vf-delivery">
                    <span className="vf-strong">{i.name}</span>
                    <input type="date" value={d.eta || ""} onChange={(e) => setDelivery(i.id, { eta: e.target.value })} aria-label={`${i.name} delivery date`} />
                    <label className="vf-checkbox"><input type="checkbox" checked={Boolean(d.received)} onChange={(e) => setDelivery(i.id, { received: e.target.checked })} /> Received</label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Note>Merch you select in step 2 shows up here so you can track deliveries.</Note>
          )}
          <Field label="Volunteers"><input type="number" min="0" value={v.volunteers} onChange={set("volunteers")} placeholder="How many" /></Field>
        </Card>
      </div>

      <Card title="Run sheet" aside={<Button variant="plain" onClick={addRow}>Add row</Button>}>
        {v.runSheet.length ? (
          <div className="vf-table-wrap">
            <table className="vf-table vf-table-edit">
              <thead><tr><th>Time</th><th>What</th><th>Who</th><th aria-label="Remove" /></tr></thead>
              <tbody>
                {v.runSheet.map((r) => (
                  <tr key={r.id}>
                    <td><input type="time" value={r.time} onChange={(e) => setRow(r.id, "time", e.target.value)} aria-label="Time" /></td>
                    <td><input value={r.what} onChange={(e) => setRow(r.id, "what", e.target.value)} aria-label="What" /></td>
                    <td><input value={r.who} onChange={(e) => setRow(r.id, "who", e.target.value)} aria-label="Who" placeholder="Name" /></td>
                    <td><Button variant="plain" onClick={() => removeRow(r.id)}>Remove</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Note>No rows yet. Add check-in, talks, meals and judging.</Note>
        )}
      </Card>
    </>
  );
}
