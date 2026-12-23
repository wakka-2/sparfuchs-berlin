import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { share } from "../lib/share";
import { Icon } from "./Icon";

export function ShareButton({ content, text, url, label }: {
  /** What is shared, for analytics: "product", "list", "top" */
  content: string;
  text: string;
  url: string;
  label: string;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState<"copied" | "failed" | null>(null);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 3000);
    return () => clearTimeout(timer);
  }, [note]);

  const onClick = async () => {
    try {
      if ((await share(content, text, url)) === "copied") setNote("copied");
    } catch {
      setNote("failed");
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand-700 bg-surface px-4 font-semibold text-brand-800 transition hover:bg-brand-50"
    >
      <Icon name={note === "copied" ? "check" : "share"} className="h-5 w-5" />
      <span aria-live="polite">{note ? t(`share.${note}`) : label}</span>
    </button>
  );
}
