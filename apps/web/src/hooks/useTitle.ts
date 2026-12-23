import { useEffect } from "react";

const DEFAULT = "Sparfuchs Berlin — Wochenangebote im Preisvergleich";

/** Browser tab and search result title of a page; back to the default on leaving. */
export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} | Sparfuchs Berlin` : DEFAULT;
    return () => { document.title = DEFAULT; };
  }, [title]);
}
