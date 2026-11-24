'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { isAuthenticated } from '@/modules/foundation/auth/doors/isAuthenticated';

// `/builder` is this landing page itself; the builder tool starts at `/builder/start`.
const BUILDER_START = '/builder/start';

interface BuildResumeButtonProps {
  /** Opens the sign-in prompt; the user lands on `next` once logged in. */
  onRequireLogin: (next: string) => void;
  className?: string;
  children: ReactNode;
}

// "Build your resume" needs an account: signed-in users go straight to the builder, everyone else is asked to log in first.
export default function BuildResumeButton({ onRequireLogin, className, children }: BuildResumeButtonProps) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);

  const handleClick = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const signedIn = await isAuthenticated({ skipAuthRedirect: true });
      if (signedIn) router.push(BUILDER_START);
      else onRequireLogin(BUILDER_START);
    } finally {
      setChecking(false);
    }
  };

  return (
    <button type="button" onClick={handleClick} disabled={checking} className={`${className ?? ''} disabled:cursor-wait disabled:opacity-70`}>
      {checking ? 'Checking…' : children}
    </button>
  );
}
