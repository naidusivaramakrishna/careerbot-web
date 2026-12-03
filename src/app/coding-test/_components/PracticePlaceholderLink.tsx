'use client';

import type { ReactNode } from 'react';

export default function PracticePlaceholderLink({ children, className }: {
  children: ReactNode;
  className: string;
}) {
  return (
    <a href="#" aria-disabled="true" className={className} onClick={(event) => {
      event.preventDefault();
      console.warn('This Coding Practice destination is pending confirmation.');
    }}>
      {children}
    </a>
  );
}
