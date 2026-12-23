import type { Metadata } from "next";
import StudyFlow from "@/components/StudyFlow";

export const metadata: Metadata = {
  title: "MuteMind — Student Study",
  description: "Anonymous 10-minute comparison study: Normal Chat AI vs. MuteMind.",
};

export default function StudyPage() {
  return <StudyFlow />;
}
