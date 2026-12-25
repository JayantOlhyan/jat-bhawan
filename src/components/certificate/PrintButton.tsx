"use client";

export function PrintButton({ label, className = "btn btn-primary" }: { label: string; className?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.print()} data-testid="print">{label}</button>
  );
}
