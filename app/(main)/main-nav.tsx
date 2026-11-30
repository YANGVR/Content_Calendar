"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const MENU = [
  { href: "/records", label: "기록" },
  { href: "/search", label: "검색" },
  { href: "/contents", label: "내 콘텐츠" },
  { href: "/friends", label: "친구" },
  { href: "/couple", label: "연인" },
  { href: "/settings", label: "설정" },
];

// Header menu that marks the section the user is in, including its sub-pages.
export function MainNav() {
  const pathname = usePathname();
  return (
    <div className="flex gap-4 text-sm whitespace-nowrap text-muted-foreground">
      {MENU.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className="border-b-2 border-transparent py-1 hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
