'use client';

import React, { useEffect, useState } from 'react';
import { GraduationCap, Loader2, UserPlus } from 'lucide-react';
import Tabs from '@/modules/foundation/ui/Tabs';
import { Button } from '@/modules/foundation/ui/Button';
import { createMember, createStudent, InstitutionApiError,
  lookupStaff,
  type StaffCandidate,
} from '@/modules/college/institution/api/institutionApi';
import { useInstitution } from '@/modules/college/institution/context/InstitutionContext';
import { useBatches, useDepartments, useSections } from '@/modules/college/institution/hooks/useInstitutionResource';
import { READ_ONLY_CONTROL_HINT, ROLE_LABELS } from '@/modules/college/institution/lib/institutionMessages';
import { batchYearHint } from '@/modules/college/institution/people/lib/batchYearHint';
import { onboardableRoles } from '@/modules/college/institution/lib/institutionPermissions';
import type { OnboardableRole } from '@/modules/college/institution/types/institution';
import { ErrorNotice, FormError } from '@/modules/college/institution/_components/ErrorNotice';
import { SelectField, TextField, fieldErrorMap } from '@/modules/college/app-shell/_components/FormField';
import { RoleGuard } from '@/modules/college/institution/_components/RoleGuard';
import { Body, MicroLabel, PageHeader } from '@/modules/foundation/ui/Typography';
import { WriteGuard } from '@/modules/college/institution/_components/WriteGuard';
import { CARD } from '@/modules/foundation/ui/tokens';

/**
 * Onboarding.
 *
 * Two genuinely different jobs, so two tabs rather than one overloaded form:
 *
 *   ACCESS  — POST /members gives an existing CareerBOT account a role in this
 *             college. This is what makes someone an HOD or a faculty member.
 *   STUDENT — POST /students creates the college persona: the name, admission
 *             number and class group that progress is recorded against.
 *
 * A student needs BOTH, and the copy says so rather than leaving a placement
 * officer to discover it when the roster comes back empty.
 *
 * The role picker only offers what THIS role may create: a CPO onboards heads
 * of department, an HOD onboards faculty. That mirrors the server's delegation
 * chain, so the UI never offers a choice that ends in a 403.
 */
function AddPeople() {
  const { readOnlyReason, role, canWrite, allows, activeMembership } = useInstitution();
  const departments = useDepartments();
  const batches = useBatches();
  const [activeTab, setActiveTab] = useState('access');

  if (!role) return null;
  const allowedRoles = onboardableRoles(role);
  // Student records are the CPO's alone (T8); the HOD sees only the staff tab.
  const canAddStudents = allows('onboard_student');
  const readOnlyHint = readOnlyReason ? READ_ONLY_CONTROL_HINT[readOnlyReason] : null;
  const accessTab = {
    label: 'access',
    text: 'Give access',
    icon: <UserPlus className="h-4 w-4" aria-hidden />,
    content: (
      <MemberForm
        allowedRoles={allowedRoles}
        departments={departments.data ?? []}
        defaultDepartmentId={activeMembership?.department_id ?? ''}
        writable={canWrite('add_people')}
        readOnlyHint={readOnlyHint}
        canAddStudents={canAddStudents}
      />
    ),
  };
  const studentTab = {
    label: 'student',
    text: 'Create a student record',
    icon: <GraduationCap className="h-4 w-4" aria-hidden />,
    content: (
      <StudentForm
        departments={departments.data ?? []}
        batchYears={(batches.data ?? []).map((b) => b.academic_year)}
        defaultDepartmentId={activeMembership?.department_id ?? ''}
        writable={canWrite('onboard_student')}
        readOnlyHint={readOnlyHint}
      />
    ),
  };
  const tabs = [
    ...(allowedRoles.length > 0 ? [accessTab] : []),
    ...(canAddStudents ? [studentTab] : []),
  ];

  return (
    <>
      <PageHeader
        title="Add people"
        description="Give someone a role in this college, or create a student's college record."
      />

      {departments.error ? (
        <ErrorNotice error={departments.error} onRetry={departments.refetch} className="mb-4" />
      ) : null}

      <Tabs
        active={tabs.some((t) => t.label === activeTab) ? activeTab : (tabs[0]?.label ?? '')}
        onChange={setActiveTab}
        tabs={tabs}
      />
    </>
  );
}

