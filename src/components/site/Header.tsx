import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DesktopNav } from "./DesktopNav";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MobileMenu } from "./MobileMenu";
import { SiteLogo } from "./SiteLogo";

/**
 * Sticky ivory bar: logo + name, the sections (desktop), the text language
 * toggle and the maroon Donate pill, which stays visible at every width,
 * beside the menu button on phones.
 */
export async function Header() {
  const t = await getTranslations("Nav");
  const tm = await getTranslations("Meta");
  const th = await getTranslations("Home");
  // Phones held sideways (≤ 480px tall): the bar scrolls away so it does not take a fifth of the screen.
  // Once the page scrolls, its hairline gives way to a soft shadow (.site-header in globals.css).
  return (
    <header className="site-header no-print sticky top-0 z-(--z-sticky-nav) border-b border-line bg-ivory [@media(max-height:30rem)_and_(max-width:63.99rem)]:static">
      <div className="container-site flex min-h-16 items-center gap-(--space-xs) py-(--space-xs) min-[23rem]:gap-(--space-sm) lg:min-h-20 lg:gap-(--space-lg)">
        <Link href="/" className="flex min-h-11 min-w-0 shrink items-center gap-(--space-xs) no-underline min-[23rem]:gap-(--space-sm)">
          <SiteLogo size={44} />
          <span className="min-w-0 font-heading text-[1.12rem] leading-tight text-maroon sm:text-[1.3rem] xl:whitespace-nowrap">
            <span className="whitespace-nowrap sm:hidden">{th("titleLine1")}</span>
            <span className="max-sm:hidden">{tm("siteName")}</span>
          </span>
        </Link>
        {/* No min-w-0: the links never shrink below their own width. When space runs short (English, 1024 to about 1090px) the name wraps to two lines instead of the bar running over it. */}
        <div className="hidden flex-1 lg:block">
          <DesktopNav />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-(--space-xs) min-[23rem]:gap-(--space-sm) lg:ml-0">
          <LanguageSwitcher className="max-sm:hidden" />
          <Link href="/donate" className="btn btn-primary min-h-11 px-(--space-lg) max-sm:px-(--space-md) max-[23rem]:px-(--space-sm)" data-testid="header-donate">
            {t("donate")}
          </Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
