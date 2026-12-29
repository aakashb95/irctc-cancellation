"use client"
import { HomeTrain, TrainArt } from "@/components/TrainArt";
import { PNRData, readETicketPdf } from "@/utils/eTicket";
import { fetchPnrStatus } from "@/utils/pnrStatus";
import { downloadReminder, googleCalendarUrl, Reminder } from "@/utils/calendar";
import { chartPreparedAt, istDay, istWhen } from "@/utils/ist";
import { calculatePaymentCharges, calculateRefundAmount, PaymentMethod, paymentMethods } from "@/utils/paymentCalculations";
import { differenceInMinutes, subHours, subMinutes } from 'date-fns';
import { AlertCircle, ArrowRight, CalendarPlus, ChevronDown, FileText, Loader2, RotateCcw } from "lucide-react";
import React, { useEffect, useMemo, useState } from 'react';

const CLASS_NAMES: Record<string, string> = {
  '1A': 'First AC', 'EC': 'Executive Chair Car', '2A': 'AC 2 Tier', 'FC': 'First Class', '3A': 'AC 3 Tier',
  '3E': 'AC 3 Tier Economy', 'CC': 'AC Chair Car', 'SL': 'Sleeper', '2S': 'Second Sitting',
};

// Minimum charge per passenger when cancelling a confirmed ticket.
const FLAT_RATES: Record<string, number> = {
  '1A': 240, 'EC': 240, '2A': 200, 'FC': 200, '3A': 180, '3E': 180, 'CC': 180, 'SL': 120, '2S': 60,
};

interface Slab {
  label: string; // when this fee applies, in plain words
  endsAt: Date;
  basis: string; // how the charge is worked out, e.g. "₹200 × 2 people"
  beforeGst: number;
  charge: number; // what Indian Railways keeps, GST included
  refund: number;
}

const rupees = (amount: number) =>
  amount.toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: amount % 1 ? 2 : 0 });

const when = istWhen;

const NON_AC = new Set(['SL', '2S']);
// AC classes pay 5% GST on top of the cancellation fee.
const withGst = (ticket: PNRData, fee: number) => NON_AC.has(ticket.journeyClass) ? fee : fee * 1.05;

const statusOf = (p: PNRData['passengerList'][number]) => p.currentStatus || p.bookingStatus;

// One RAC or waitlisted passenger puts the whole ticket under the waitlist rule,
// as long as every passenger is cancelled together.
const isWaitlisted = (ticket: PNRData) =>
  ticket.passengerList.some(p => /^(RAC|[A-Z]*WL)/i.test(statusOf(p)));

// Vande Bharat Sleeper and the new Amrit Bharat trains have stricter rules since January 2026.
const hasStrictRules = (ticket: PNRData) =>
  /VANDE ?BHARAT (SL|SLP|SLEEPER)|\bVB SL|AMRIT ?BHARAT/i.test(ticket.trainName);

type Rule = 'waitlist' | 'strict' | 'standard';

const isCancelled = (p: PNRData['passengerList'][number]) => /^CAN/i.test(statusOf(p));

// Tickets the refund timeline doesn't cover get a plain message instead.
const getNotice = (ticket: PNRData): { title: string; body: string } | null => {
  if (ticket.trainCancelled) {
    return { title: 'This train is cancelled', body: 'You get the full fare back automatically. You don\'t need to do anything.' };
  }
  const cancelled = ticket.passengerList.filter(isCancelled).length;
  if (cancelled === ticket.passengerList.length) {
    return { title: 'This ticket is already cancelled', body: 'Check the IRCTC app to see your refund.' };
  }
  if (cancelled > 0) {
    return { title: 'Part of this ticket is already cancelled', body: 'We can\'t work out refunds for part-cancelled tickets yet. The IRCTC app shows the amount when you cancel.' };
  }
  if (ticket.tatkal && !isWaitlisted(ticket)) {
    return { title: 'Confirmed Tatkal tickets get no refund', body: 'Indian Railways keeps the whole fare if you cancel. If the train is cancelled or very late, file a TDR in the IRCTC app.' };
  }
  return null;
};