function SubmitButton({
  submitting,
  disabled,
  label,
  busyLabel,
  readOnlyHint,
}: {
  submitting: boolean;
  disabled: boolean;
  label: string;
  busyLabel: string;
  readOnlyHint: string | null;
}) {
  const button = (
    <Button type="submit" variant="default" size="md" disabled={submitting || disabled}>
      {submitting ? (
        <>
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          {busyLabel}
        </>
      ) : (
        label
      )}
    </Button>
  );

  return readOnlyHint ? (
    <WriteGuard active hint={readOnlyHint}>
      {button}
    </WriteGuard>
  ) : (
    button
  );
}

function MemberForm({
  allowedRoles,
  departments,
  defaultDepartmentId,
  writable,
  readOnlyHint,
  canAddStudents,
}: {
  allowedRoles: OnboardableRole[];
  departments: { id: string; name: string }[];
  defaultDepartmentId: string;
  writable: boolean;
  readOnlyHint: string | null;
  /** Whether the student tab is there to point at (T8: CPO only). */
  canAddStudents: boolean;
}) {
  const [accountId, setAccountId] = useState('');
  const [email, setEmail] = useState('');
  const [candidate, setCandidate] = useState<StaffCandidate | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [looking, setLooking] = useState(false);

  // FIND THE PERSON BY THE ADDRESS YOU WERE GIVEN.
  //
  // The field this replaces asked for a CareerBOT account id -- a
  // server-generated uuid with no lookup anywhere an officer can reach, so
  // the form was built and unusable and adding a head of department meant
  // asking an engineer. The lookup is exact-match: it confirms one address,
  // it does not search, so this screen cannot be used to browse accounts.
  const findByEmail = async () => {
    const wanted = email.trim();
    if (!wanted || looking) return;
    setLooking(true); setError(null); setDone(null);
    setCandidate(null); setNotFound(false); setAccountId('');
    try {
      const res = await lookupStaff(wanted, memberRole as 'hod' | 'faculty');
      if (res.found && res.account) {
        setCandidate(res.account);
        // Held so submit() keeps working unchanged; the person never sees it.
        setAccountId(res.account.account_id);
        if (!displayName.trim() && res.account.full_name) {
          setDisplayName(res.account.full_name);
        }
      } else {
        setNotFound(true);
      }
    } catch (err) {
      setError(err instanceof InstitutionApiError
        ? err : new InstitutionApiError({ reason: 'UNKNOWN' }));
    } finally {
      setLooking(false);
    }
  };
  const [displayName, setDisplayName] = useState('');
  const [memberRole, setMemberRole] = useState<OnboardableRole>(allowedRoles[0] ?? 'faculty');
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<InstitutionApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!departmentId && departments.length === 1) setDepartmentId(departments[0].id);
  }, [departmentId, departments]);

  const fieldErrors = fieldErrorMap(error);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!writable || submitting) return;
    setSubmitting(true);
    setError(null);
    setDone(null);
    try {
      await createMember({
        account_id: accountId.trim(),
        role: memberRole,
        department_id: departmentId,
        display_name: displayName.trim() || undefined,
      });
      setDone(`${ROLE_LABELS[memberRole]} access granted.`);
      setAccountId('');
      setDisplayName('');
      setEmail('');
      setCandidate(null);
    } catch (err) {
      setError(
        err instanceof InstitutionApiError ? err : new InstitutionApiError({ reason: 'UNKNOWN' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (allowedRoles.length === 0) {
    return (
      <div className={`${CARD} p-4`}>
        <Body>Your role in this college does not include granting access to others.</Body>
      </div>
    );
  }

  return (
    <form className={`${CARD} max-w-[560px] p-4`} onSubmit={submit}>
      <MicroLabel as="legend" className="mb-1 block">
        Give access
      </MicroLabel>
      <Body className="mb-4">
        The person needs a CareerBOT account already. This links that account to your college with a
        role.{' '}
        {canAddStudents
          ? 'To add a student, use the next tab: create their student record, then they join by entering an invite code.'
          : 'Students are added by your placement officer; ask them to add anyone who is missing.'}
      </Body>

      <FormError error={error} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <TextField
                label="Their email address"
                required
                type="email"
                value={email}
                disabled={!writable}
                error={fieldErrors.account_id}
                hint="The whole address, exactly. This finds one account — it does not search."
                onChange={(e) => {
                  setEmail(e.target.value);
                  setCandidate(null); setNotFound(false); setAccountId('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); void findByEmail(); }
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => void findByEmail()}
              disabled={!writable || !email.trim() || looking}
              className="mb-[2px] shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {looking ? 'Finding…' : 'Find'}
            </button>
          </div>

          {notFound && (
            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-sm text-slate-600">
              No account with that address. They need to sign up on CareerBOT first — then come back here.
            </p>
          )}

          {candidate && (
            <div className="mt-2 rounded-lg border border-slate-200 p-3">
              <p className="text-sm font-medium text-slate-900">
                {candidate.full_name ?? candidate.email}
              </p>
              <p className="text-sm text-slate-600">{candidate.email}</p>
              <span
                className={`mt-2 inline-block rounded px-2 py-0.5 text-xs ring-1 ${
                  candidate.can_hold_role
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                    : 'bg-amber-50 text-amber-800 ring-amber-600/20'
                }`}
              >
                {candidate.can_hold_role ? 'verified' : candidate.status.replace(/_/g, ' ')}
              </span>
              {!candidate.can_hold_role && (
                <p className="mt-2 text-xs text-amber-900">
                  This account has not verified its email, so it cannot hold a role yet. Granting
                  access would be refused.
                </p>
              )}
            </div>
          )}
        </div>
        <div className="sm:col-span-2">
          <TextField
            label="Their name"
            value={displayName}
            disabled={!writable}
            error={fieldErrors.display_name}
            hint="How they appear when you assign students to them. Without it the list can only show the account id."
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <SelectField
          label="Role"
          required
          value={memberRole}
          disabled={!writable}
          error={fieldErrors.role}
          onChange={(e) => setMemberRole(e.target.value as OnboardableRole)}
          options={allowedRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
        />
        <SelectField
          label="Department"
          required
          value={departmentId}
          placeholder="Choose a department"
          disabled={!writable || departments.length === 0}
          error={fieldErrors.department_id}
          hint={
            departments.length === 0
              ? 'Create a department first — every role here belongs to one.'
              : undefined
          }
          onChange={(e) => setDepartmentId(e.target.value)}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
        />
      </div>

      <div className="mt-4">
        <SubmitButton
          submitting={submitting}
          // NOTHING FOUND, OR FOUND AND UNVERIFIED, MEANS THE SERVER WILL
          // REFUSE. It answers 403 for an account that cannot hold a role, so
          // letting the click through only converts a fact the page already
          // knows into a confusing failure.
          disabled={
            !writable ||
            departments.length === 0 ||
            !candidate ||
            !candidate.can_hold_role
          }
          label="Grant access"
          busyLabel="Granting"
          readOnlyHint={readOnlyHint}
        />
      </div>

      <p role="status" aria-live="polite" className="mt-3 min-h-[1rem]">
        {done ? <span className="text-[12px] font-medium text-green-700">{done}</span> : null}
      </p>
    </form>
  );
}

function StudentForm({
  departments,
  batchYears,
  defaultDepartmentId,
  writable,
  readOnlyHint,
}: {
  departments: { id: string; name: string }[];
  batchYears: string[];
  defaultDepartmentId: string;
  writable: boolean;
  readOnlyHint: string | null;
}) {
  
  const [fullName, setFullName] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [collegeEmail, setCollegeEmail] = useState('');
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId);
  const [sectionId, setSectionId] = useState('');
  const [batchYear, setBatchYear] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<InstitutionApiError | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const sections = useSections(departmentId || undefined, Boolean(departmentId));

  useEffect(() => {
    if (!departmentId && departments.length === 1) setDepartmentId(departments[0].id);
  }, [departmentId, departments]);

  const fieldErrors = fieldErrorMap(error);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!writable || submitting) return;
    setSubmitting(true);
    setError(null);
    setDone(null);
    const parsedYear = batchYear.trim() === '' ? undefined : Number(batchYear);
    try {
      const student = await createStudent({
        // No account_id. Staff put a student on the roster; they do not say
        // which login owns that row. The student binds their own account by
        // redeeming an invite code -- if staff could name it, anyone able to
        // onboard could point a row at any account and take over that
        // student's record, scores and placement history.
        department_id: departmentId,
        full_name: fullName.trim(),
        admission_number: admissionNumber.trim(),
        ...(collegeEmail.trim() ? { college_email: collegeEmail.trim() } : {}),
        ...(sectionId ? { section_id: sectionId } : {}),
        ...(parsedYear !== undefined && Number.isFinite(parsedYear)
          ? { batch_year: parsedYear }
          : {}),
      });
      setDone(
        student.faculty_assignment_pending
          // The student WAS created. Only the automatic assignment to the
          // faculty member who added them did not complete, which means they
          // will not appear on that person's own list until somebody assigns
          // them. Saying nothing would leave a faculty member looking for a
          // student they had just added and concluding it had not saved.
          ? `${student.full_name} added to the roster, but could not be put ` +
            `on your list of students. Ask your head of department or ` +
            `placement officer to assign them to you.`
          : `${student.full_name} added to the roster. They will appear as ` +
            `"not yet claimed" until they redeem an invite code and sign in.`);
      setFullName('');
      setAdmissionNumber('');
      setCollegeEmail('');
    } catch (err) {
      setError(
        err instanceof InstitutionApiError ? err : new InstitutionApiError({ reason: 'UNKNOWN' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={`${CARD} max-w-[720px] p-4`} onSubmit={submit}>
      <MicroLabel as="legend" className="mb-1 block">
        Create a student record
      </MicroLabel>
      <Body className="mb-4">
        This is the record progress is recorded against. The student then signs in to CareerBOT and
        joins the college by entering an invite code; there is nothing to grant on the other tab.
      </Body>

      <FormError error={error} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Full name"
          required
          value={fullName}
          disabled={!writable}
          error={fieldErrors.full_name}
          onChange={(e) => setFullName(e.target.value)}
        />
        <TextField
          label="Admission number"
          required
          value={admissionNumber}
          disabled={!writable}
          error={fieldErrors.admission_number}
          hint="Unique in your college and fixed for the whole enrolment."
          onChange={(e) => setAdmissionNumber(e.target.value)}
        />
        <TextField
          label="College email"
          type="email"
          value={collegeEmail}
          disabled={!writable}
          error={fieldErrors.college_email}
          hint="Optional."
          onChange={(e) => setCollegeEmail(e.target.value)}
        />
        <SelectField
          label="Department"
          required
          value={departmentId}
          placeholder="Choose a department"
          disabled={!writable || departments.length === 0}
          error={fieldErrors.department_id}
          hint={departments.length === 0 ? 'Create a department first.' : undefined}
          onChange={(e) => {
            setDepartmentId(e.target.value);
            setSectionId('');
          }}
          options={departments.map((d) => ({ value: d.id, label: d.name }))}
        />
        <SelectField
          label="Section"
          value={sectionId}
          placeholder={departmentId ? 'No section yet' : 'Pick a department first'}
          disabled={!writable || !departmentId || (sections.data?.length ?? 0) === 0}
          error={fieldErrors.section_id}
          hint="Optional — you can place them in a class group later."
          onChange={(e) => setSectionId(e.target.value)}
          options={[
            { value: '', label: 'No section yet' },
            ...(sections.data ?? []).map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <TextField
          label="Batch year"
          type="number"
          inputMode="numeric"
          min={1900}
          max={2100}
          value={batchYear}
          disabled={!writable}
          error={fieldErrors.batch_year}
          hint={batchYearHint(batchYears)}
          onChange={(e) => setBatchYear(e.target.value)}
        />
      </div>

      <div className="mt-4">
        <SubmitButton
          submitting={submitting}
          disabled={!writable || departments.length === 0}
          label="Add student"
          busyLabel="Adding"
          readOnlyHint={readOnlyHint}
        />
      </div>

      <p role="status" aria-live="polite" className="mt-3 min-h-[1rem]">
        {done ? <span className="text-[12px] font-medium text-green-700">{done}</span> : null}
      </p>
    </form>
  );
}

export default function AddPeoplePage() {
  return (
    <RoleGuard capability="add_people">
      <AddPeople />
    </RoleGuard>
  );
}
