import type { Metadata } from "next";
import StudyFlow from "@/components/StudyFlow";

export const metadata: Metadata = {
  title: "MuteMind — Anonymous Student Study",
  description:
    "Anonymous, no login, ~8–10 mins, nothing graded. Compare two AI styles on two short college dilemmas.",
  openGraph: {
    type: "website",
    url: "https://mutemind.vercel.app/study",
    siteName: "MuteMind",
    title: "MuteMind — Anonymous Student Study",
    description:
      "Anonymous, no login, ~8–10 mins, nothing graded. Two AI styles, two short dilemmas, your honest take.",
  },
  twitter: {
    card: "summary_large_image",
    title: "MuteMind — Anonymous Student Study",
    description:
      "Anonymous, no login, ~8–10 mins, nothing graded. Two AI styles, two short dilemmas.",
  },
};

export default function StudyPage() {
  return <StudyFlow />;
}