const getRule = (ticket: PNRData): Rule =>
  isWaitlisted(ticket) ? 'waitlist' : hasStrictRules(ticket) ? 'strict' : 'standard';

const getSlabs = (ticket: PNRData, paymentMethod: PaymentMethod): Slab[] => {
  const fare = ticket.bookingFare;
  const passengers = ticket.passengerList.length;
  const perPerson = (rate: number) => ({
    beforeGst: rate * passengers,
    basis: `${rupees(rate)} × ${passengers} ${passengers === 1 ? 'person' : 'people'}`,
  });
  const share = (part: number) => ({ beforeGst: part * fare, basis: `${part * 100}% of the fare` });
  const flat = perPerson(FLAT_RATES[ticket.journeyClass] ?? 60);
  // 25% or 50% of the fare, but never less than the flat charge.
  const shareOrFlat = (part: number) =>
    part * fare >= flat.beforeGst ? share(part) : { ...flat, basis: `Minimum, ${flat.basis}` };
  const everything = { beforeGst: fare, basis: 'The whole fare', keepAll: true };

  const before = (hours: number) => subHours(ticket.departure, hours);
  // E-tickets can't be cancelled once the first reservation chart is made, so the
  // last refund window closes then, even where the rules give a later cut-off.
  const chart = chartPreparedAt(ticket.departure);
  const until = (date: Date) => (date < chart ? date : chart);

  const steps: { label: string; endsAt: Date; beforeGst: number; basis: string; keepAll?: boolean }[] = {
    waitlist: [
      { label: 'More than 30 minutes before', endsAt: subMinutes(ticket.departure, 30), ...perPerson(60) },
      { label: 'Less than 30 minutes before', endsAt: ticket.departure, ...everything },
    ],
    strict: [
      { label: 'More than 3 days before', endsAt: until(before(72)), ...share(0.25) },
      { label: 'Until the chart is made', endsAt: until(before(8)), ...share(0.5) },
      { label: 'After the chart is made', endsAt: ticket.departure, ...everything },
    ],
    standard: [
      { label: 'More than 2 days before', endsAt: until(before(48)), ...flat },
      { label: '2 days to 12 hours before', endsAt: until(before(12)), ...shareOrFlat(0.25) },
      { label: 'Until the chart is made', endsAt: chart, ...shareOrFlat(0.5) },
      { label: 'After the chart is made', endsAt: ticket.departure, ...everything },
    ],
  }[getRule(ticket)];

  // A stage that the chart cuts off before it starts never happens.
  return steps.filter((step, i) => i === 0 || step.endsAt > steps[i - 1].endsAt).map(({ label, endsAt, beforeGst, basis, keepAll }) => {
    const charge = keepAll ? fare : Math.min(fare, withGst(ticket, beforeGst));
    return {
      label,
      endsAt,
      basis,
      beforeGst: Math.min(beforeGst, charge),
      charge,
      refund: Math.max(0, calculateRefundAmount(fare, charge, paymentMethod)),
    };
  });
};

const RULES_URL = 'https://contents.irctc.co.in/en/RefundCancellationRules.pdf';

const Row = ({ label, note, amount }: { label: string; note?: string; amount: string }) => (
  <div className="flex justify-between gap-4 text-stone-600">
    <dt>
      {label}
      {note && <span className="block text-xs text-stone-400">{note}</span>}
    </dt>
    <dd translate="no" className="shrink-0">{amount}</dd>
  </div>
);

const RULE_NOTES: Record<Rule, string> = {
  waitlist: 'RAC and waiting list tickets only lose ₹60 per person.',
  strict: 'Vande Bharat Sleeper and Amrit Bharat tickets lose a quarter of the fare, then half. Once the chart is made, you can\'t cancel.',
  standard: 'Confirmed tickets lose a flat charge, then a quarter of the fare, then half. Once the chart is made, you can\'t cancel.',
};

