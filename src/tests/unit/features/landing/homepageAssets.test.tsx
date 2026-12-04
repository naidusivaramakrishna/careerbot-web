// vitest-affected-by: public/assets/homepage/
// next.config.ts sets `images.unoptimized: true`, so next/image serves every homepage raster as-is.
// The files themselves must therefore be web-sized (PR #758 review: 150-480 KB PNGs shown at 58px).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import HomeFeatureShowcase from '@/modules/b2c/marketing/landing/home/HomeFeatureShowcase';

const root = process.cwd();
const homeDir = path.join(root, 'src/modules/b2c/marketing/landing/home');
const MAX_RASTER_BYTES = 64 * 1024;

function referencedHomepageRasters() {
  const refs = new Set<string>();
  for (const file of readdirSync(homeDir)) {
    if (!file.endsWith('.tsx')) continue;
    const source = readFileSync(path.join(homeDir, file), 'utf8');
    for (const match of source.matchAll(/\/assets\/homepage\/[\w./-]+\.(?:png|jpe?g|webp|avif)/g)) refs.add(match[0]);
  }
  return [...refs].sort();
}

describe('homepage assets', () => {
  it('references raster images that exist (control)', () => {
    const refs = referencedHomepageRasters();
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) expect(statSync(path.join(root, 'public', ref)).isFile(), ref).toBe(true);
  });

  it('keeps every homepage raster image web-sized (optimisation is off in next.config.ts)', () => {
    const assetsDir = path.join(root, 'public/assets/homepage');
    const rasters = (readdirSync(assetsDir, { recursive: true }) as string[]).filter((file) => /\.(?:png|jpe?g|webp|avif|gif)$/i.test(file));
    expect(rasters.length).toBeGreaterThan(0);
    const oversized = rasters
      .map((file) => ({ file, bytes: statSync(path.join(assetsDir, file)).size }))
      .filter(({ bytes }) => bytes > MAX_RASTER_BYTES);
    expect(oversized).toEqual([]);
  });

  it('lets the ATS feature preview grow to its content instead of clipping it in a fixed-ratio frame', async () => {
    render(<HomeFeatureShowcase />);
    const [label] = await screen.findAllByText('Overall ATS Score');
    const frame = label.closest('[data-product-frame]');
    expect(frame).not.toBeNull();
    // Height = max(aspect-ratio sizer, content): the frame itself has no fixed ratio to clip against.
    expect(frame).toHaveAttribute('data-product-frame', 'grow');
    expect(frame?.className).not.toContain('aspect-[');
    expect(frame?.querySelector(':scope > [data-frame-sizer]')?.className).toContain('aspect-[1.4786]');
  });

  it('keeps the other feature previews in their fixed-ratio frame (control)', () => {
    render(<HomeFeatureShowcase />);
    expect(document.querySelectorAll('[data-product-frame].homepage-feature-preview')).toHaveLength(4);
    const frame = screen.getByText('Work Experience').closest('[data-product-frame]');
    expect(frame).toHaveAttribute('data-product-frame', 'fixed');
    expect(frame?.className).toContain('aspect-[1.4786]');
  });
});
