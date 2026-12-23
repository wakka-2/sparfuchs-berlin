import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { fetchProducts } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useTitle } from "../hooks/useTitle";
import { topDeals } from "../lib/topDeals";
import { shareUrl } from "../lib/share";
import { priceLines } from "../lib/format";
import { categoryIcon } from "../lib/categoryIcon";
import { ErrorState } from "../components/ErrorState";
import { Icon } from "../components/Icon";
import { PriceKind } from "../components/PriceKind";
import { ProductGridSkeleton } from "../components/Skeleton";
import { ShareButton } from "../components/ShareButton";

/** The week's five biggest price gaps: one link worth sending to someone. */
export function TopPage() {
  const { t, i18n } = useTranslation();
  const { data, loading, error } = useApi(() => fetchProducts({ limit: 100 }), []);
  useTitle(t("top.title"));

  const deals = topDeals(data?.products ?? []);
  const text = [
    t("top.shareIntro"),
    ...deals.map((d, i) => `${i + 1}. ${d.product.name}: ${priceLines(d.best).main} ${t("search.at")} ${d.stores.join(" / ")} (−${d.pct} %)`),
  ].join("\n");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-3xl font-bold sm:text-4xl">{t("top.title")}</h1>
          <p className="mt-1 text-ink-muted">{t("top.subtitle")}</p>
        </div>
        {deals.length > 0 && <ShareButton content="top" text={text} url={shareUrl("/top", "top")} label={t("share.top")} />}
      </header>

      {loading ? <ProductGridSkeleton count={4} /> : error ? <ErrorState message={error} /> : deals.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line bg-surface p-5 text-ink-muted">{t("top.empty")}</p>
      ) : (
        <ol className="space-y-3">
          {deals.map((d, i) => {
            const image = d.best.store_image_url ?? d.product.image_url;
            return (
              <li key={d.product.id} className="relative flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:border-brand-500 sm:gap-5 sm:p-4">
                <span className="tabular w-7 shrink-0 text-center font-display text-3xl font-bold text-brand-700" aria-hidden="true">{i + 1}</span>
                <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-white">
                  {image ? <img src={image} alt="" className="max-h-full max-w-full object-contain" /> : <Icon name={categoryIcon(d.product.category.slug)} className="h-9 w-9 text-line" />}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="pr-16 text-lg font-semibold leading-snug">
                    <Link to={`/produkt/${d.product.id}`} className="after:absolute after:inset-0 after:content-['']">{d.product.name}</Link>
                  </h2>
                  {d.best.external_name && <p className="line-clamp-1 text-sm text-ink-subtle">{d.best.external_name}</p>}
                  <p className="mt-1">
                    <span className="tabular font-display text-2xl font-bold text-brand-800">{priceLines(d.best).main}</span>{" "}
                    <span className="font-semibold">{t("search.at")} {d.stores.join(" / ")}</span>
                  </p>
                  <p className="tabular text-sm text-ink-muted">
                    {t("top.compare", { best: d.best.unit_price_formatted, dearest: d.dearest.unit_price_formatted, store: d.dearest.store_name })}
                  </p>
                  <PriceKind price={d.best} lang={i18n.language} className="mt-0.5" />
                </div>
                <span className="tabular absolute right-3 top-3 rounded-full bg-deal-500 px-2.5 py-1 text-sm font-bold text-ink">−{d.pct} %</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-sm text-ink-subtle">{t("top.method")}</p>
    </div>
  );
}
