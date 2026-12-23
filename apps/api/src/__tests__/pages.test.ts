import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

vi.mock("../services/product.service.js", () => ({ getProductById: vi.fn(), listProducts: vi.fn() }));

import pages, { SITE } from "../pages.js";
import { getProductById, listProducts } from "../services/product.service.js";

// The real page, so a change to its <head> that breaks previews fails here.
const INDEX = readFileSync(new URL("../../../web/index.html", import.meta.url), "utf8");
const ID = "550e8400-e29b-41d4-a716-446655440000";
const product = (over = {}) => ({
  id: ID, name: "Butter", category: { slug: "dairy", name: "Milch" }, image_url: null, default_unit: "kg", savings: null,
  prices: [
    { store_name: "Aldi Nord", price_formatted: "0,85 €", unit_price_formatted: "3,40 €/kg", external_name: 'MILSANI "$&" <b>Butter</b>' },
    { store_name: "Penny", price_formatted: "0,99 €", unit_price_formatted: "3,96 €/kg", external_name: "KERRYGOLD" },
  ],
  ...over,
}) as never;

describe("link previews", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(INDEX)));
  });

  it("puts the price and store into the product page's preview, escaped", async () => {
    vi.mocked(getProductById).mockResolvedValue(product());
    const html = await (await pages.request(`/produkt/${ID}`)).text();
    expect(html).toContain('<meta property="og:title" content="Butter für 0,85 € bei Aldi Nord | Sparfuchs Berlin"');
    expect(html).toContain("<title>Butter für 0,85 € bei Aldi Nord");
    expect(html).toContain("MILSANI &quot;$&amp;&quot; &lt;b&gt;Butter&lt;/b&gt;: 3,40 €/kg. Zum Vergleich: Penny 3,96 €/kg.");
    expect(html).toContain(`<link rel="canonical" href="${SITE}/produkt/${ID}"`);
    expect(html).toContain('<div id="root">');
  });

  it("still opens the app for an unknown product, a bad id, or a database outage", async () => {
    vi.mocked(getProductById).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("db down"));
    for (const id of [ID, ID, "nope"]) {
      const res = await pages.request(`/produkt/${id}`);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(INDEX);
    }
  });

  it("describes a product nobody has on offer without inventing a price", async () => {
    vi.mocked(getProductById).mockResolvedValue(product({ prices: [] }));
    const html = await (await pages.request(`/produkt/${ID}`)).text();
    expect(html).toContain("Butter: Preisvergleich Berlin");
    expect(html).not.toMatch(/og:title" content="[^"]*€/);
  });

  it("lists products and categories in the sitemap", async () => {
    vi.mocked(listProducts).mockResolvedValue({ products: [product()], totalItems: 1 } as never);
    const res = await pages.request("/sitemap.xml");
    expect(res.headers.get("content-type")).toMatch(/xml/);
    const xml = await res.text();
    for (const p of ["/", "/top", "/kategorie/dairy", `/produkt/${ID}`]) expect(xml).toContain(`<loc>${SITE}${p}</loc>`);
  });
});
