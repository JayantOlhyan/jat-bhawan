import "server-only";
import type { Browser } from "playwright-core";

/**
 * Prints the receipt page (/[locale]/receipt/[id]) to an A4 PDF with headless
 * Chromium, so the PDF matches the page exactly, Devanagari included.
 *  - Netlify / AWS Lambda: @sparticuz/chromium's bundled binary.
 *  - CHROMIUM_PATH set: that browser.
 *  - Otherwise (local dev): Playwright's Chromium (`npx playwright install chromium`).
 */
async function launch(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  if (process.env.CHROMIUM_PATH) return chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const sparticuz = (await import("@sparticuz/chromium")).default;
    return chromium.launch({ executablePath: await sparticuz.executablePath(), args: sparticuz.args, headless: true });
  }
  return chromium.launch();
}

export async function renderReceiptPdf(origin: string, id: string, locale: "hi" | "en"): Promise<Buffer> {
  return renderPagePdf(`${origin}/${locale}/receipt/${id}`, '[data-testid="receipt"]', { format: "A4" });
}

/** Prints any page of this site to PDF once `selector` is on the page and fonts are loaded. */
export async function renderPagePdf(url: string, selector: string, size: { format: "A4" } | { width: string; height: string }): Promise<Buffer> {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle", timeout: 25_000 });
    await page.waitForSelector(selector, { timeout: 10_000 });
    await page.evaluate(() => document.fonts.ready);
    return await page.pdf({ ...size, printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}
