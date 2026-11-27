'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { CalendarClock, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/modules/foundation/ui/doors/Button';
import { InstitutionApiError, submitRenewal } from '@/modules/college/institution/doors/institutionApi';
import { useInstitution } from '@/modules/college/institution/doors/InstitutionContext';
import { useRenewal } from '@/modules/college/institution/doors/useInstitutionResource';
import {
  ERROR_MESSAGES,
  RENEWAL_STATUS_BODIES,
  RENEWAL_STATUS_TITLES,
  renewalShortfallMessage,
  renewalUnavailableMessage,
} from '@/modules/college/institution/doors/institutionMessages';
import {
  computeTotals,
  currentRequest,
  formatCount,
  formatDay,
  formatDayAfter,
  initialLeavers,
  isEditable,
  type LeaverMap,
} from './seatRenewal';
import type {
  RenewalLeaverStatus,
  RenewalOverview,
  RenewalRequestView,
} from '@/modules/college/institution/doors/types';
import { EmptyState } from '@/modules/college/app-shell/doors/EmptyState';
import { ErrorNotice } from '@/modules/college/institution/doors/ErrorNotice';
import { RoleGuard } from '@/modules/college/institution/doors/RoleGuard';
import { LoadingAnnouncement, TableSkeleton } from '@/modules/college/app-shell/doors/Skeletons';
import { Body, PageHeader, SectionTitle } from '@/modules/foundation/ui/doors/Typography';
import { CARD } from '@/modules/foundation/ui/doors/tokens';
import { RenewalStudentTable } from './_components/RenewalStudentTable';
import { RenewalSummary } from './_components/RenewalSummary';

/**
 * Seat renewal — the placement officer's yearly "who carries on" list.
 *
 * NOT BEHIND THE READ-ONLY GUARD. A college whose seat year has lapsed is
 * read-only everywhere else, and renewing is how it gets out of that, so this
 * screen checks the role (`allows`) and never `canWrite`. The server skips its
 * writable gate for exactly this route.
 *
 * Ticks start from the server's suggestion (the batch passing out this year is
 * unticked) or, once a request has been sent, from that request, so
 * resubmitting edits what was sent rather than starting over.
 */
function Renewal() {
  const { readOnlyReason } = useInstitution();
  const renewal = useRenewal();
  const data = renewal.data;
  // Held HERE, above the form: a submit that changes the stored version (or a
  // version conflict) reloads, and the reload remounts the form, so a message
  // kept inside the form would vanish the moment it was set.
  // SCOPED TO ONE COLLEGE: a CPO with two colleges who sends a request in A
  // and switches to B must not see A's "Request sent" under B's name. Cleared
  // during render (same rule as useInstitutionResource) so B never paints it.
  const [banner, setBannerState] = useState<(Banner & { institutionId: string }) | null>(null);
  if (banner && data && banner.institutionId !== data.institution_id) setBannerState(null);
  const setBanner = useCallback((next: Banner | null) => {
    setBannerState(next && data ? { ...next, institutionId: data.institution_id } : null);
  }, [data]);
  // A reload that FAILED while an answer is already on screen: the hook keeps
  // the old answer, so the form would look current and a resubmit would hit
  // the same conflict. Say so and hold the submit until a reload succeeds.
  const reloadFailed = Boolean(renewal.error && data);

  return (
    <>
      <PageHeader
        title="Seat renewal"
        description="Choose which students carry on into next year, add seats for new students, and send the request to CareerBOT."
      />

      {renewal.error && !data ? (
        <ErrorNotice error={renewal.error} onRetry={renewal.refetch} className="mb-4" />
      ) : null}

      {renewal.isLoading && !data ? (
        <>
          <TableSkeleton rows={6} columns={5} />
          <LoadingAnnouncement label="Loading seat renewal" />
        </>
      ) : data ? (
        <>
        {reloadFailed && renewal.error ? (
          <div className="mb-4" data-testid="renewal-reload-failed">
            <ErrorNotice error={renewal.error} onRetry={renewal.refetch} />
            <p className="mt-1 text-[12px] text-amber-800">
              Your latest request could not be loaded, so it cannot be sent again until it is.
            </p>
          </div>
        ) : null}
        <RenewalBody
          // Rebuild the form whenever the server's answer moves on (a new
          // version, another year): the ticks must start from what is stored.
          key={formKey(data)}
          data={data}
          readOnly={readOnlyReason !== null}
          reload={renewal.refetch}
          banner={banner}
          onBanner={setBanner}
          blocked={reloadFailed}
        />
        </>
      ) : null}
    </>
  );
}

interface Banner {
  tone: 'success' | 'warning';
  text: string;
}

