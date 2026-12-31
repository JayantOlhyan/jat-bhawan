export const NAV_ITEMS = [
  { href: "/", key: "home" },
  { href: "/donors", key: "donors" },
  { href: "/hall", key: "hall" },
  { href: "/rooms", key: "rooms" },
  // The desktop bar has room for it only from 1280px (English labels); at 1024–1279px it is reached from the footer and the hall page.
  { href: "/gallery", key: "gallery", xlOnly: true },
  // As the gallery; also linked from the home page while there is any news.
  { href: "/news", key: "news", xlOnly: true },
  { href: "/committee", key: "committee" },
  { href: "/members", key: "members" },
  { href: "/about", key: "about" },
  { href: "/contact", key: "contact" },
] as const;
