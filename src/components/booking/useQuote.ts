"use client";

import { useEffect, useState } from "react";
import { getRepos } from "@/lib/data";
import type { QuoteInput } from "@/lib/data/repos";
import type { BookingQuote } from "@/lib/data/types";

/** Debounced server quote for the current form values. */
export function useQuote(input: QuoteInput | null, noRateText: string) {
  const [quote, setQuote] = useState<BookingQuote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = input ? JSON.stringify(input) : "";

  useEffect(() => {
    if (!key) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show "checking" while the quote loads
    setLoading(true);
    const timer = window.setTimeout(() => {
      getRepos().bookings.quote(JSON.parse(key) as QuoteInput).then(
        (q) => { if (alive) { setQuote(q); setError(null); setLoading(false); } },
        (e: unknown) => {
          if (!alive) return;
          setQuote(null);
          setError(e instanceof Error && /rate/i.test(e.message) ? noRateText : e instanceof Error ? e.message : String(e));
          setLoading(false);
        },
      );
    }, 350);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [key, noRateText]);

  return key ? { quote, loading, error } : { quote: null, loading: false, error: null };
}
