"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Layers, Lock, Sparkles } from "lucide-react";
import { TOPICS } from "@/lib/topics";
import MuteMindWorkspace, { MuteMindSnapshot } from "./MuteMindWorkspace";
import ThinkingTraceCard from "./ThinkingTraceCard";

const EMPTY_SNAP: MuteMindSnapshot = {
  firstDraft: "",
  finalDraft: "",
  revised: false,
  scans: 0,
  flags: [],
  marksTotal: 0,
  marksFixed: 0,
  marksDisagreed: 0,
  marksOpen: 0,
  flagActions: "fixed:0 | disagreed:0 | open:0",
  disagreeReasons: [],
  disagreeReasonsText: "",
  helpLevel: "none",
  l3Opened: false,
  l3Faded: false,
  modelsUsed: [],
};

export default function MuteMindApp() {
  const [topicIdx, setTopicIdx] = useState(0);
  const [completedFirstRound, setCompletedFirstRound] = useState(false);
  const [manualFade, setManualFade] = useState(false);
  const [confBefore, setConfBefore] = useState<number | null>(null);
  const [confAfter, setConfAfter] = useState<number | null>(null);
  const [snap, setSnap] = useState<MuteMindSnapshot>(EMPTY_SNAP);
  const [showTrace, setShowTrace] = useState(false);

  const topic = TOPICS[topicIdx] ?? TOPICS[0];
  const fadeL3 = manualFade || (completedFirstRound && topicIdx === 1);

  function handleSelectTopic(idx: number) {
    if (snap.scans > 0 && topicIdx === 0 && idx === 1) {
      setCompletedFirstRound(true);
    }
    setTopicIdx(idx);
    setConfBefore(null);
    setConfAfter(null);
    setSnap(EMPTY_SNAP);
    setShowTrace(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-slate-900">
                MuteMind
              </p>
              <p className="text-[11px] text-slate-500">
                Marks, not paragraphs
              </p>
            </div>
          </div>

          <Link
            href="/study"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            Join Student Study
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:py-8">
        {/* Hero Banner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            <Sparkles className="h-3.5 w-3.5" />
            Zero-Prose Human–AI Thinking Tool
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            An AI that answers in marks, not paragraphs.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Write your own 3–5 sentence take first. MuteMind underlines weak
            spots inline so you can fix them or push back — without ever writing
            a single sentence for you.
          </p>

          {/* Topic Switcher + Fading Preview */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap gap-2">
              {TOPICS.map((t, idx) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTopic(idx)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    topicIdx === idx
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setManualFade((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                fadeL3
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Lock className="h-3 w-3" />
              {fadeL3 ? "Fading Active (L3 Locked)" : "Preview L3 Fading"}
            </button>
          </div>
        </section>

        {/* Active Dilemma + Confidence Before */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {topic.label}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
            {topic.prompt}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-700">
              Confidence before checking (1–5):
            </span>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setConfBefore(n)}
                  className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                    confBefore === n
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Screens 1 & 2: Inline Marks + Pushback */}
        <MuteMindWorkspace
          key={topic.id}
          topic={topic}
          fadeL3={fadeL3}
          onSnapshotChange={setSnap}
        />

        {/* Trigger Screen 3: Thinking Trace */}
        {snap.scans > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-700">
                  Confidence after checking (1–5):
                </span>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setConfAfter(n)}
                      className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                        confAfter === n
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowTrace(true);
                  if (topicIdx === 0) setCompletedFirstRound(true);
                }}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {showTrace ? "Thinking Trace Ready" : "Generate Thinking Trace"}
              </button>
            </div>
          </section>
        )}

        {/* Screen 3: One-Screen Thinking Trace */}
        {showTrace && (
          <ThinkingTraceCard
            dilemmaLabel={topic.label}
            firstDraft={snap.firstDraft}
            finalDraft={snap.finalDraft}
            marksFixed={snap.marksFixed}
            marksDisagreed={snap.marksDisagreed}
            marksOpen={snap.marksOpen}
            disagreeReasons={snap.disagreeReasons}
            confBefore={confBefore}
            confAfter={confAfter}
            helpLevel={snap.helpLevel}
            l3Faded={fadeL3}
          />
        )}
      </main>
    </div>
  );
}
