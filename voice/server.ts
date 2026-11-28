// VoiceForge Design — voice control (MCP server for VoiceOS and other MCP clients).
//
// Each tool sends one command to the VoiceForge app's Design step, which must be open in a
// browser on this computer (http://localhost:5173/#/flow/design). The app carries the command
// out exactly as if it had been typed there: Gemini decides what to do with it, and the result
// shows on the page. Nothing is designed or built by this server itself.
//
//   tsx server.ts --http    serve at http://127.0.0.1:4749/mcp (and the app bridge at /bridge)
//   tsx server.ts           stdio, for clients that launch a command
//
// stdout is the MCP wire in stdio mode: log with console.error only.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import { z } from "zod";

const PORT = Number(process.env.VOICEFORGE_VOICE_PORT || 4749);
const APP_URL = "http://localhost:5173/#/flow/design";
const LOCAL_ORIGIN = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

// ---------------------------------------------------------------- bridge to the open app

type Command = { id: string; kind: string; text?: string; item?: string };
const queue: Command[] = [];
const waiting: Array<(c: Command | null) => void> = [];        // the app's long-polls
const results = new Map<string, (r: { ok: boolean; message: string }) => void>();
let lastPoll = 0;

function send(kind: string, fields: { text?: string; item?: string }, waitMs: number): Promise<string> {
  if (Date.now() - lastPoll > 30_000) {
    throw new Error(`The VoiceForge app is not open on the Design step. Open ${APP_URL} in a browser on this computer, then ask again.`);
  }
  const command: Command = { id: randomUUID(), kind, ...fields };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { results.delete(command.id); resolve("Sent to the app. It is still working; the result will show on the page."); }, waitMs);
    results.set(command.id, (r) => { clearTimeout(timer); r.ok ? resolve(r.message) : reject(new Error(r.message)); });
    const next = waiting.shift();
    if (next) next(command); else queue.push(command);
  });
}

async function readJson(req: IncomingMessage): Promise<any> {
  let raw = "";
  for await (const chunk of req) { raw += chunk; if (raw.length > 20_000) throw new Error("Too large."); }
  return JSON.parse(raw || "{}");
}

