import type { Metadata } from "next";
import en from "../../../../../messages/en.json";
import hi from "../../../../../messages/hi.json";
import { ContentAdmin, type ContentRow } from "@/components/admin/ContentAdmin";
import { flatten } from "@/lib/content";

export const metadata: Metadata = { title: "Website text" };

export default function Page() {
  const enMap = new Map(flatten(en));
  const rows: ContentRow[] = flatten(hi).map(([key, hiText]) => ({ key, hi: hiText, en: enMap.get(key) ?? "" }));
  return <ContentAdmin rows={rows} />;
}