/** Refusals that mean the screen is out of date: reload, then say why. */
const RELOAD_REASONS = new Set<string>([
  'RENEWAL_VERSION_CONFLICT',
  'RENEWAL_ALREADY_CONFIRMED',
  'RENEWAL_WINDOW_CLOSED',
  'RENEWAL_LEAVER_INVALID',
]);

function formKey(data: RenewalOverview): string {
  const req = currentRequest(data);
  return [data.for_period_end ?? '', req?.version ?? 0, req?.status ?? 'none',
    data.window_open ? 'open' : 'closed'].join(':');
}

interface FormProps {
  data: RenewalOverview;
  readOnly: boolean;
  reload: () => Promise<void>;
  banner: Banner | null;
  onBanner: (banner: Banner | null) => void;
  /** The last reload failed: the form may be out of date, so do not submit. */
  blocked: boolean;
}

function RenewalBody(props: FormProps) {
  const { data } = props;
  if (!data.available) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Seat renewal is not available"
        body={renewalUnavailableMessage(data.reason)}
      />
    );
  }

  const request = currentRequest(data);

  // TERMINAL: another payment already opened the seat year. Nothing to edit
  // or resubmit for this period, so only the status is shown.
  if (request?.status === 'superseded') {
    return (
      <>
        {props.banner ? <BannerView banner={props.banner} /> : null}
        <RequestStatus request={request} />
      </>
    );
  }

  if (!data.window_open) {
    return (
      <>
        <EmptyState
          icon={CalendarClock}
          title={`Renewal opens on ${formatDay(data.opens_on)}`}
          body={`Your current seat year ends on ${formatDay(data.for_period_end)}. From the opening date you can choose who carries on and send your renewal.`}
        />
        {props.banner ? <BannerView banner={props.banner} /> : null}
        {request ? <RequestStatus request={request} /> : null}
      </>
    );
  }

  return <RenewalForm {...props} request={request} />;
}

function BannerView({ banner }: { banner: Banner }) {
  return banner.tone === 'success' ? (
    <p role="status" className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-[13px] font-medium text-green-800">
      {banner.text}
    </p>
  ) : (
    <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-medium text-amber-900">
      {banner.text}
    </div>
  );
}

