"use client";

import { createContext, useContext, useEffect } from "react";

/**
 * Lets a page inside the Job Match shell ask the shell to drop the app sidebar,
 * the way the Resume Builder does: the results pages are a focused workspace.
 * Without a provider (unit tests, other routes) it is a no-op.
 */
export const JobMatchShellContext = createContext<{ setFocusMode: (on: boolean) => void }>({
  setFocusMode: () => {},
});

export function useJobMatchFocusMode(active: boolean) {
  const { setFocusMode } = useContext(JobMatchShellContext);
  useEffect(() => {
    setFocusMode(active);
    return () => setFocusMode(false);
  }, [active, setFocusMode]);
}
