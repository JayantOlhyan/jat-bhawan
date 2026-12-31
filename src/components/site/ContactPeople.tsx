import { getLocale } from "next-intl/server";
import { orBuildDefault } from "@/lib/build-fallback";
import { spacedMobile } from "@/lib/contacts";
import { getServerRepos } from "@/lib/data/server";
import { pick, type AppLocale } from "@/lib/format";
import { indianE164 } from "@/lib/real";
import { inScript } from "@/lib/translit";

/**
 * The people ticked as "Contact person" in Admin → Committee, each a tap-to-call link with the name and post under it.
 */
export async function ContactPeople({
  className = "",
  numberClassName = "",
  whoClassName = "",
}: {
  className?: string;
  numberClassName?: string;
  whoClassName?: string;
}) {
  const locale = (await getLocale()) as AppLocale;
  const people = (await orBuildDefault("contact people", () => getServerRepos().committee.listPublic(), [])).filter((c) => c.isContact);
  return (
    <ul className={className}>
      {people.map((c) => {
        const tel = indianE164(c.phone);
        if (!c.phone || !tel) return null;
        const name = inScript(pick(locale, c.nameHi || c.name, c.name), locale);
        return (
          <li key={c.id}>
            <a href={`tel:${tel}`} className={`tabular-nums ${numberClassName}`}>{spacedMobile(c.phone)}</a>
            <span className={`block ${whoClassName}`}>{[name, pick(locale, c.postHi, c.postEn)].filter(Boolean).join(", ")}</span>
          </li>
        );
      })}
    </ul>
  );
}
