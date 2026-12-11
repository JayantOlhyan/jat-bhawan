/**
 * Stand-in for a month calendar while its days load: the same shape (month bar, then a grid
 * of square days), so nothing jumps when the real one arrives, with a slow brass sheen
 * passing over it (.skeleton in globals.css). Screen readers hear `label` ("Loading").
 */
export function CalendarSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="skeleton">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="skeleton-block h-12 w-12 rounded-(--radius-pill)" />
          <span className="skeleton-block h-6 w-40 rounded-md" />
          <span className="skeleton-block h-12 w-12 rounded-(--radius-pill)" />
        </div>
        <div className="-mx-2 grid grid-cols-7 gap-0.5 sm:mx-0 sm:gap-1">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={`w${i}`} className="skeleton-block mx-auto mb-1 h-4 w-6 rounded-sm" />
          ))}
          {Array.from({ length: 35 }, (_, i) => (
            <span key={i} className="skeleton-block aspect-square min-h-11 rounded-[10px]" />
          ))}
        </div>
      </div>
    </div>
  );
}
