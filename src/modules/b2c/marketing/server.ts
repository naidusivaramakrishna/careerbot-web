// Server-only door of b2c/marketing (owner decision 2026-11-20 night (c), AB#3494).
// ./blog reads src/content/blog with Node 'fs': import this file only from server code (pages, route handlers,
// generateStaticParams/metadata), never from a 'use client' file or anything a client file imports.
// The main front door (./index.ts) no longer re-exports the blog loader, so client code may import it.
export * from './blog';
