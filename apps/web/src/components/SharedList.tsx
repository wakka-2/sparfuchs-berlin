import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { fetchProducts } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { decodeList } from "../lib/share";
import { track } from "../lib/analytics";
import { useBasketStore } from "../stores/basket";

/** Offers to take over a list someone sent as a link; never changes the own list unasked. */
export function SharedList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const mergeItems = useBasketStore((s) => s.mergeItems);
  const [shared] = useState(() => decodeList(hash));
  const [open, setOpen] = useState(shared.length > 0);
  const products = useApi(async () => (shared.length ? (await fetchProducts({ limit: 100 })).products : []), []);

  if (!open || products.loading) return null;
  // Names come from our own catalog, never from the link.
  const names = new Map((products.data ?? []).map((p) => [p.id, p.name]));
  const items = shared.flatMap((i) => (names.has(i.productId) ? [{ ...i, name: names.get(i.productId)! }] : []));

  const close = () => {
    setOpen(false);
    navigate("/liste", { replace: true });
  };

  return (
    <section aria-labelledby="shared-heading" className="mb-8 rounded-2xl border-2 border-brand-500 bg-surface p-5">
      <h2 id="shared-heading" className="text-xl font-semibold">{t("share.receivedTitle")}</h2>
      <p className="mt-1 text-ink-muted">
        {items.length > 0 ? items.map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.name}` : i.name)).join(", ") : t("share.receivedEmpty")}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => { mergeItems(items); track("import_list", { items: items.length }); close(); }}
            className="min-h-11 cursor-pointer rounded-xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800"
          >
            {t("share.receivedAdd")}
          </button>
        )}
        <button type="button" onClick={close} className="min-h-11 cursor-pointer rounded-xl border border-line px-5 font-semibold hover:bg-canvas">
          {t("share.receivedDismiss")}
        </button>
      </div>
    </section>
  );
}
