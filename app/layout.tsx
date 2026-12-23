import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://mutemind.vercel.app"),
  title: "MuteMind — Quiet AI Workspace",
  description:
    "AI that challenges your thinking without replacing it. Silent reasoning flags, thinking clues, and verified fact cards — zero AI essays.",
  openGraph: {
    type: "website",
    url: "https://mutemind.vercel.app",
    siteName: "MuteMind",
    title: "MuteMind — Quiet AI Workspace",
    description:
      "AI that challenges your thinking without replacing it. Silent flags, thinking clues, and verified fact cards — 100% your own words.",
  },
  twitter: {
    card: "summary_large_image",
    title: "MuteMind — Quiet AI Workspace",
    description:
      "AI that challenges your thinking without replacing it. Silent flags, thinking clues, and verified fact cards.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
