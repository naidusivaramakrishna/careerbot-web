import React, { useEffect, useRef, useState } from "react";

/** Keep in step with the duration class below. */
export const COLLAPSE_MS = 220;

interface Props {
  open: boolean;
  children: React.ReactNode;
}

/**
 * Opens and closes its content with a short slide and fade (none for a user who asks for reduced motion). While it
 * closes, the content stays on screen but is hidden from assistive technology and cannot be clicked; then it is
 * removed. Content that is open when this first appears is shown at once.
 */
const Collapse: React.FC<Props> = ({ open, children }) => {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);
  // What was last shown, kept for the closing animation (a closed parent no longer passes it)
  const last = useRef(children);
  if (open) last.current = children;

  useEffect(() => {
    if (open) {
      setMounted(true);
      // one frame closed first, so the browser has a height to animate from
      const frame = window.requestAnimationFrame(() => setExpanded(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setExpanded(false);
    const remove = window.setTimeout(() => setMounted(false), COLLAPSE_MS);
    return () => window.clearTimeout(remove);
  }, [open]);

  if (!open && !mounted) return null;
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-[220ms] ease-out motion-reduce:transition-none ${
        expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      } ${open ? "" : "pointer-events-none"}`}
      aria-hidden={open ? undefined : true}
      data-state={open ? "open" : "closing"}
    >
      <div className="min-h-0 overflow-hidden">{open ? children : last.current}</div>
    </div>
  );
};

export default Collapse;
