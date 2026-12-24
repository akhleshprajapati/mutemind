"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Layers,
  Loader2,
  Lock,
  PenLine,
  Send,
  Sparkles,
} from "lucide-react";
import { Topic } from "@/lib/schema";
import { TOPICS } from "@/lib/topics";
import MuteMindWorkspace, { MuteMindSnapshot } from "./MuteMindWorkspace";
import ThinkingTraceCard from "./ThinkingTraceCard";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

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
  const [appMode, setAppMode] = useState<"mutemind" | "chat">("mutemind");
  const [selectedId, setSelectedId] = useState<string>(TOPICS[0].id);
  const [customPrompt, setCustomPrompt] = useState("");
  const [completedFirstRound, setCompletedFirstRound] = useState(false);
  const [manualFade, setManualFade] = useState(false);
  const [confBefore, setConfBefore] = useState<number | null>(null);
  const [confAfter, setConfAfter] = useState<number | null>(null);
  const [snap, setSnap] = useState<MuteMindSnapshot>(EMPTY_SNAP);
  const [showTrace, setShowTrace] = useState(false);

  // Normal Chat AI mode state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const topic: Topic = useMemo(() => {
    if (selectedId === "custom") {
      return {
        id: "custom",
        label: "Custom Dilemma",
        prompt:
          customPrompt.trim() ||
          "Type your own dilemma or question above, then try MuteMind or Normal Chat AI below.",
        cards: [],
      };
    }
    return TOPICS.find((t) => t.id === selectedId) ?? TOPICS[0];
  }, [selectedId, customPrompt]);

  const fadeL3 =
    manualFade || (completedFirstRound && selectedId === TOPICS[1].id);

  function handleSelectTopic(id: string) {
    if (snap.scans > 0 && selectedId === TOPICS[0].id && id === TOPICS[1].id) {
      setCompletedFirstRound(true);
    }
    setSelectedId(id);
    setConfBefore(null);
    setConfAfter(null);
    setSnap(EMPTY_SNAP);
    setShowTrace(false);
    setChatMessages([]);
    setChatInput("");
    setChatError(null);
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;

    setChatError(null);
    const nextMessages: ChatMsg[] = [
      ...chatMessages,
      { role: "user", content: trimmed },
    ];
    setChatMessages(nextMessages);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.prompt,
          messages: nextMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || "Normal Chat AI is busy — please try again.");
        return;
      }
      setChatMessages([
        ...nextMessages,
        { role: "assistant", content: data.reply || "" },
      ]);
    } catch {
      setChatError("Network error reaching Chat AI. Try again.");
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-3.5 w-3.5" />
            </div>
            <div className="flex items-baseline gap-2">
              <p className="text-sm font-bold text-slate-900">MuteMind</p>
              <span className="hidden text-xs text-slate-500 sm:inline">
                Marks, not paragraphs
              </span>
            </div>
          </div>

          <Link
            href="/study"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            Join Student Study
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-3 px-4 py-4">
        {/* Compact Top Card: Mode Toggle + Dilemma Switcher + Prompt */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              An AI that answers in marks, not paragraphs.
            </h1>

            {/* MuteMind vs Normal Chat AI Toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAppMode("mutemind")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                  appMode === "mutemind"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                MuteMind
              </button>
              <button
                type="button"
                onClick={() => setAppMode("chat")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                  appMode === "chat"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Bot className="h-3 w-3" />
                Normal Chat AI
              </button>
            </div>
          </div>

          {/* Dilemma Pills + L3 Fade Preview */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {TOPICS.map((t, idx) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTopic(t.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    selectedId === t.id
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Dilemma {idx + 1}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleSelectTopic("custom")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  selectedId === "custom"
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <PenLine className="h-3 w-3" />
                Custom Dilemma
              </button>
            </div>

            {appMode === "mutemind" && (
              <button
                type="button"
                onClick={() => setManualFade((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                  fadeL3
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <Lock className="h-3 w-3" />
                {fadeL3 ? "L3 Faded" : "Preview L3 Fade"}
              </button>
            )}
          </div>

          {selectedId === "custom" ? (
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Enter your own dilemma (e.g., Should colleges ban smartphones in classrooms?)"
              className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          ) : (
            <p className="mt-2.5 text-sm leading-snug text-slate-700">
              {topic.prompt}
            </p>
          )}

          {appMode === "mutemind" && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-xs font-medium text-slate-600">
                Confidence before checking (1–5):
              </span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setConfBefore(n)}
                    className={`h-7 w-7 rounded-lg text-xs font-bold transition ${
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
          )}
        </section>

        {/* MODE A: MuteMind (Screens 1, 2 & 3) */}
        {appMode === "mutemind" ? (
          <>
            <MuteMindWorkspace
              key={selectedId}
              topic={topic}
              fadeL3={fadeL3}
              onSnapshotChange={setSnap}
            />

            {snap.scans > 0 && (
              <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Confidence after (1–5):
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setConfAfter(n)}
                        className={`h-7 w-7 rounded-lg text-xs font-bold transition ${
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
                    if (selectedId === TOPICS[0].id) {
                      setCompletedFirstRound(true);
                    }
                  }}
                  className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {showTrace ? "Thinking Trace Ready" : "Show Thinking Trace"}
                </button>
              </section>
            )}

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
          </>
        ) : (
          /* MODE B: Normal Chat AI (Baseline Comparison on Homepage) */
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Normal Chat AI (Standard Paragraph Mode)
              </p>
              {chatMessages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChatMessages([])}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Clear chat
                </button>
              )}
            </div>

            <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3">
              {chatMessages.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Ask Normal Chat AI anything about this dilemma to compare how
                  a standard paragraph-writing chatbot feels vs. MuteMind&apos;s
                  marks-only mode.
                </p>
              ) : (
                chatMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.role === "user"
                        ? "ml-6 bg-slate-900 text-white"
                        : "mr-6 border border-slate-200 bg-white text-slate-800"
                    }`}
                  >
                    {m.content}
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Thinking...
                </div>
              )}
            </div>

            <form onSubmit={handleSendChat} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask Normal Chat AI about this dilemma..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </form>

            {chatError && (
              <p className="mt-2 text-xs font-medium text-red-600">
                {chatError}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
