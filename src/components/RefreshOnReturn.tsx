"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Picks up changes made in the sheet, or on another page, when the tab is shown again. */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return null;
}
