"use client";

import {
  CalendarDaysIcon,
  HeartIcon,
  LibraryIcon,
  SearchIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const MENU: {
  href: string;
  label: string;
  Icon: typeof HeartIcon;
  iconClass?: string;
}[] = [
  { href: "/records", label: "기록", Icon: CalendarDaysIcon },
  { href: "/search", label: "검색", Icon: SearchIcon },
  { href: "/contents", label: "내 콘텐츠", Icon: LibraryIcon },
  { href: "/friends", label: "친구", Icon: UsersIcon },
  {
    href: "/couple",
    label: "연인",
    Icon: HeartIcon,
    iconClass: "fill-red-500 text-red-500",
  },
  { href: "/settings", label: "설정", Icon: SettingsIcon },
];

// Header menu that marks the section the user is in, including its sub-pages.
export function MainNav() {
  const pathname = usePathname();
  return (
    <div className="flex gap-4 text-sm whitespace-nowrap text-muted-foreground">
      {MENU.map(({ href, label, Icon, iconClass }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            // Icon above the label on narrow screens so six items fit one row.
            className="flex flex-col items-center gap-1 border-b-2 border-transparent py-1 sm:flex-row sm:gap-1.5 hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
          >
            <Icon aria-hidden className={cn("size-4", iconClass)} />
            {label}
          </Link>
        );
      })}
    </div>
  );
}
