import { getLocale } from "next-intl/server";
import { CONTACT_PEOPLE, spacedMobile } from "@/lib/contacts";
import { pick, type AppLocale } from "@/lib/format";
import { indianE164 } from "@/lib/real";
import { inScript } from "@/lib/translit";

/**
 * The President's and Senior Vice President's numbers (src/lib/contacts.ts),
 * each a tap-to-call link with the name and post under it.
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
  return (
    <ul className={className}>
      {CONTACT_PEOPLE.map((c) => {
        const tel = indianE164(c.phone);
        if (!c.phone || !tel) return null;
        const name = inScript(pick(locale, c.nameHi || c.name, c.name), locale);
        return (
          <li key={c.id}>
            <a href={`tel:${tel}`} className={`tabular-nums ${numberClassName}`}>{spacedMobile(c.phone)}</a>
            <span className={`block ${whoClassName}`}>{name}, {pick(locale, c.postHi, c.postEn)}</span>
          </li>
        );
      })}
    </ul>
  );
}
