"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { timeLeft } from "@/lib/holds";

/** Time left on a hold. When it reaches zero the page is asked again, because the server decides what it shows. */
export function HoldCountdown({ until }: { until: string }) {
  const t = useTranslations("Slots");
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's clock, after hydration
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = now === null ? null : timeLeft(until, now);
  const over = now !== null && !left;
  useEffect(() => {
    if (over) router.refresh();
  }, [over, router]);
  return (
    <p className="figure text-[2rem] leading-tight text-maroon tabular-nums" role="timer" data-testid="hold-countdown">
      {left ? t(left.h ? "leftHours" : "leftMinutes", { h: left.h, m: left.m, s: left.s }) : " "}
    </p>
  );
}