const IRCTCCancellationCalculator: React.FC = () => {
  const [ticket, setTicket] = useState<PNRData | null>(null);
  const [error, setError] = useState<{ message: string; source: 'pnr' | 'pdf' } | null>(null);
  const [loading, setLoading] = useState<'pnr' | 'pdf' | null>(null);
  const isLoading = loading !== null;
  const [isDragging, setIsDragging] = useState(false);
  const [pnr, setPnr] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(paymentMethods[0]);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const load = async (source: 'pnr' | 'pdf', read: () => Promise<PNRData>) => {
    setError(null);
    setLoading(source);
    try {
      setTicket(await read());
    } catch (error) {
      setError({ message: error instanceof Error ? error.message : "We couldn't read this ticket.", source });
    } finally {
      setLoading(null);
    }
  };

  const readTicket = (file: File | undefined) => {
    if (file) load('pdf', () => readETicketPdf(file));
  };

  useEffect(() => {
    if (ticket) return;
    const over = (e: DragEvent) => { e.preventDefault(); setIsDragging(true); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setIsDragging(false); };
    const drop = (e: DragEvent) => { e.preventDefault(); setIsDragging(false); readTicket(e.dataTransfer?.files[0]); };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  });

  const slabs = useMemo(() => ticket ? getSlabs(ticket, paymentMethod) : [], [ticket, paymentMethod]);
  const current = slabs.find(slab => now < slab.endsAt);
  const next = current && slabs[slabs.indexOf(current) + 1];

  const pdfInput = (
    <input
      type="file"
      accept="application/pdf"
      className="sr-only"
      disabled={isLoading}
      onChange={(e) => { readTicket(e.target.files?.[0]); e.target.value = ''; }}
    />
  );

  // A failed PNR lookup (wrong PNR, or ConfirmTkt down or blocking us) offers the PDF right away.
  const errorAlert = error && (
    <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">
      <p className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        {error.message}
      </p>
      {error.source === 'pnr' && (
        <label className="mt-3 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-white font-medium text-stone-900 ring-1 ring-inset ring-rose-200 hover:bg-rose-100/40">
          <FileText className="h-4 w-4" />
          Upload e-ticket PDF instead
          {pdfInput}
        </label>
      )}
    </div>
  );

  if (!ticket) {
    return (
      <div className="mx-auto max-w-md space-y-5">
        {isDragging && (
          <div className="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-stone-400 bg-stone-50/90 text-lg font-medium text-stone-700">
            Drop your e-ticket PDF
          </div>
        )}
        <div className="pb-3 text-center">
          <HomeTrain />
          <h2 className="mt-8 text-balance text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
            Cancelling a train ticket shouldn&apos;t need maths.
          </h2>
          <p className="mt-3 text-balance text-stone-500">Enter your PNR. We&apos;ll tell you what you get back, and by when.</p>
        </div>
        <form
          onSubmit={(e) => { e.preventDefault(); load('pnr', () => fetchPnrStatus(pnr)); }}
          className="flex gap-2"
        >
          <input
            aria-label="PNR number"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Enter your 10-digit PNR"
            value={pnr}
            onChange={(e) => setPnr(e.target.value.replace(/\D/g, '').slice(0, 10))}
            className="h-12 min-w-0 flex-1 rounded-xl bg-white px-4 text-lg tracking-wider text-stone-900 shadow-sm ring-1 ring-black/10 placeholder:text-base placeholder:tracking-normal placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-stone-900"
          />
          <button
            type="submit"
            disabled={pnr.length !== 10 || isLoading}
            className="flex h-12 items-center gap-2 rounded-xl bg-stone-900 px-5 font-medium text-white transition-colors hover:bg-stone-800 disabled:bg-stone-200 disabled:text-stone-500"
          >
            {loading === 'pnr' && <Loader2 className="h-4 w-4 animate-spin" />}
            Check
          </button>
        </form>

        {errorAlert}

        {error?.source !== 'pnr' && (
          <label
            className={`flex cursor-pointer items-center justify-center gap-2 text-sm text-stone-500 transition-colors hover:text-stone-900 ${isDragging ? 'text-stone-900' : ''}`}
          >
            {loading === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            <span key={loading ?? 'idle'} className="underline decoration-stone-300 underline-offset-4">{loading === 'pdf' ? 'Reading your ticket…' : 'or upload your e-ticket PDF'}</span>
            {pdfInput}
          </label>
        )}
        <p className="text-center text-xs text-stone-400">Your PDF is read on your device. It isn&apos;t sent anywhere.</p>
      </div>
    );
  }

  const departed = !current;
  const notice = getNotice(ticket) ?? (departed
    ? { title: 'This train has left', body: 'You can only ask for a refund with a TDR in the IRCTC app.' }
    : null);
  // A reminder only helps when there's time for its alert, two hours before the deadline.
  const canRemind = Boolean(current && next && differenceInMinutes(current.endsAt, now) > 150);
  // The payment fee can't take the refund below zero, so show only the part that applies.
  const shownPaymentFee = current
    ? Math.min(calculatePaymentCharges(ticket.bookingFare, paymentMethod), ticket.bookingFare - current.charge)
    : 0;
  const reminder: Reminder | null = current && next ? {
    title: `Cancel train ${ticket.trainNumber} to get ${rupees(current.refund)} back`,
    details: `PNR ${ticket.pnrNumber}, ${ticket.from.code} to ${ticket.to.code} on ${istDay(ticket.departure)}. `
      + `Cancel on IRCTC by ${when(current.endsAt)}. After that, you get ${rupees(next.refund)}.`,
    deadline: current.endsAt,
    uid: `${ticket.pnrNumber}-${current.endsAt.getTime()}`,
  } : null;
  const passengers = ticket.passengerList.length;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-black/5">
        <TrainArt trainName={ticket.trainName} />

        <div className="px-6 pt-5 text-center">
          <p className="flex items-center justify-center gap-2 font-semibold text-stone-900">
            <span translate="no">{ticket.from.code}</span> <ArrowRight className="h-4 w-4 text-stone-400" /> <span translate="no">{ticket.to.code}</span>
          </p>
          <p className="mt-0.5 text-sm text-stone-500">
            {ticket.departureTimeUnknown ? istDay(ticket.departure) : when(ticket.departure)}
            {' · '}{CLASS_NAMES[ticket.journeyClass] ?? ticket.journeyClass}
            {' · '}{passengers} {passengers === 1 ? 'person' : 'people'}
            {isWaitlisted(ticket) && ' · RAC / waiting list'}
          </p>
        </div>

        <div className="px-6 pb-6 pt-8 text-center">
          {notice || !current ? (
            <>
              <p className="text-lg font-semibold text-stone-900">{notice?.title}</p>
              <p className="mt-1 text-sm text-stone-500">{notice?.body}</p>
            </>
          ) : (
            <>
              <p className="text-sm text-stone-500">Cancel now and get back</p>
              <p className={`mt-1 text-5xl font-semibold tracking-tight tabular-nums ${current.refund > 0 ? 'text-stone-900' : 'text-rose-700'}`}>
                <span translate="no">{rupees(current.refund)}</span>
              </p>
              <p className="mt-2 text-sm tabular-nums text-stone-400">of <span translate="no">{rupees(ticket.bookingFare)}</span></p>

              {next ? (
                <>
                  <p className="mt-6 text-sm text-stone-600">
                    Drops to <span translate="no" className="font-medium tabular-nums text-stone-900">{rupees(next.refund)}</span> after {when(current.endsAt)}
                  </p>
                  {canRemind && reminder && <>
                  <button
                    onClick={() => downloadReminder(reminder)}
                    className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-stone-900 text-sm font-medium text-white transition-colors hover:bg-stone-800"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Remind me
                  </button>
                  <a
                    href={googleCalendarUrl(reminder)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block text-xs text-stone-500 underline decoration-stone-300 underline-offset-4 hover:text-stone-900"
                  >
                    Use Google Calendar instead
                  </a>
                  </>}
                </>
              ) : (
                <p className="mt-6 text-sm text-stone-600">It&apos;s too late to get money back.</p>
              )}
            </>
          )}
        </div>

        {!notice && <details className="group border-t border-stone-100">
          <summary className="flex cursor-pointer list-none items-center justify-center gap-1 py-4 text-sm text-stone-500 hover:text-stone-900 [&::-webkit-details-marker]:hidden">
            See all charges
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-6 px-6 pb-6 text-sm">
            {current && (
              <div>
                <p className="mb-3 text-xs font-medium uppercase tracking-wider text-stone-400">If you cancel now</p>
                <dl className="space-y-2 tabular-nums">
                  <Row label="Ticket fare" amount={rupees(ticket.bookingFare)} />
                  <Row label="Cancellation charge" note={current.basis} amount={`− ${rupees(current.beforeGst)}`} />
                  {current.charge > current.beforeGst && (
                    <Row label="GST, 5% of the charge" amount={`− ${rupees(current.charge - current.beforeGst)}`} />
                  )}
                  {shownPaymentFee > 0 && (
                    <Row label={`${paymentMethod.name} fee`} amount={`− ${rupees(shownPaymentFee)}`} />
                  )}
                  <div className="flex justify-between gap-4 border-t border-stone-100 pt-2 font-medium text-stone-900">
                    <dt>You get back</dt>
                    <dd translate="no">{rupees(current.refund)}</dd>
                  </div>
                </dl>
              </div>
            )}
            <div>
              <p className="mb-3 text-xs font-medium uppercase tracking-wider text-stone-400">If you wait</p>
              <ul className="space-y-3">
                {slabs.map((slab, index) => {
                  const isPast = now >= slab.endsAt;
                  return (
                    <li key={slab.label} className={`flex items-baseline justify-between gap-4 ${isPast ? 'text-stone-400' : slab === current ? 'font-medium text-stone-900' : 'text-stone-600'}`}>
                      <span>{index === slabs.length - 1 ? slab.label : `Until ${when(slab.endsAt)}`}</span>
                      <span translate="no" className="shrink-0 tabular-nums">{rupees(slab.refund)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="flex items-center justify-between border-t border-stone-100 pt-4 text-stone-600">
              <label htmlFor="payment">Paid with</label>
              <select
                id="payment"
                value={paymentMethod.name}
                onChange={(e) => setPaymentMethod(paymentMethods.find(m => m.name === e.target.value) ?? paymentMethods[0])}
                className="rounded-md bg-stone-100 py-1 pl-2.5 pr-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-400"
              >
                {paymentMethods.map((method) => <option key={method.name} value={method.name}>{method.name}</option>)}
              </select>
            </div>
            <p className="text-xs leading-relaxed text-stone-400">
              {RULE_NOTES[getRule(ticket)]}{' '}
              <a
                href={RULES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-stone-300 underline-offset-2 hover:text-stone-700"
              >
                Read IRCTC&apos;s refund rules
              </a>
            </p>
          </div>
        </details>}
      </section>

      <button
        onClick={() => { setTicket(null); setError(null); setPnr(''); }}
        className="mx-auto flex items-center gap-2 py-2 text-sm text-stone-500 hover:text-stone-900"
      >
        <RotateCcw className="h-4 w-4" />
        Check another ticket
      </button>
    </div>
  );
};

export default IRCTCCancellationCalculator;
