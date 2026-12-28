import IRCTCCancellationCalculator from '../components/IRCTCCancellation';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
        <header className="mx-auto mb-8 max-w-lg text-center lg:mb-10">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">IRCTC Cancellation Calculator</h1>
          <p className="mt-2 text-sm text-slate-600">
            See how much you&apos;ll get back if you cancel your train ticket, and when the refund drops.
          </p>
        </header>
        <IRCTCCancellationCalculator />
      </div>
    </main>
  );
}
