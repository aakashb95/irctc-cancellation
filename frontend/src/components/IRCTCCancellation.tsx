"use client"
import { TrainArt } from "@/components/TrainArt";
import { PNRData, readETicketPdf } from "@/utils/eTicket";
import { fetchPnrStatus } from "@/utils/pnrStatus";
import { calculatePaymentCharges, calculateRefundAmount, PaymentMethod, paymentMethods } from "@/utils/paymentCalculations";
import { differenceInHours, differenceInMinutes, format, subHours, subMinutes } from 'date-fns';
import { AlertCircle, ArrowRight, FileText, Loader2, RotateCcw } from "lucide-react";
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
  label: string;
  endsAt: Date;
  charge: number;
  refund: number;
}

const rupees = (amount: number) =>
  amount.toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: amount % 1 ? 2 : 0 });

const timeUntil = (date: Date, now: Date) => {
  const hours = differenceInHours(date, now);
  if (hours >= 48) return `${Math.floor(hours / 24)} days ${hours % 24} h`;
  if (hours >= 1) return `${hours} h ${differenceInMinutes(date, now) % 60} min`;
  return `${differenceInMinutes(date, now)} min`;
};

// RAC and waitlisted passengers pay only clerkage: ₹60 each, plus 5% GST in AC classes.
const CLERKAGE = 60;
const NON_AC = new Set(['SL', '2S']);

const statusOf = (p: PNRData['passengerList'][number]) => p.currentStatus || p.bookingStatus;

// One RAC or waitlisted passenger puts the whole ticket under the clerkage rule,
// as long as every passenger is cancelled together.
const isWaitlisted = (ticket: PNRData) =>
  ticket.passengerList.some(p => /^(RAC|[A-Z]*WL)/i.test(statusOf(p)));

const getSlabs = (ticket: PNRData, paymentMethod: PaymentMethod): Slab[] => {
  const fare = ticket.bookingFare;
  const passengers = ticket.passengerList.length;
  const refundAfter = (charge: number) => Math.max(0, calculateRefundAmount(fare, charge, paymentMethod));

  if (isWaitlisted(ticket)) {
    const clerkage = CLERKAGE * (NON_AC.has(ticket.journeyClass) ? 1 : 1.05) * passengers;
    return [
      { label: 'Up to 30 minutes before departure', endsAt: subMinutes(ticket.departure, 30), charge: clerkage },
      { label: 'Last 30 minutes before departure', endsAt: ticket.departure, charge: fare },
    ].map(slab => ({ ...slab, refund: refundAfter(slab.charge) }));
  }

  const flat = (FLAT_RATES[ticket.journeyClass] ?? 60) * passengers;
  return [
    { label: 'More than 48 hours before departure', hoursBefore: 48, charge: flat },
    { label: '48 to 12 hours before departure', hoursBefore: 12, charge: Math.max(0.25 * fare, flat) },
    { label: '12 to 4 hours before departure', hoursBefore: 4, charge: Math.max(0.5 * fare, flat) },
    { label: 'Less than 4 hours before departure', hoursBefore: 0, charge: fare },
  ].map(({ label, hoursBefore, charge }) => ({
    label,
    endsAt: subHours(ticket.departure, hoursBefore),
    charge,
    refund: refundAfter(charge),
  }));
};

const statusColor = (status: string) =>
  /^CNF/i.test(status) ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
    : /^RAC/i.test(status) ? 'bg-amber-50 text-amber-700 ring-amber-200'
      : 'bg-rose-50 text-rose-700 ring-rose-200';

