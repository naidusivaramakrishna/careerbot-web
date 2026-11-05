'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

// Opens the sign-in popup whenever the URL says `?showLogin=true&next=/some/page` -- on first load AND when the app
// navigates here from a click. The route guard sends logged-out visitors of a protected page to exactly this URL; on the
// landing page that is a same-page navigation, so reading the query only on mount left such links doing nothing.
// Render it inside <Suspense>: useSearchParams needs a boundary for the page to be prerendered.
export default function ShowLoginWatcher({ onShowLogin }: { onShowLogin: (next: string | null) => void }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const onShowLoginRef = useRef(onShowLogin);
  onShowLoginRef.current = onShowLogin;

  useEffect(() => {
    if (searchParams.get('showLogin') !== 'true') return;
    if (searchParams.get('verified') === 'true') {
      sessionStorage.setItem('emailVerified', 'true');
    }
    onShowLoginRef.current(searchParams.get('next'));
    // Clean URL after opening modal
    window.history.replaceState({}, '', pathname || '/');
  }, [searchParams, pathname]);

  return null;
}
