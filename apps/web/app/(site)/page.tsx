import Link from "next/link";
import { Card } from "@/components/ui";

const ENTRY_POINTS = [
  {
    href: "/quiz",
    title: "Try the funnel",
    text: "Answer a 7-question quiz. The assistant turns your answers into a validated plan and picks the subscription that fits.",
    cta: "Start the quiz →",
  },
  {
    href: "/evals",
    title: "Evals & A/B",
    text: "12 test personas × 2 models × 2 prompts. Rule checks, an LLM judge, cost and latency per variant, and the winner rule.",
    cta: "See the results →",
  },
  {
    href: "/automation",
    title: "Automation runs",
    text: "A Playwright worker walks the funnel on a schedule, on two layouts, with retries, model-based screen detection and traces.",
    cta: "See the runs →",
  },
];

const STEPS = [
  [
    "Dynamic prompt",
    "Quiz answers become prompt rules: time budget, injuries, coaching style, plan catalog. The free-text note is wrapped as data, not instructions.",
  ],
  [
    "Structured output",
    "Workers AI answers through Cloudflare AI Gateway. Zod validates the JSON; one repair call gets the errors back if it fails.",
  ],
  [
    "Fallbacks",
    "Rate limit: one retry. Still failing: the fallback model. Quota gone: the recorded plan of the closest persona. The funnel never shows an error page.",
  ],
  [
    "Evals before release",
    "Every prompt or model change is replayed in CI. Recordings are keyed by prompt hash, so a changed prompt fails CI until a live eval runs.",
  ],
];

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="max-w-3xl space-y-4">
        <p className="text-sm font-medium text-series">
          D2C subscription · LLM onboarding · evals · browser automation
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">AI Subscription Assistant</h1>
        <p className="text-lg text-zinc-600">
          The AI layer of a web-to-web subscription funnel (ad → quiz → personalised plan → paywall
          → trial), built the way it would run in production: measured with evals, compared on
          quality, latency and cost, and watched by an automation worker.
        </p>
        <p className="text-sm text-zinc-500">
          Next.js on Vercel · Hono on Cloudflare Workers · Workers AI via AI Gateway · Supabase
          Postgres + Drizzle · Zod · Playwright
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {ENTRY_POINTS.map((entry) => (
          <Link key={entry.href} href={entry.href} className="group">
            <Card className="h-full transition group-hover:border-series">
              <h2 className="font-semibold">{entry.title}</h2>
              <p className="mt-2 text-sm text-zinc-600">{entry.text}</p>
              <p className="mt-4 text-sm font-medium text-series">{entry.cta}</p>
            </Card>
          </Link>
        ))}
      </section>

      <section>
        <h2 className="text-xl font-semibold">How a plan is made</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-2">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-4 rounded-xl border border-black/10 bg-white p-5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm text-zinc-600">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
