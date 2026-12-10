/**
 * A policy page's body (terms, refund): a short intro, then numbered sections,
 * each a heading and its points. `{email}` in the text becomes the office email.
 */
export function PolicySections({
  updated,
  intro,
  sections,
  email,
}: {
  updated: string;
  intro: string;
  sections: { title: string; points: string[] }[];
  email: string;
}) {
  const fill = (s: string) => s.replaceAll("{email}", email);
  return (
    <div className="container-site pt-(--space-md)">
      <article className="max-w-[52rem] space-y-(--space-xl)">
        <div>
          <p className="text-ink-soft">{updated}</p>
          <p className="mt-(--space-md) text-lg font-medium">{fill(intro)}</p>
        </div>
        <ol className="space-y-(--space-xl)">
          {sections.map((s, i) => (
            <li key={s.title}>
              <section aria-labelledby={`policy-${i + 1}`}>
                <h2 id={`policy-${i + 1}`} className="text-[1.4rem]">
                  <span className="text-brass-deep tabular-nums">{i + 1}.</span> {s.title}
                </h2>
                <ul className="mt-(--space-xs) space-y-(--space-xs) text-lg">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-baseline gap-(--space-sm)">
                      <span aria-hidden="true" className="size-1.5 shrink-0 translate-y-[-0.2em] rounded-full bg-brass" />
                      <span>{fill(p)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </li>
          ))}
        </ol>
      </article>
    </div>
  );
}
