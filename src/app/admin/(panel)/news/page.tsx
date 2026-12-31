import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsAdmin } from "@/components/admin/NewsAdmin";

export const metadata: Metadata = { title: "News and articles" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-ink-soft">Loading…</p>}>
      <NewsAdmin />
    </Suspense>
  );
}