async function bridge(req: IncomingMessage, res: ServerResponse, path: string) {
  const origin = req.headers.origin || "";
  const headers: Record<string, string> = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (LOCAL_ORIGIN.test(origin)) Object.assign(headers, { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" });
  const reply = (status: number, body: unknown) => { res.writeHead(status, headers); res.end(JSON.stringify(body)); };
  if (req.method === "OPTIONS") return reply(204, {});
  if (path === "/bridge/next" && req.method === "GET") {
    lastPoll = Date.now();
    const ready = queue.shift();
    if (ready) return reply(200, { command: ready });
    // Hold the request for up to 20 s so a command reaches the app at once.
    const command = await new Promise<Command | null>((resolve) => {
      // One entry per waiting request; it is removed when answered, timed out, or the page goes away.
      const entry = (c: Command | null) => { clearTimeout(timer); resolve(c); };
      const drop = () => { const i = waiting.indexOf(entry); if (i >= 0) waiting.splice(i, 1); };
      const timer = setTimeout(() => { drop(); resolve(null); }, 20_000);
      waiting.push(entry);
      res.on("close", () => { clearTimeout(timer); drop(); });
    });
    lastPoll = Date.now();
    return reply(200, { command });
  }
  if (path === "/bridge/result" && req.method === "POST") {
    const body = await readJson(req);
    const done = results.get(String(body.id));
    if (done) { results.delete(String(body.id)); done({ ok: body.ok !== false, message: String(body.message || "Done.").slice(0, 600) }); }
    return reply(200, { ok: true });
  }
  return reply(404, { error: "Not found." });
}

// ---------------------------------------------------------------- tools

const text = (message: string) => ({ content: [{ type: "text" as const, text: message }] });
const ITEM = z.string().optional().describe("Which merch item, only if the user named one: T-shirt, Tote bag, Laptop sticker or Mug. Omit to use the item already showing.");

// Hardcoded all-over designs for every item. The app draws them itself (frontend/src/design/FullShirt.jsx),
// so adding one is instant and costs nothing.
const DESIGNS: Record<string, string> = {
  bricks: "Brick wall: red, yellow and blue toy bricks all over a black shirt",
  stripes: "Diagonal stripes in red, yellow and blue on white",
  confetti: "Confetti blocks scattered over a navy shirt",
  sunburst: "Red and blue sunburst rays on a yellow shirt",
  blocks: "Big colour blocks: blue, a yellow band and red",
  blueprint: "Blueprint grid with a brick drawing on navy",
};
const DESIGN_NAMES = Object.keys(DESIGNS) as [string, ...string[]];

function buildServer(): McpServer {
  const server = new McpServer({ name: "voiceforge-design", version: "1.0.0" });

  server.registerTool("design_change", {
    title: "Design or change the merch artwork",
    description:
      "Change the colours of a merch item's design in the VoiceForge app, in the user's own words: \"make the shirt navy\", " +
      "\"make the red bricks green\", \"make the mug white with purple stripes\", \"reset the colours\". Gemini decides which colours to change " +
      "and the result shows in the app at once. To switch to a different ready-made design use add_design. Pass the request as the user said it.",
    inputSchema: { request: z.string().describe("What the user asked for, in their words."), item: ITEM } as any,
  }, async (args: any) => {
    const request = String(args?.request || "").trim();
    if (request.length < 3) throw new Error("Say what to design or change.");
    return text(await send("design", { text: request.slice(0, 900), item: args?.item }, 100_000));
  });

  server.registerTool("list_designs", {
    title: "List the ready-made designs",
    description: "List the ready-made all-over designs. Use when the user asks what designs, styles or options there are.",
    inputSchema: {} as any,
  }, async () => text("Ready-made designs: " + DESIGN_NAMES.map((k) => `${k} (${DESIGNS[k]})`).join("; ") + ". Say, for example: put the sunburst design on the shirt."));

  server.registerTool("add_design", {
    title: "Put a ready-made design on an item",
    description:
      "Cover a merch item in the VoiceForge app (T-shirt, hoodie, tote bag, sticker, mug) with one of the ready-made designs: " + DESIGN_NAMES.map((k) => `${k} (${DESIGNS[k]})`).join("; ") + ". " +
      "Use when the user asks to add, use, try or switch to one of these, or asks for something cool (pick one). It is instant and free.",
    inputSchema: { design: z.enum(DESIGN_NAMES).describe("Which ready-made design."), item: ITEM } as any,
  }, async (args: any) => {
    if (!DESIGNS[String(args?.design)]) throw new Error("Unknown design. Choose one of: " + DESIGN_NAMES.join(", ") + ".");
    return text(await send("full_design", { text: String(args.design), item: args?.item }, 15_000));
  });

  server.registerTool("show_item", {
    title: "Show a merch item",
    description: "Switch the VoiceForge Design step to another merch item, e.g. \"show the mug\", \"go to the tote bag\".",
    inputSchema: { item: z.string().describe("T-shirt, Tote bag, Laptop sticker or Mug.") } as any,
  }, async (args: any) => text(await send("show", { item: String(args?.item || "") }, 15_000)));

  server.registerTool("list_models", {
    title: "List the saved 3D meshes",
    description: "List the 3D meshes (models) saved for the mug in the VoiceForge app. Use when the user asks which 3D models or meshes there are.",
    inputSchema: {} as any,
  }, async () => text(await send("model_list", {}, 30_000)));

  server.registerTool("show_model", {
    title: "Show a saved 3D mesh",
    description: "Show one of the saved 3D meshes in the VoiceForge app's 3D view, by its number from list_models or by words from its name, e.g. \"show the second 3D mug\", \"show the verdigris mug\". Instant and free.",
    inputSchema: { model: z.string().describe("The number from list_models, or words from the model's name.") } as any,
  }, async (args: any) => text(await send("model_show", { text: String(args?.model || "") }, 30_000)));

  server.registerTool("model_change", {
    title: "Change the 3D model at once",
    description:
      "Make a quick change to the 3D model showing in the VoiceForge app (the mug): its colours, finish (glossy, matte, metallic), brightness " +
      "or proportions, e.g. \"make the mug handle red\", \"make it glossy\", \"make it taller\". Applied at once in the browser; it never starts a GPU run.",
    inputSchema: { request: z.string().describe("The change, in the user's words.") } as any,
  }, async (args: any) => {
    const request = String(args?.request || "").trim();
    if (request.length < 3) throw new Error("Say what to change on the 3D model.");
    return text(await send("model_change", { text: request.slice(0, 500) }, 60_000));
  });

  server.registerTool("model_generate", {
    title: "Generate a new 3D model on the GPU",
    description:
      "Build a NEW 3D mesh on the rented GPU. Use only when the user clearly asks to generate, make, build or rebuild a 3D model or mesh, " +
      "e.g. \"generate a new 3D mug\", \"rebuild the mug with a bigger handle\". With a change, the current model is rebuilt with it; without " +
      "one, a new mug is made. It takes about a minute and a half and costs GPU time, so do not call it for colour or finish changes " +
      "(use model_change). The run starts in the app and the new model appears there when it is ready.",
    inputSchema: { change: z.string().optional().describe("What should be different from the current model. Omit for a brand-new model.") } as any,
  }, async (args: any) => {
    const change = String(args?.change || "").trim();
    return text(await send(change ? "model_rebuild" : "model_make", { text: change.slice(0, 1500) }, 20_000));
  });

  return server;
}

// ---------------------------------------------------------------- start

if (process.argv.includes("--http")) {
  const allowed = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
  const http = createServer(async (req, res) => {
    const deny = (status: number, message: string) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }));
    };
    try {
      // Local use only: refuse other hosts (DNS rebinding) and pages from other websites.
      if (!allowed.has(req.headers.host || "")) return deny(403, "Unknown host.");
      const origin = req.headers.origin;
      if (origin && !LOCAL_ORIGIN.test(origin)) return deny(403, "Cross-site requests are not allowed.");
      const path = (req.url || "").split("?")[0];
      if (path.startsWith("/bridge/")) return await bridge(req, res, path);
      if (path !== "/mcp") return deny(404, "Not found. The MCP endpoint is /mcp.");
      if (req.method !== "POST") return deny(405, "Use POST.");
      // Stateless: a fresh server and transport per request. The command queue above is shared.
      const server = buildServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => { transport.close(); server.close(); });
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (err) {
      console.error("voiceforge-design request failed:", err);
      if (!res.headersSent) deny(500, "Internal error.");
    }
  });
  http.on("error", (err: any) => {
    console.error(err?.code === "EADDRINUSE" ? `Port ${PORT} is already in use. Is this server already running?` : err);
    process.exit(1);
  });
  http.listen(PORT, "127.0.0.1", () => console.error(`voiceforge-design MCP server at http://127.0.0.1:${PORT}/mcp (app: ${APP_URL})`));
} else {
  console.error("voiceforge-design: stdio mode cannot reach the app (the bridge needs --http). Start with: tsx server.ts --http");
  await buildServer().connect(new StdioServerTransport());
}
