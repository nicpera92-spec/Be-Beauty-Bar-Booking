import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifyAdminRequest, requireMaster } from "@/lib/auth";
import { toAdminClientSettings } from "@/lib/publicSettings";
import { invalidateBusinessSettingsCache } from "@/lib/cachedSettings";
import {
  MAX_CANCELLATION_POLICY_LENGTH,
  MAX_CANCELLATION_REFUND_HOURS,
  MIN_CANCELLATION_REFUND_HOURS,
} from "@/lib/cancellationPolicy";
import {
  MAX_BOOKING_ADVANCE_DAYS,
  MIN_BOOKING_ADVANCE_DAYS,
  normalizeBookingCutoffTime,
  normalizeBookingMinAdvanceDays,
} from "@/lib/bookingLeadPolicy";
import { normalizeHiddenBookingMonths } from "@/lib/bookingMonthFilter";

export async function GET(req: NextRequest) {
  const staff = await verifyAdminRequest(req);
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const settings = await prisma.businessSettings.findUnique({
    where: { id: "default" },
  });
  if (!settings) {
    return NextResponse.json({ error: "Settings not found" }, { status: 404 });
  }
  return NextResponse.json(toAdminClientSettings(settings as unknown as Record<string, unknown>));
}

export async function PATCH(req: NextRequest) {
  const master = await requireMaster(req);
  if (!master) {
    return NextResponse.json({ error: "Only the master account can change business settings" }, { status: 403 });
  }

  const body = await req.json();
  const {
    businessName,
    businessEmail,
    businessAddress,
    instagramHandle,
    defaultDepositAmount,
    defaultPrice,
    openTime,
    closeTime,
    slotInterval,
    stripeSecretKey,
    stripeWebhookSecret,
    smsNotificationFee,
    primaryColor,
    secondaryColor,
    notificationMessages,
    waitlistEnabled,
    rebookReminderEnabled,
    rebookReminderDaysAfter,
    cancellationRefundHours,
    cancellationPolicy,
    bookingMinAdvanceDays,
    bookingCutoffTime,
    hiddenBookingMonths,
    reviewRequestEnabled,
    googleReviewUrl,
    dailyScheduleEnabled,
  } = body;

  const hexColor = /^#[0-9a-fA-F]{6}$/;
  const data: Record<string, unknown> = {};
  if (primaryColor != null) {
    if (!hexColor.test(String(primaryColor))) {
      return NextResponse.json({ error: "Invalid primary colour" }, { status: 400 });
    }
    data.primaryColor = String(primaryColor);
  }
  if (secondaryColor != null) {
    if (!hexColor.test(String(secondaryColor))) {
      return NextResponse.json({ error: "Invalid secondary colour" }, { status: 400 });
    }
    data.secondaryColor = String(secondaryColor);
  }
  if (businessName != null) data.businessName = businessName;
  if (businessEmail != null) data.businessEmail = businessEmail === "" ? null : businessEmail;
  if (businessAddress != null) {
    const address = String(businessAddress).trim();
    if (address.length > 300) {
      return NextResponse.json({ error: "Address is too long" }, { status: 400 });
    }
    data.businessAddress = address === "" ? null : address;
  }
  if (instagramHandle != null) data.instagramHandle = instagramHandle === "" ? null : instagramHandle;
  if (defaultDepositAmount != null) data.defaultDepositAmount = defaultDepositAmount === "" ? null : Number(defaultDepositAmount);
  if (defaultPrice != null) data.defaultPrice = defaultPrice === "" ? null : Number(defaultPrice);
  const timeRegex = /^\d{2}:00$/; // only full hours allowed, e.g. 09:00
  if (openTime != null) {
    const t = String(openTime);
    if (!timeRegex.test(t)) {
      return NextResponse.json(
        { error: "Open time must be a whole hour, e.g. 09:00" },
        { status: 400 }
      );
    }
    data.openTime = t;
  }
  if (closeTime != null) {
    const t = String(closeTime);
    if (!timeRegex.test(t)) {
      return NextResponse.json(
        { error: "Close time must be a whole hour, e.g. 17:00" },
        { status: 400 }
      );
    }
    data.closeTime = t;
  }
  if (slotInterval != null) data.slotInterval = Number(slotInterval);
  // Only update Stripe keys if a new value is provided (empty string means clear, undefined means don't change)
  if (stripeSecretKey !== undefined) {
    data.stripeSecretKey = stripeSecretKey === "" ? null : stripeSecretKey;
  }
  if (stripeWebhookSecret !== undefined) {
    data.stripeWebhookSecret = stripeWebhookSecret === "" ? null : stripeWebhookSecret;
  }
  if (smsNotificationFee != null) data.smsNotificationFee = Number(smsNotificationFee);
  if (waitlistEnabled !== undefined) data.waitlistEnabled = Boolean(waitlistEnabled);
  if (rebookReminderEnabled !== undefined) {
    data.rebookReminderEnabled = Boolean(rebookReminderEnabled);
  }
  if (rebookReminderDaysAfter != null) {
    const days = Number(rebookReminderDaysAfter);
    if (!Number.isFinite(days) || days < 7 || days > 365) {
      return NextResponse.json(
        { error: "Rebook reminder days must be between 7 and 365" },
        { status: 400 }
      );
    }
    data.rebookReminderDaysAfter = Math.round(days);
  }
  if (cancellationRefundHours != null) {
    const hours = Number(cancellationRefundHours);
    if (
      !Number.isFinite(hours) ||
      hours < MIN_CANCELLATION_REFUND_HOURS ||
      hours > MAX_CANCELLATION_REFUND_HOURS
    ) {
      return NextResponse.json(
        {
          error: `Refund window must be between ${MIN_CANCELLATION_REFUND_HOURS} and ${MAX_CANCELLATION_REFUND_HOURS} hours`,
        },
        { status: 400 }
      );
    }
    data.cancellationRefundHours = Math.round(hours);
  }
  if (cancellationPolicy !== undefined) {
    if (cancellationPolicy !== null && typeof cancellationPolicy !== "string") {
      return NextResponse.json({ error: "Invalid cancellation policy" }, { status: 400 });
    }
    if (typeof cancellationPolicy === "string" && cancellationPolicy.length > MAX_CANCELLATION_POLICY_LENGTH) {
      return NextResponse.json({ error: "Cancellation policy is too long" }, { status: 400 });
    }
    data.cancellationPolicy = cancellationPolicy?.trim() ? cancellationPolicy.trim() : null;
  }
  if (bookingMinAdvanceDays != null) {
    const days = Number(bookingMinAdvanceDays);
    if (
      !Number.isFinite(days) ||
      days < MIN_BOOKING_ADVANCE_DAYS ||
      days > MAX_BOOKING_ADVANCE_DAYS
    ) {
      return NextResponse.json(
        {
          error: `Booking advance must be between ${MIN_BOOKING_ADVANCE_DAYS} and ${MAX_BOOKING_ADVANCE_DAYS} days`,
        },
        { status: 400 }
      );
    }
    data.bookingMinAdvanceDays = normalizeBookingMinAdvanceDays(days);
  }
  if (bookingCutoffTime != null) {
    const raw = String(bookingCutoffTime).trim();
    if (!/^\d{1,2}:\d{2}$/.test(raw)) {
      return NextResponse.json(
        { error: "Cut-off time must look like 18:00" },
        { status: 400 }
      );
    }
    data.bookingCutoffTime = normalizeBookingCutoffTime(raw);
  }
  if (hiddenBookingMonths !== undefined) {
    if (hiddenBookingMonths !== null && !Array.isArray(hiddenBookingMonths)) {
      return NextResponse.json(
        { error: "Hidden booking months must be a list of yyyy-MM values" },
        { status: 400 }
      );
    }
    data.hiddenBookingMonths = normalizeHiddenBookingMonths(hiddenBookingMonths);
  }
  if (reviewRequestEnabled !== undefined) data.reviewRequestEnabled = Boolean(reviewRequestEnabled);
  if (dailyScheduleEnabled !== undefined) data.dailyScheduleEnabled = Boolean(dailyScheduleEnabled);
  if (googleReviewUrl !== undefined) {
    const url = typeof googleReviewUrl === "string" ? googleReviewUrl.trim() : "";
    if (url && !/^https:\/\/\S+$/i.test(url)) {
      return NextResponse.json(
        { error: "Google review link must start with https://" },
        { status: 400 }
      );
    }
    data.googleReviewUrl = url || null;
  }
  if (notificationMessages !== undefined) {
    if (notificationMessages !== null && typeof notificationMessages !== "object") {
      return NextResponse.json({ error: "Invalid notification messages" }, { status: 400 });
    }
    data.notificationMessages = notificationMessages;
  }

  try {
    const settings = await prisma.businessSettings.upsert({
      where: { id: "default" },
      create: {
        id: "default",
        businessName: (data.businessName as string) ?? "Be Beauty Bar",
        businessEmail: (data.businessEmail as string | null) ?? null,
        instagramHandle: (data.instagramHandle as string | null) ?? null,
        defaultDepositAmount: (data.defaultDepositAmount as number | null) ?? null,
        defaultPrice: (data.defaultPrice as number | null) ?? null,
        openTime: (data.openTime as string) ?? "09:00",
        closeTime: (data.closeTime as string) ?? "17:00",
        slotInterval: (data.slotInterval as number) ?? 30,
        primaryColor: (data.primaryColor as string) ?? "#1e3a5f",
        secondaryColor: (data.secondaryColor as string) ?? "#2c5282",
        stripeSecretKey: (data.stripeSecretKey as string | null) ?? null,
        stripeWebhookSecret: (data.stripeWebhookSecret as string | null) ?? null,
        smsNotificationFee: (data.smsNotificationFee as number | null) ?? 0.05,
      },
      update: data,
    });
    invalidateBusinessSettingsCache();
    revalidatePath("/", "layout");
    return NextResponse.json(toAdminClientSettings(settings as unknown as Record<string, unknown>));
  } catch (e) {
    console.error("Failed to save business settings:", e);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
