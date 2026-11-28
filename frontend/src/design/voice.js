// Voice commands for the Design step. The voice MCP server (../../../voice/server.ts, port 4749)
// queues one command per spoken request; this hook collects them while the Design step is open
// on this computer and hands each to `handle(command)`, which returns the text to say back.
import { useEffect, useRef } from "react";
import { serviceBase } from "./service.js";

const BRIDGE = "http://127.0.0.1:4749/bridge";

export function useVoiceCommands(handle) {
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (!serviceBase()) return undefined; // local use only
    let live = true;
    const stop = new AbortController(); // ends the waiting request, so a command is never handed to a page that left
    (async () => {
      while (live) {
        let command = null;
        try {
          const response = await fetch(`${BRIDGE}/next`, { cache: "no-store", signal: stop.signal });
          command = (await response.json()).command;
        } catch { if (!live) return; await new Promise((r) => setTimeout(r, 4000)); continue; } // server not running: try again later
        if (!live || !command) continue;
        let result;
        try { result = { ok: true, message: await latest.current(command) }; }
        catch (error) { result = { ok: false, message: error.message || "That did not work." }; }
        fetch(`${BRIDGE}/result`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: command.id, ...result }) }).catch(() => {});
      }
    })();
    return () => { live = false; stop.abort(); };
  }, []);
}
