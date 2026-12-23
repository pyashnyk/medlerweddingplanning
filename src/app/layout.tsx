import type { Metadata, Viewport } from "next";
import { siteName } from "@/lib/site";
import "./globals.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: `${siteName()} Planner`,
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0e4d3a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
