'use client';

/**
 * College slots of the app shell (Stage 3 web final pass C2, AB#3893).
 *
 * For a college member the logged-in Header and Sidebar show college parts: "Provided by <college>" instead of the plan + credits panel,
 * the college identity bar, the "My College" nav group, and no menu item the college switched off. That is college feature code
 * (membership, college session, institution API), which b2c code may not import (wall W4). So the app layer fills these slots
 * (src/components/layout/headerCollegeRegistrations.ts and sidebarCollegeRegistrations.ts, loaded by the old-path bridges of the Header,
 * the Sidebar and the two module layouts that render them), and the shell calls each hook below at the very place it called the college
 * hook before: same call order, same arguments, same returned value.
 *
 * Fail closed, like the session cleanup slots (foundation/session): a slot that is still empty when the shell renders THROWS. A silently
 * empty slot would sell a college student an upgrade and show the menu items their college switched off. The registrations run when
 * their module loads, before any render; a later registration of the same slot replaces it (Fast Refresh in development).
 */
import { createElement, type ComponentType } from 'react';

/** The shell's view of the student's college: only the name it shows. */
export interface ShellStudentCollege {
  name: string;
}

/** The student record is opaque to the shell: it only hands it from useStudentRecord to CollegeIdentityBar. */
export type ShellStudentRecordState<R = unknown> = { status: 'none' } | { status: 'loading' } | { status: 'ready'; record: R };

type NavGroupShape = { label: string; items: ReadonlyArray<{ id: string }> };

/** Every college slot of the shell. R ties the record useStudentRecord returns to the one CollegeIdentityBar takes. */
export interface AppShellCollegeSlots<R = unknown> {
  useStudentCollege: () => ShellStudentCollege | null;
  useCollegeMembershipResolved: () => boolean;
  useHasCollegeMembership: () => boolean;
  useStudentRecord: () => ShellStudentRecordState<R>;
  CollegeIdentityBar: ComponentType<{ record: R }>;
  useCollegeDisabledFeatures: (enabled: boolean) => ReadonlySet<string>;
  withoutDisabledFeatures: <G extends NavGroupShape>(groups: G[], disabled: ReadonlySet<string>) => G[];
}

const slots: Partial<AppShellCollegeSlots> = {};

/** Fill (or, for the same name, replace) college slots. Called by the app layer's registrations only. */
export function registerAppShellCollegeSlots<R>(fill: Partial<AppShellCollegeSlots<R>>): void {
  Object.assign(slots, fill);
}

function slot<K extends keyof AppShellCollegeSlots>(name: K): AppShellCollegeSlots[K] {
  const filled = slots[name];
  if (!filled) throw new Error(`[app-shell] college slot ${name} is empty: load the shell through its old path`);
  return filled as AppShellCollegeSlots[K];
}

export function useStudentCollege(): ShellStudentCollege | null {
  return slot('useStudentCollege')();
}

export function useCollegeMembershipResolved(): boolean {
  return slot('useCollegeMembershipResolved')();
}

export function useHasCollegeMembership(): boolean {
  return slot('useHasCollegeMembership')();
}

export function useStudentRecord(): ShellStudentRecordState {
  return slot('useStudentRecord')();
}

export function useCollegeDisabledFeatures(enabled: boolean): ReadonlySet<string> {
  return slot('useCollegeDisabledFeatures')(enabled);
}

export function withoutDisabledFeatures<G extends NavGroupShape>(groups: G[], disabled: ReadonlySet<string>): G[] {
  return slot('withoutDisabledFeatures')(groups, disabled);
}

export function CollegeIdentityBar({ record }: { record: unknown }) {
  return createElement(slot('CollegeIdentityBar'), { record });
}
