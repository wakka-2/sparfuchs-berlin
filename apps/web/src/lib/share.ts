import { track } from "./analytics";

/** Shared links carry their origin, so analytics shows which shares bring visitors. */
export function shareUrl(path: string, content: string, hash = ""): string {
  return `${location.origin}${path}?utm_source=share&utm_medium=social&utm_campaign=${content}${hash}`;
}

/**
 * The phone's share sheet (WhatsApp, Signal, …), or the clipboard where there
 * is none. "cancelled" = the person closed the share sheet.
 */
export async function share(content: string, text: string, url: string): Promise<"shared" | "copied" | "cancelled"> {
  if (navigator.share) {
    try {
      await navigator.share({ text, url });
      track("share", { method: "sheet", content_type: content });
      return "shared";
    } catch (err) {
      if ((err as Error).name === "AbortError") return "cancelled";
      // Share sheet not usable here: copy instead.
    }
  }
  await navigator.clipboard.writeText(`${text}\n${url}`);
  track("share", { method: "copy", content_type: content });
  return "copied";
}

/**
 * A shopping list inside a link: "#l=<product id>*<quantity>,…". After the "#"
 * it never reaches a server, so nobody but the recipient sees the list.
 */
export const encodeList = (items: Array<{ productId: string; quantity: number }>) =>
  `#l=${items.map((i) => `${i.productId}*${i.quantity}`).join(",")}`;

export function decodeList(hash: string): Array<{ productId: string; quantity: number }> {
  if (!hash.startsWith("#l=")) return [];
  const items = new Map<string, number>();
  for (const part of hash.slice(3).split(",").slice(0, 200)) {
    const m = part.match(/^([0-9a-f-]{36})\*(\d{1,2})$/i);
    if (m && Number(m[2]) >= 1) items.set(m[1], Number(m[2]));
  }
  return [...items].map(([productId, quantity]) => ({ productId, quantity }));
}
