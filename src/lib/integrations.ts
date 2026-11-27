import "server-only";
import { razorpayConfigured, testPaymentsAllowed } from "./payments/razorpay";
import { smsConfigured, whatsappConfigured } from "./notify/providers";
import { siteUrl } from "./notify";

/** Which outside services are set up (env vars present). Shown on the admin dashboard; no secrets. */
export interface IntegrationStatus {
  razorpay: "live" | "test" | "off";
  razorpayWebhook: boolean;
  testPayments: boolean;
  whatsapp: boolean;
  whatsappBooking: boolean;
  sms: boolean;
  smsReceiptTemplate: boolean;
  smsBookingTemplate: boolean;
  siteUrl: string;
}

export function integrationStatus(): IntegrationStatus {
  const key = process.env.RAZORPAY_KEY_ID ?? "";
  return {
    razorpay: !razorpayConfigured() ? "off" : key.startsWith("rzp_live_") ? "live" : "test",
    razorpayWebhook: !!process.env.RAZORPAY_WEBHOOK_SECRET,
    testPayments: testPaymentsAllowed(),
    whatsapp: whatsappConfigured(),
    whatsappBooking: whatsappConfigured() && !!process.env.WHATSAPP_BOOKING_TEMPLATE,
    sms: smsConfigured(),
    smsReceiptTemplate: smsConfigured() && !!process.env.MSG91_RECEIPT_TEMPLATE_ID,
    smsBookingTemplate: smsConfigured() && !!process.env.MSG91_BOOKING_TEMPLATE_ID,
    siteUrl: siteUrl(),
  };
}
