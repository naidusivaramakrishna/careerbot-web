import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import fs from 'node:fs';
import path from 'node:path';
import AddEntryButton from '@/app/(resume)/builder/creation/_components/editor/AddEntryButton';

describe('AddEntryButton', () => {
  it('shows a labelled button that is named for screen readers and calls onClick', () => {
    const onClick = vi.fn();
    render(<AddEntryButton label="Add project" onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Add project' });
    fireEvent.click(button);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('type', 'button');
  });

  it('hides the decorative plus icon from assistive tech', () => {
    render(<AddEntryButton label="Add award" onClick={() => {}} />);

    expect(screen.getByRole('button').querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('does not fire when disabled', () => {
    const onClick = vi.fn();
    render(<AddEntryButton label="Add award" onClick={onClick} disabled />);

    fireEvent.click(screen.getByRole('button'));

    expect(onClick).not.toHaveBeenCalled();
  });
});

// The bug was 20 sections each hand-writing the same grey circle. Keep every section on the shared button.
describe('multi-entry sections use the shared add-entry button', () => {
  // Stage 3 (AB#3499): the section editors live in the resume-builder module; the old folder keeps re-export bridges (skipped here)
  // and the files added there after the move (AB#3593 sync).
  const sectionsDirs = [
    path.resolve(__dirname, '../../../../app/(resume)/builder/creation/_components/editor/sections'),
    path.join(process.cwd(), 'src/modules/candidate-features/resume-builder/creation/_components/editor/sections'),
  ];
  const files = sectionsDirs
    .flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => path.join(dir, f)))
    .filter((f) => !fs.readFileSync(f, 'utf8').includes('@refactor-bridge'));

  it('no section hand-draws the old grey round plus button', () => {
    const offenders = files.filter((f) => /bg-\[#e5e5e5\] hover:bg-\[#2557a7\] rounded-full/.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('every section that adds entries uses AddEntryButton', () => {
    const withAdd = files.filter((f) => /onClick=\{addNewEntry\}|AddEntryButton/.test(fs.readFileSync(f, 'utf8')));
    const missing = withAdd.filter((f) => !fs.readFileSync(f, 'utf8').includes('<AddEntryButton'));
    expect(withAdd.length).toBeGreaterThanOrEqual(25);
    expect(missing).toEqual([]);
  });
});
