"use client";

import React from "react";
import {
  CheckCircle2,
  MessageSquareWarning,
  ShieldCheck,
  ArrowRight,
  CircleDashed,
  BookOpen,
} from "lucide-react";

export interface ThinkingTraceProps {
  dilemmaLabel: string;
  firstDraft: string;
  finalDraft: string;
  marksFixed: number;
  marksDisagreed: number;
  marksOpen: number;
  disagreeReasons: string[];
  confBefore?: number | null;
  confAfter?: number | null;
  helpLevel: "none" | "marks_only" | "marks_plus_study";
  l3Faded?: boolean;
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function renderDiffFinal(firstDraft: string, finalDraft: string) {
  const firstWords = new Set(
    firstDraft
      .split(/\s+/)
      .map(normalizeWord)
      .filter(Boolean)
  );
  const tokens = finalDraft.split(/(\s+)/);

  return tokens.map((token, idx) => {
    if (/^\s+$/.test(token)) {
      return <React.Fragment key={idx}>{token}</React.Fragment>;
    }
    const clean = normalizeWord(token);
    const isAdded = clean.length > 0 && !firstWords.has(clean);
    if (isAdded) {
      return (
        <span
          key={idx}
          className="rounded bg-emerald-100 px-0.5 font-medium text-emerald-900"
        >
          {token}
        </span>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

export default function ThinkingTraceCard({
  dilemmaLabel,
  firstDraft,
  finalDraft,
  marksFixed,
  marksDisagreed,
  marksOpen,
  disagreeReasons,
  confBefore,
  confAfter,
  helpLevel,
  l3Faded = false,
}: ThinkingTraceProps) {
  const edited = firstDraft.trim() !== finalDraft.trim();
  const helpText =
    helpLevel === "marks_plus_study"
      ? "Marks + Real Study Peek"
      : helpLevel === "marks_only"
      ? "Inline Marks Only"
      : "No AI Help Used";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      {/* Top Bar + Zero-Prose Callout */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Thinking Trace
          </p>
          <h3 className="text-lg font-bold text-slate-900">{dilemmaLabel}</h3>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-800">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>0 paragraphs written by AI</span>
        </div>
      </div>

      {/* Side-by-Side Drafts */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            First Draft
          </p>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
            {firstDraft || "—"}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
              Final Draft
            </p>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
              {edited ? "Edited by you" : "Unchanged"}
            </span>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900">
            {edited ? renderDiffFinal(firstDraft, finalDraft) : finalDraft || "—"}
          </p>
        </div>
      </div>

      {/* Mark Outcomes + Confidence + Help Level */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Your Mark Choices
          </p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-1 text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {marksFixed} Fixed
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-2 py-1 text-slate-800">
              <MessageSquareWarning className="h-3.5 w-3.5" />
              {marksDisagreed} Disagreed
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-amber-900">
              <CircleDashed className="h-3.5 w-3.5" />
              {marksOpen} Open
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Confidence Shift
          </p>
          <div className="mt-2 flex items-center gap-2 text-base font-bold text-slate-900">
            <span>{confBefore ? `${confBefore}/5` : "—"}</span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
            <span>{confAfter ? `${confAfter}/5` : "—"}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            AI Help Used
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-800">
            <BookOpen className="h-3.5 w-3.5 text-slate-500" />
            <span>{helpText}</span>
            {l3Faded && (
              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700">
                Study peek faded
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Disagreement Pushbacks */}
      {disagreeReasons.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Where You Pushed Back on AI
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
            {disagreeReasons.map((reason, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
