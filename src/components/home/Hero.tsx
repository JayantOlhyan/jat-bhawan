import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { brand, heroBuilding, JHAROKHA_ARCH, JHAROKHA_INNER, JHAROKHA_MASK_STYLE } from "@/lib/brand";
import { inaugurationPassed } from "@/lib/inauguration";
import { HeroMotion } from "./HeroMotion";

const ARCH = JHAROKHA_ARCH;

/**
 * The hero: the sky behind, the building (or the arched frame until its
 * cut-out exists) as the main art, drawn in a fixed-aspect box (`.hero-plane`,
 * cropped like object-cover) so it sits in the same place at every width,
 * with no layout shift. Everything is in the server HTML; HeroMotion only adds
 * movement after hydration.
 */
export async function Hero() {
  const t = await getTranslations("Home");
  return (
    <section id="hero" aria-labelledby="hero-title" className="relative isolate overflow-hidden lg:h-[clamp(500px,44vw,700px)]">
      <div data-hero-bg className="absolute inset-0 -z-10 will-change-transform">
        {/* The sky is a soft, low-detail image: a small file upscaled looks the same, loads first, and leaves the H1 as the page's largest paint. */}
        <Image src={brand.heroBg} alt="" fill sizes="(min-width: 1024px) 60vw, 12vw" preload className="object-cover object-[75%_50%]" />
      </div>

      <div className="container-site relative z-10 flex h-full items-center pt-(--space-xl) pb-(--space-md) lg:py-0">
        <div className="max-w-[34rem] lg:w-[46%]">
          <p data-hero-sub className="inline-flex items-center gap-(--space-xs) rounded-(--radius-pill) border border-line bg-ivory px-(--space-sm) py-(--space-3xs) text-sm font-semibold text-maroon">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-brass" />
            {inaugurationPassed(t("inaugurationDate")) ? t("inaugurated") : t("inauguration")}
          </p>
          <h1 id="hero-title" data-hero-title className="mt-(--space-md) max-w-none text-[length:var(--text-h1-hero)] leading-[1.25]">
            <span className="block">{t("titleLine1")}</span>
            <span className="sr-only">, </span>
            <span className="block">{t("titleLine2")}</span>
          </h1>
          <p className="lead mt-(--space-md) text-ink">{t("purpose")}</p>
          <div data-hero-sub className="mt-(--space-lg) flex flex-wrap gap-(--space-sm)">
            {/* Hall first: families looking for a venue are most of the search traffic. */}
            <Link href="/hall" className="btn btn-primary px-(--space-xl) text-lg max-sm:w-full">
              {t("bookHall")}
            </Link>
            <Link href="/donate" className="btn btn-outline bg-ivory/70 px-(--space-xl) text-lg max-sm:w-full">
              {t("donate")}
            </Link>
          </div>
        </div>
      </div>

      <div data-hero-art className="hero-art pointer-events-none relative aspect-[4/3] w-full sm:aspect-[16/10] lg:absolute lg:inset-y-0 lg:inset-x-[max(0px,calc((100%-1920px)/2))] lg:w-auto lg:aspect-auto">
        <div data-hero-tilt className="absolute inset-0">
          <div data-hero-mid className="hero-plane">
            {heroBuilding ? (
              <div className="absolute left-[43%] top-[15%] h-[79%] w-[56%]">
                {/* The phone LCP: high priority so it loads alongside the fonts instead of after them (a preload link alone is fetched at low priority). On phones it shows at about 75vw. */}
                <Image src={heroBuilding} alt={t("buildingAlt")} fill fetchPriority="high" loading="eager" sizes="(min-width: 1024px) 56vw, 75vw" className="object-contain object-bottom" />
              </div>
            ) : (
              <div data-hero-frame className="absolute left-[60%] top-[20%] h-[70%] w-[26%]">
                <svg aria-hidden="true" viewBox="0 0 100 150" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible drop-shadow-[0_10px_18px_rgb(94_64_30/0.22)]">
                  <path d={ARCH} fill="var(--color-sand)" stroke="var(--color-brass)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                </svg>
                {/* The real photo of the front, cut to the inner arch (the mask stretches with the box; the photo keeps its shape). */}
                <div className="absolute inset-0" style={JHAROKHA_MASK_STYLE}>
                  <Image src={brand.heroPhoto} alt={t("buildingAlt")} fill fetchPriority="high" loading="eager" sizes="(min-width: 1024px) 26vw, 50vw" className="object-cover object-[50%_35%]" />
                </div>
                <svg aria-hidden="true" viewBox="0 0 100 150" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                  <path d={ARCH} transform={JHAROKHA_INNER} fill="none" stroke="var(--color-brass)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>
      <HeroMotion />
    </section>
  );
}
