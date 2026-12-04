"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DEFAULT_HOME_CATEGORIES,
  homeCategoryLabel,
  sortHomeCategories,
} from "@/lib/categoryDisplay";

type Settings = {
  businessName: string;
};

export default function HomePage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data?.businessName) {
          setSettings(data);
        }
      })
      .catch(() => {});

    fetch(`/api/categories?_=${Date.now()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.categories)) {
          setCategories(data.categories);
        }
      })
      .catch(() => {});
  }, []);

  const businessName = settings?.businessName ?? "Be Beauty Bar";
  const displayCategories = sortHomeCategories(
    categories.length > 0 ? categories : DEFAULT_HOME_CATEGORIES
  );

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden min-h-[calc(100svh-5.5rem)] sm:min-h-[78vh]">
      <div
        className="absolute -top-[12%] -right-[15%] h-[55vmax] w-[55vmax] rounded-full home-theme-orb blur-[72px] animate-home-bg-drift sm:-top-[20%] sm:-right-[10%] sm:h-[50vmax] sm:w-[50vmax] sm:blur-[80px]"
        aria-hidden
      />
      <div
        className="absolute -bottom-[8%] -left-[12%] h-[45vmax] w-[45vmax] rounded-full home-theme-orb blur-[80px] animate-home-bg-drift opacity-90 sm:-bottom-[15%] sm:-left-[5%] sm:h-[40vmax] sm:w-[40vmax] sm:blur-[90px] sm:opacity-80"
        style={{ animationDelay: "-10s" }}
        aria-hidden
      />

      <div className="relative flex flex-1 flex-col items-center justify-center text-center px-6 pt-5 pb-16 sm:pt-10 sm:pb-24">
        <div className="relative mb-4 sm:mb-5 w-[80px] sm:w-[92px] md:w-[100px] aspect-square flex items-center justify-center">
          <div
            className="pointer-events-none absolute -inset-3 rounded-full bg-white/[0.06] blur-xl"
            aria-hidden
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/studio/be-beauty-bar-logo.jpg"
            alt="Be Beauty Bar logo"
            width={100}
            height={100}
            className="relative block w-full h-full object-cover rounded-full"
            style={{
              WebkitMaskImage:
                "radial-gradient(closest-side, #000 64%, rgba(0,0,0,0.72) 80%, rgba(0,0,0,0.18) 93%, transparent 100%)",
              maskImage:
                "radial-gradient(closest-side, #000 64%, rgba(0,0,0,0.72) 80%, rgba(0,0,0,0.18) 93%, transparent 100%)",
            }}
          />
        </div>

        <h1 className="font-serif font-normal text-white leading-none text-[3rem] sm:text-[4.25rem] md:text-[5rem] tracking-[0.01em]">
          {businessName}
        </h1>

        <ul
          className="flex flex-wrap justify-center gap-x-6 gap-y-3 mt-6 sm:mt-8 list-none p-0 text-[11px] tracking-[0.34em] uppercase lux-muted"
          aria-label="Services"
        >
          {displayCategories.map((category) => (
            <li key={category} className="flex items-center whitespace-nowrap">
              <span className="text-[7px] mr-2.5 text-[#c9d0da]" aria-hidden>
                ◆
              </span>
              {homeCategoryLabel(category)}
            </li>
          ))}
        </ul>

        <div className="lux-line !my-6 sm:!my-8" aria-hidden />

        <p className="lux-muted max-w-[430px] mx-auto leading-[1.75] mb-7 sm:mb-10 text-[14.5px] sm:text-base">
          Book your appointment online. Choose your technician, choose your service, pick a date
          and time, and secure your slot with a deposit.
        </p>

        <Link href="/book" className="lux-btn">
          Book now
        </Link>
      </div>
    </div>
  );
}
