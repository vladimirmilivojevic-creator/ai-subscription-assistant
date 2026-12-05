import Link from "next/link";
import { Suspense } from "react";
import { Funnel } from "@/components/funnel/funnel";

export const metadata = { title: "Pathly quiz · AI Subscription Assistant" };

/** The funnel page has no site navigation, like a real ad landing page. */
export default function QuizPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-black/10 bg-white px-6 py-3 text-sm">
        <span className="font-semibold">
          Pathly <span className="font-normal text-zinc-500">· demo funnel</span>
        </span>
        <Link href="/" className="text-zinc-500 hover:text-zinc-900">
          ← Project overview
        </Link>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
        {/* useSearchParams (layout and variant) needs a Suspense boundary. */}
        <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
          <Funnel />
        </Suspense>
      </main>
    </div>
  );
}