function RenewalForm({
  data,
  request,
  readOnly,
  reload,
  banner,
  onBanner,
  blocked,
}: FormProps & { request: RenewalRequestView | null }) {
  const editable = isEditable(data);
  const [leavers, setLeavers] = useState<LeaverMap>(() => initialLeavers(data));
  const [extraSeatsText, setExtraSeatsText] = useState(() =>
    String(request?.extra_seats ?? 0));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<InstitutionApiError | null>(null);

  const extraSeatsValid = /^\d{1,6}$/.test(extraSeatsText.trim());
  const extraSeats = extraSeatsValid ? Number(extraSeatsText.trim()) : 0;
  // THE LEAVER SET STARTS FROM THE STORED REQUEST, ALL OF IT, and only the
  // rows the CPO changes move. On a FULL list, a stored leaver missing from
  // it is no longer enrolled, so it is dropped (sending it would be refused
  // as RENEWAL_LEAVER_INVALID, forever). On a TRUNCATED list, missing proves
  // nothing -- they may simply be past the cap -- so every stored leaver is
  // kept and sent back; dropping them would turn them into continuing
  // students the college pays for, with no way to see it.
  const studentIds = useMemo(() => new Set(data.students.map((s) => s.id)), [data.students]);
  const truncated = data.students_truncated;
  const leaverList = useMemo(
    () => Object.entries(leavers)
      .filter(([id]) => truncated || studentIds.has(id))
      .map(([student_id, status]) => ({ student_id, status })),
    [leavers, studentIds, truncated],
  );
  const offListLeavers = truncated
    ? leaverList.filter((l) => !studentIds.has(l.student_id)).length
    : 0;
  const totals = computeTotals(
    data.students_total, leaverList.length, extraSeats, data.price_per_seat_paise);
  const priceMissing = data.price_per_seat_paise === null;

  const toggle = (id: string, stays: boolean, suggestedStatus: RenewalLeaverStatus) => {
    setLeavers((prev) => {
      const next = { ...prev };
      if (stays) delete next[id];
      else next[id] = prev[id] ?? suggestedStatus;
      return next;
    });
  };

  const choose = (id: string, status: RenewalLeaverStatus) => {
    setLeavers((prev) => ({ ...prev, [id]: status }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable || blocked || submitting || !extraSeatsValid || priceMissing) return;
    setSubmitting(true);
    setError(null);
    onBanner(null);
    try {
      const result = await submitRenewal({
        leavers: leaverList,
        extra_seats: extraSeats,
        expected_version: request?.version ?? 0,
      });
      onBanner({
        tone: 'success',
        text: result.changed
          ? 'Request sent. CareerBOT has been told. Pay using the details shown.'
          : 'Nothing changed. Your request is as it was.',
      });
      // The form is keyed on the stored version, so this reload remounts it
      // from what the server now holds.
      await reload();
    } catch (err) {
      const apiErr = err instanceof InstitutionApiError
        ? err
        : new InstitutionApiError({ reason: 'UNKNOWN' });
      if (RELOAD_REASONS.has(apiErr.reason)) {
        onBanner({ tone: 'warning', text: ERROR_MESSAGES[apiErr.reason] });
        await reload();
        return;
      }
      setError(apiErr);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      {banner ? <BannerView banner={banner} /> : null}

      {request ? <RequestStatus request={request} /> : null}

      {readOnly ? (
        <p className="mb-4 rounded-xl border border-[#c7d9f5] bg-[#eef4ff] px-4 py-3 text-[13px] leading-5 text-[#1e4a94]">
          Your college is read-only right now, but you can still send your renewal here.
          Renewing is how your college opens again.
        </p>
      ) : null}

      <div className={`${CARD} mb-4 p-4`}>
        <SectionTitle>What happens to students you untick</SectionTitle>
        <Body className="mt-1">
          Untick a student who is not carrying on and choose Graduated or Left. They keep
          their old records. They lose college access only after CareerBOT confirms your
          payment and the current seat year ends on {formatDay(data.for_period_end)}.
          Until then nothing changes for them.
        </Body>
        {data.skipped_years > 0 ? (
          <Body className="mt-2">
            Your college missed {data.skipped_years === 1 ? 'a seat year' : `${data.skipped_years} seat years`}.
            You pay only for the new year.
          </Body>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <section className="min-w-0">
          <RenewalStudentTable
            students={data.students}
            leavers={leavers}
            editable={editable}
            onToggle={toggle}
            onChoose={choose}
          />
          {truncated ? (
            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] leading-4 text-amber-900" data-testid="renewal-truncated">
              <p>
                Your college has more students ({formatCount(data.students_total)}) than this list
                can show. The first {formatCount(data.students.length)} are listed; everyone else
                carries on unless already marked as leaving.
              </p>
              {offListLeavers > 0 ? (
                <p className="mt-1">
                  {formatCount(offListLeavers)} {offListLeavers === 1 ? 'student' : 'students'} marked
                  as leaving in your request {offListLeavers === 1 ? 'is' : 'are'} not in this list.
                  They stay marked as leaving when you resubmit.
                </p>
              ) : null}
              <p className="mt-1">
                To mark a student who is not listed, contact CareerBOT.
              </p>
            </div>
          ) : null}
        </section>

        <aside className="min-w-0">
          <RenewalSummary
            totals={totals}
            pricePerSeatPaise={data.price_per_seat_paise}
            gstPercent={data.gst_percent}
            payment={data.payment}
            newPeriodEnd={data.new_period_end}
            extraSeatsText={extraSeatsText}
            extraSeatsError={extraSeatsValid ? undefined : 'Enter a whole number, 0 or more.'}
            onExtraSeatsChange={setExtraSeatsText}
            editable={editable}
            stored={request}
          />

          {editable ? (
            <div className="mt-4">
              {error ? (
                <ErrorNotice error={error} className="mb-3" />
              ) : null}
              {priceMissing ? (
                <p className="mb-3 text-[12px] text-amber-800">{ERROR_MESSAGES.RENEWAL_PRICE_NOT_SET}</p>
              ) : null}
              <Button
                type="submit"
                variant="default"
                size="md"
                disabled={blocked || submitting || !extraSeatsValid || priceMissing}
                className="w-full"
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
                    Sending
                  </>
                ) : request ? (
                  <>
                    <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
                    Resubmit renewal
                  </>
                ) : (
                  'Submit renewal'
                )}
              </Button>
            </div>
          ) : null}
        </aside>
      </div>
    </form>
  );
}

function RequestStatus({ request }: { request: RenewalRequestView }) {
  const titleTemplate = RENEWAL_STATUS_TITLES[request.status] ?? request.status;
  const date = request.status === 'applied'
    ? formatDay(request.new_period_end)
    : formatDayAfter(request.for_period_end);
  const title = titleTemplate.replace('{date}', date);
  const body = RENEWAL_STATUS_BODIES[request.status];
  const shortfall = request.seats_shortfall ?? 0;

  return (
    <div className={`${CARD} mb-4 p-4`} data-testid="renewal-status">
      <SectionTitle>{title}</SectionTitle>
      {body ? <Body className="mt-1">{body}</Body> : null}
      {shortfall > 0 ? (
        <p className="mt-2 text-[13px] font-medium text-amber-800">
          {renewalShortfallMessage(shortfall)}
        </p>
      ) : null}
    </div>
  );
}

export default function RenewalPage() {
  return (
    <RoleGuard capability="renew_seats">
      <Renewal />
    </RoleGuard>
  );
}
