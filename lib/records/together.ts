// Marks a content page link so "함께 봤어요" starts checked there.
export function withTogether(href: string) {
  return `${href}${href.includes("?") ? "&" : "?"}together=1`;
}
