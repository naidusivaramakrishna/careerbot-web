import type { ReactNode } from 'react';

// A call to action whose destination is not confirmed yet: plain text styled like the action, not a focusable
// link to "#" (the Quick Access tiles on the hub use the same pattern).
export default function PracticePlaceholderLink({ children, className }: {
  children: ReactNode;
  className: string;
}) {
  return (
    <span role="link" aria-disabled="true" title="Destination pending confirmation" className={className}>
      {children}
      <span className="sr-only"> (coming soon)</span>
    </span>
  );
}
