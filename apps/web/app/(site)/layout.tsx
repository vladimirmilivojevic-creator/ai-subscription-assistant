import Link from "next/link";
import { ApiStatus } from "@/components/api-status";

const LINKS = [
  { href: "/quiz", label: "Funnel demo" },
  { href: "/evals", label: "Evals & A/B" },
  { href: "/automation", label: "Automation runs" },
];

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-black/10 bg-white">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
          <Link href="/" className="font-semibold tracking-tight">
            AI Subscription Assistant
          </Link>
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-zinc-600 hover:text-zinc-950"
            >
              {link.label}
            </Link>
          ))}
          <div className="ml-auto">
            <ApiStatus />
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">{children}</main>
      <footer className="border-t border-black/10 py-6 text-center text-sm text-zinc-500">
        Built by Vladimir Milivojevic ·{" "}
        <a
          className="underline"
          href="https://github.com/vladimirmilivojevic-creator/ai-subscription-assistant"
        >
          source on GitHub
        </a>{" "}
        · Pathly is a fictional brand used for the demo.
      </footer>
    </>
  );
}
