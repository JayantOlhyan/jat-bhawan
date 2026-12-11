/**
 * A round check mark for a "sent" or "received" panel: the circle draws itself, then the tick
 * (.success-check in globals.css). With reduced motion it is simply there.
 */
export function SuccessCheck({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`success-check size-9 shrink-0 text-success ${className}`}
    >
      <circle cx="16" cy="16" r="14" pathLength={1} />
      <path d="M10 16.5l4 4 8-9" pathLength={1} />
    </svg>
  );
}
