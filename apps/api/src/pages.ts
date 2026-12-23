/**
 * HTML for link previews and search engines. WhatsApp, X and Google read the
 * page's <head> without running our app, so the shared pages get their title
 * and description filled in here; people still get the normal app.
 */
import { Hono } from "hono";
import { getProductById, listProducts } from "./services/product.service.js";
import { captureException } from "./lib/monitoring.js";

export const SITE = "https://sparfuchs-berlin.vercel.app";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface PageMeta {
  title: string;
  description: string;
  path: string;
}

/** The app's index.html with this page's title, description and address. */
export function withMeta(html: string, { title, description, path }: PageMeta): string {
  const set = (doc: string, attr: string, value: string) =>
    doc.replace(new RegExp(`(<meta ${attr} content=")[^"]*(")`), (_, a: string, b: string) => a + escape(value) + b);
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escape(title)}</title>`);
  out = set(out, 'name="description"', description);
  out = set(out, 'property="og:title"', title);
  out = set(out, 'property="og:description"', description);
  out = set(out, 'property="og:url"', SITE + path);
  return out.replace("</head>", () => `<link rel="canonical" href="${escape(SITE + path)}" /></head>`);
}

type Product = NonNullable<Awaited<ReturnType<typeof getProductById>>>;

export function productMeta(p: Product): PageMeta {
  const best = p.prices[0]; // sorted by unit price
  const path = `/produkt/${p.id}`;
  if (!best) {
    return { title: `${p.name}: Preisvergleich Berlin | Sparfuchs`, description: `${p.name} ist diese Woche in keinem Angebot. Sparfuchs zeigt, sobald ein Markt es günstig hat.`, path };
  }
  const others = p.prices.slice(1).map((o) => `${o.store_name} ${o.unit_price_formatted}`);
  return {
    title: `${p.name} für ${best.price_formatted} bei ${best.store_name} | Sparfuchs Berlin`,
    description: `${best.external_name ?? p.name}: ${best.unit_price_formatted}.${others.length ? ` Zum Vergleich: ${others.join(", ")}.` : ""}`,
    path,
  };
}

/** index.html of the deployment that is answering; it never changes within one. */
let shell: Promise<string> | undefined;
function loadShell(host: string): Promise<string> {
  shell ??= fetch(`https://${host}/index.html`, { signal: AbortSignal.timeout(5000) }).then((res) => {
    if (!res.ok) throw new Error(`index.html: HTTP ${res.status}`);
    return res.text();
  });
  shell.catch(() => { shell = undefined; }); // try again on the next request
  return shell;
}

const pages = new Hono();

pages.onError((err, c) => {
  captureException(err, { url: c.req.url, method: c.req.method });
  return c.text("Sparfuchs ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen.", 503);
});

const CACHE = "public, max-age=0, s-maxage=600, stale-while-revalidate=3600";

pages.get("/produkt/:id", async (c) => {
  const html = await loadShell(c.req.header("host") ?? new URL(SITE).host);
  const id = c.req.param("id");
  // A preview is a bonus: when the database is down the app itself must still open.
  const product = UUID.test(id)
    ? await getProductById(id, "de").catch((err: unknown) => {
        captureException(err, { url: c.req.url });
        return null;
      })
    : null;
  if (!product) return c.html(html);
  c.header("Cache-Control", CACHE);
  return c.html(withMeta(html, productMeta(product)));
});

pages.get("/top", async (c) => {
  const html = await loadShell(c.req.header("host") ?? new URL(SITE).host);
  c.header("Cache-Control", CACHE);
  return c.html(withMeta(html, {
    title: "Top 5 der Woche: die größten Preisunterschiede in Berlin | Sparfuchs",
    description: "Wo sich der Weg diese Woche lohnt: die fünf größten Unterschiede pro Kilo oder Liter zwischen REWE, Penny, Aldi Nord und Kaufland.",
    path: "/top",
  }));
});

pages.get("/sitemap.xml", async (c) => {
  const { products } = await listProducts({ page: 1, limit: 1000, lang: "de" });
  const paths = [
    "/", "/top", "/angebote", "/ueber-uns",
    ...[...new Set(products.map((p) => p.category.slug))].map((slug) => `/kategorie/${slug}`),
    ...products.map((p) => `/produkt/${p.id}`),
  ];
  c.header("Cache-Control", "public, max-age=0, s-maxage=3600");
  c.header("Content-Type", "application/xml; charset=utf-8");
  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      paths.map((p) => `<url><loc>${escape(SITE + p)}</loc></url>`).join("\n") +
      `\n</urlset>\n`,
  );
});

export default pages;
