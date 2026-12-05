"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NovaModaMark } from "@/components/layout/NovaModaLogo";

const PWA_RESUME_MIN_HIDDEN_MS = 120_000;
const WEB_HOLD_MS = 860;
const PWA_HOLD_MS = 1040;
const EXIT_DURATION_MS = 340;

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)").matches ||
      window.matchMedia?.("(display-mode: fullscreen)").matches ||
      nav.standalone
  );
}

export function AppLaunchSplash() {
  const [cycle, setCycle] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const cleanupTimerRef = useRef<number | null>(null);
  const hiddenAtRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
  }, []);

  const dismissNow = useCallback(() => {
    clearTimers();
    const root = document.documentElement;
    if (!root.dataset.launchSplash) return;
    root.dataset.launchSplash = "leaving";
    cleanupTimerRef.current = window.setTimeout(() => {
      delete root.dataset.launchSplash;
    }, EXIT_DURATION_MS);
  }, [clearTimers]);

  const scheduleDismiss = useCallback(
    (mode: "web" | "pwa") => {
      clearTimers();
      const holdMs = mode === "pwa" ? PWA_HOLD_MS : WEB_HOLD_MS;
      holdTimerRef.current = window.setTimeout(() => {
        dismissNow();
      }, holdMs);
    },
    [clearTimers, dismissNow]
  );

  useEffect(() => {
    const initial = document.documentElement.dataset.launchSplash;
    if (initial === "web" || initial === "pwa") {
      scheduleDismiss(initial);
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        return;
      }

      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (!hiddenAt || !isStandaloneMode()) return;
      if (
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      if (Date.now() - hiddenAt < PWA_RESUME_MIN_HIDDEN_MS) return;

      document.documentElement.dataset.launchSplash = "pwa";
      setCycle((c) => c + 1);
      scheduleDismiss("pwa");
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearTimers();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [clearTimers, scheduleDismiss]);

  return (
    <div
      data-launch-splash-overlay=""
      role="presentation"
      onClick={dismissNow}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-background px-6 select-none transition-all duration-300 ease-out"
    >
      {/* Halo cálido editorial */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full bg-camel/20 blur-3xl"
      />

      <div
        key={cycle}
        className="relative flex flex-col items-center text-center"
      >
        {/* Emblema NM vectorial con anillos dorados expansivos */}
        <div className="relative flex h-28 w-28 items-center justify-center">
          <span
            aria-hidden="true"
            className="animate-splash-ring absolute inset-1 rounded-full border border-camel/55"
          />
          <span
            aria-hidden="true"
            className="animate-splash-ring absolute inset-1 rounded-full border border-camel/35"
            style={{ animationDelay: "0.22s" }}
          />
          <div className="animate-splash-mark relative rounded-full shadow-soft">
            <NovaModaMark className="h-24 w-24" />
          </div>
        </div>

        {/* Palabra de marca + subtítulo */}
        <div className="animate-splash-text mt-5 flex flex-col items-center">
          <span className="text-lg font-bold tracking-[0.34em] text-foreground">
            NOVA MODA
          </span>
          <span className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.26em] text-camel-deep">
            Moda · Calzado · Accesorios
          </span>
        </div>

        {/* Línea de progreso sutil */}
        <div
          aria-hidden="true"
          className="mt-6 h-[2.5px] w-28 overflow-hidden rounded-full bg-sand/80"
        >
          <div className="animate-splash-bar h-full w-full origin-left rounded-full bg-gradient-to-r from-camel-deep via-camel to-foreground" />
        </div>
      </div>
    </div>
  );
}
