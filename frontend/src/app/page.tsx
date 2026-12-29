import IRCTCCancellationCalculator from '../components/IRCTCCancellation';

export default function Home() {
  return (
    <main className="min-h-screen bg-stone-50">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
        <header className="mx-auto mb-6 max-w-md text-center">
          <h1 className="text-sm font-medium text-stone-500">IRCTC Cancellation Calculator</h1>
        </header>
        <IRCTCCancellationCalculator />
      </div>
    </main>
  );
}
