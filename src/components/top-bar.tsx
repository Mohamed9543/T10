import Link from "next/link";
import type { ReactNode } from "react";

export function BrandMark({ className = "" }: { className?: string }) {
  // Four glazed tiles, one lifted: a hand raised in the grid.
  return (
    <svg viewBox="0 0 28 28" aria-hidden className={className}>
      <rect x="1" y="9" width="12" height="12" rx="2.5" fill="currentColor" opacity="0.55" />
      <rect x="15" y="1" width="12" height="12" rx="2.5" fill="#f2b632" />
      <rect x="15" y="15" width="12" height="12" rx="2.5" fill="currentColor" opacity="0.55" />
      <rect x="1" y="23" width="12" height="4" rx="2" fill="currentColor" opacity="0.3" />
    </svg>
  );
}

export function TopBar({ children, compact = false }: { children?: ReactNode; compact?: boolean }) {
  return (
    <header className="on-cobalt bg-cobalt text-on-cobalt">
      <div
        className={`mx-auto flex w-full max-w-[1440px] items-center gap-6 px-5 sm:px-8 ${compact ? "h-16" : "h-[72px]"}`}
      >
        <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-md text-lg font-extrabold tracking-[-0.01em]">
          <BrandMark className="size-7 text-white" />
          À main levée
        </Link>
        {children}
      </div>
    </header>
  );
}

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-md px-1 text-[15px] font-medium text-on-cobalt-2 transition-colors duration-150 hover:text-white"
    >
      {children}
    </Link>
  );
}