const IRCTCCancellationCalculator: React.FC = () => {
  const [ticket, setTicket] = useState<PNRData | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      setError(error instanceof Error ? error.message : "Couldn't read this ticket.");
    } finally {
      setLoading(null);
    }
  };

  const readTicket = (file: File | undefined) => {
    if (file) load('pdf', () => readETicketPdf(file));
  };

  const slabs = useMemo(() => ticket ? getSlabs(ticket, paymentMethod) : [], [ticket, paymentMethod]);
  const current = slabs.find(slab => now < slab.endsAt);
  const next = current && slabs[slabs.indexOf(current) + 1];

  const errorAlert = error && (
    <div className="flex gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{error}</p>
    </div>
  );

  if (!ticket) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <form
          onSubmit={(e) => { e.preventDefault(); load('pnr', () => fetchPnrStatus(pnr)); }}
          className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
        >
          <label htmlFor="pnr" className="text-sm font-medium text-slate-700">PNR number</label>
          <div className="mt-2 flex gap-2">
            <input
              id="pnr"
              inputMode="numeric"
              autoComplete="off"
              placeholder="10-digit PNR"
              value={pnr}
              onChange={(e) => setPnr(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="h-12 min-w-0 flex-1 rounded-xl border border-slate-200 px-4 text-lg tracking-widest text-slate-900 placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={pnr.length !== 10 || isLoading}
              className="flex h-12 items-center gap-2 rounded-xl bg-indigo-600 px-5 font-semibold text-white transition-colors hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500"
            >
              {loading === 'pnr' && <Loader2 className="h-4 w-4 animate-spin" />}
              Check
            </button>
          </div>
        </form>

        {errorAlert}

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
        </div>

        <label
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => { e.preventDefault(); setIsDragging(false); readTicket(e.dataTransfer.files[0]); }}
          className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed bg-white px-5 py-4 transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 ${isDragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300'}`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
            {loading === 'pdf' ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-slate-900">Upload your e-ticket PDF</span>
            <span className="block text-xs text-slate-500">The ERS that IRCTC emails you. Read on your device, never uploaded.</span>
          </span>
          <input
            type="file"
            accept="application/pdf"
            className="sr-only"
            disabled={isLoading}
            onChange={(e) => { readTicket(e.target.files?.[0]); e.target.value = ''; }}
          />
        </label>
      </div>
    );
  }

  const departed = !current;

  const checkAnother = (visibility: string) => (
    <button
      onClick={() => { setTicket(null); setError(null); setPnr(''); }}
      className={`${visibility} w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-medium text-indigo-600 hover:bg-indigo-50`}
    >
      <RotateCcw className="h-4 w-4" />
      Check another ticket
    </button>
  );

  return (
    <div className="mx-auto grid max-w-2xl gap-4 lg:max-w-none lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-6">
      <div className="space-y-4 lg:sticky lg:top-6">
      {/* Ticket */}
      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <TrainArt trainName={ticket.trainName} />
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">{ticket.trainName}</p>
            <p className="text-sm text-slate-500">{ticket.trainNumber} · PNR {ticket.pnrNumber}</p>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            {CLASS_NAMES[ticket.journeyClass] ?? ticket.journeyClass}
          </span>
        </div>

        <div className="flex items-center gap-3 px-5 py-5">
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-bold tracking-tight text-slate-900">{ticket.from.code}</p>
            <p className="truncate text-xs text-slate-500">{ticket.from.name}</p>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-slate-400" />
          <div className="min-w-0 flex-1 text-right">
            <p className="text-2xl font-bold tracking-tight text-slate-900">{ticket.to.code}</p>
            <p className="truncate text-xs text-slate-500">{ticket.to.name}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-dashed border-slate-200 px-5 py-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Departs</p>
            <p className="font-medium text-slate-900">
              {ticket.departureTimeUnknown
                ? format(ticket.departure, 'EEE, d MMM yyyy')
                : format(ticket.departure, 'EEE, d MMM · h:mm\u00a0a')}
            </p>
            {ticket.departureTimeUnknown && <p className="text-xs text-amber-700">Time not printed on ticket</p>}
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Ticket fare</p>
            <p className="font-medium text-slate-900">{rupees(ticket.bookingFare)}</p>
          </div>
        </div>

        <ul className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4">
          {ticket.passengerList.map((passenger) => (
            <li key={passenger.passengerSerialNumber} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-600">Passenger {passenger.passengerSerialNumber}</span>
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${statusColor(statusOf(passenger))}`}>
                {statusOf(passenger)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {checkAnother('hidden lg:flex')}
      </div>

      <div className="space-y-4">
      {/* Refund now */}
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        {departed ? (
          <>
            <p className="text-sm font-medium text-slate-500">This train has departed</p>
            <p className="mt-1 text-sm text-slate-600">Online cancellation is closed. For a refund after departure, file a TDR on IRCTC.</p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-slate-500">If you cancel now, you get back</p>
            <p className={`mt-1 text-4xl font-bold tracking-tight ${current.refund > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {rupees(current.refund)}
            </p>
            <p className="mt-2 text-sm text-slate-600">
              {next
                ? <>Drops to <span className="font-semibold text-slate-900">{rupees(next.refund)}</span> in {timeUntil(current.endsAt, now)}, at {format(current.endsAt, 'd MMM, h:mm\u00a0a')}.</>
                : <>Departs in {timeUntil(current.endsAt, now)}.</>}
            </p>
          </>
        )}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="text-sm text-slate-600">Paid with</span>
          <select
            value={paymentMethod.name}
            onChange={(e) => setPaymentMethod(paymentMethods.find(m => m.name === e.target.value) ?? paymentMethods[0])}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {paymentMethods.map((method) => <option key={method.name}>{method.name}</option>)}
          </select>
        </div>
      </section>

      {/* Timeline */}
      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="font-semibold text-slate-900">How your refund drops</h2>
        <ol className="mt-4">
          {slabs.map((slab, index) => {
            const isPast = now >= slab.endsAt;
            const isCurrent = slab === current;
            return (
              <li key={slab.label} className="relative flex gap-4 pb-5 last:pb-0">
                {index < slabs.length - 1 && <span className="absolute left-[7px] top-5 h-full w-px bg-slate-200" />}
                <span className={`relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 ${isCurrent ? 'border-emerald-500 bg-emerald-500 ring-4 ring-emerald-100' : isPast ? 'border-slate-300 bg-slate-200' : 'border-slate-300 bg-white'}`} />
                <div className={`flex min-w-0 flex-1 items-start justify-between gap-3 ${isPast ? 'opacity-50' : ''}`}>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      {isPast ? 'Passed' : `Until ${format(slab.endsAt, 'd MMM, h:mm\u00a0a')}`}
                      {isCurrent && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">NOW</span>}
                    </p>
                    <p className="text-xs text-slate-500">{slab.label}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-semibold ${isPast ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{rupees(slab.refund)}</p>
                    <p className="text-xs text-slate-500">−{rupees(slab.charge)} charge</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
          {isWaitlisted(ticket)
            ? <>Some passengers are RAC or waitlisted, so cancelling every passenger together returns the fare minus ₹60 clerkage each{NON_AC.has(ticket.journeyClass) ? '' : ' plus GST'}. If the ticket is still fully waitlisted when the chart is made, it&apos;s cancelled and refunded this way automatically.</>
            : <>Estimates for confirmed tickets under Indian Railways refund rules.</>}
          {' '}Refunds also leave out the
          {' '}{paymentMethod.name} fee of {rupees(calculatePaymentCharges(ticket.bookingFare, paymentMethod))} and IRCTC&apos;s convenience fee.
        </p>
      </section>
      {checkAnother('flex lg:hidden')}
      </div>
    </div>
  );
};

export default IRCTCCancellationCalculator;
