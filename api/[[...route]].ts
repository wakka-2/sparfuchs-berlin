/**
 * Vercel Serverless Function — Hono API handler (Node.js runtime).
 * Uses @hono/node-server/vercel which correctly bridges
 * Node.js IncomingMessage/ServerResponse to Hono's fetch API.
 *
 * Routing: /api/(.*), and the pages with link previews (/produkt/…, /top,
 * /sitemap.xml)  →  this function  (via vercel.json rewrites)
 */
import { handle } from "@hono/node-server/vercel";
import { Hono } from "hono";
import app from "../apps/api/src/app.js";
import pages from "../apps/api/src/pages.js";

export const config = {
  maxDuration: 30,
};

const root = new Hono();
root.route("/", app);
root.route("/", pages);

export default handle(root);
