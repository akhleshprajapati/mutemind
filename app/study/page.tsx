import type { Metadata } from "next";
import StudyFlow from "@/components/StudyFlow";

export const metadata: Metadata = {
  title: "MuteMind — Anonymous Student Study",
  description:
    "8–10 minute anonymous student comparison study: Normal Chat AI vs. MuteMind (silent AI that flags reasoning gaps without writing for you).",
  openGraph: {
    type: "website",
    url: "https://mutemind.vercel.app/study",
    siteName: "MuteMind",
    title: "MuteMind — Anonymous Student Study",
    description:
      "Take a quick 8-minute anonymous study comparing Normal Chat AI vs. MuteMind on two everyday college dilemmas. No login, refresh-safe.",
  },
  twitter: {
    card: "summary_large_image",
    title: "MuteMind — Anonymous Student Study",
    description:
      "8-minute anonymous student study comparing Normal Chat AI vs. MuteMind. No login required.",
  },
};

export default function StudyPage() {
  return <StudyFlow />;
}
