"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Bot,
  Copy,
  History,
  Layers,
  Loader2,
  Lock,
  PenLine,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Topic } from "@/lib/schema";
import { TOPICS } from "@/lib/topics";
import MuteMindWorkspace, { MuteMindSnapshot } from "./MuteMindWorkspace";
import ThinkingTraceCard from "./ThinkingTraceCard";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

interface SavedDraft {
  id: string;
  savedAt: string;
  dilemmaLabel: string;
  dilemmaPrompt: string;
  firstDraft: string;
  finalDraft: string;
  marksFixed: number;
  marksDisagreed: number;
  marksOpen: number;
  disagreeReasons: string[];
  confBefore: number | null;
  confAfter: number | null;
  helpLevel: "none" | "marks_only" | "marks_plus_study";
  l3Faded: boolean;
}

const HOME_STATE_KEY = "mutemind_home_state_v2";
const SAVED_DRAFTS_KEY = "mutemind_saved_drafts_v1";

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
  const [hydrated, setHydrated] = useState(false);
  const [appMode, setAppMode] = useState<"mutemind" | "chat">("mutemind");
  const [selectedId, setSelectedId] = useState<string>(TOPICS[0].id);
  const [sessionNonce, setSessionNonce] = useState<number>(1);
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

  // Local Saved Drafts History
  const [savedDrafts, setSavedDrafts] = useState<SavedDraft[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [viewingSavedId, setViewingSavedId] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Hydrate homepage state + saved history so refreshes never lose work
  useEffect(() => {
    try {
      const rawState = localStorage.getItem(HOME_STATE_KEY);
      if (rawState) {
        const s = JSON.parse(rawState);
        if (s.appMode === "chat" || s.appMode === "mutemind") {
          setAppMode(s.appMode);
        }
        if (typeof s.selectedId === "string" && s.selectedId) {
          setSelectedId(s.selectedId);
        }
        if (typeof s.sessionNonce === "number") {
          setSessionNonce(s.sessionNonce);
        }
        if (typeof s.customPrompt === "string") {
          setCustomPrompt(s.customPrompt);
        }
        setCompletedFirstRound(Boolean(s.completedFirstRound));
        setManualFade(Boolean(s.manualFade));
        setConfBefore(typeof s.confBefore === "number" ? s.confBefore : null);
        setConfAfter(typeof s.confAfter === "number" ? s.confAfter : null);
        setShowTrace(Boolean(s.showTrace));
        if (Array.isArray(s.chatMessages)) {
          setChatMessages(s.chatMessages);
        }
      }
    } catch {
      // Ignore corrupt home state
    }

    try {
      const rawSaved = localStorage.getItem(SAVED_DRAFTS_KEY);
      if (rawSaved) {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed)) setSavedDrafts(parsed);
      }
    } catch {
      // Ignore corrupt saved history
    }

    setHydrated(true);
  }, []);

  // Persist homepage state continuously
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        HOME_STATE_KEY,
        JSON.stringify({
          appMode,
          selectedId,
          sessionNonce,
          customPrompt,
          completedFirstRound,
          manualFade,
          confBefore,
          confAfter,
          showTrace,
          chatMessages,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    appMode,
    selectedId,
    sessionNonce,
    customPrompt,
    completedFirstRound,
    manualFade,
    confBefore,
    confAfter,
    showTrace,
    chatMessages,
  ]);

  // Reset "Saved!" indicator if user keeps editing
  useEffect(() => {
    setJustSaved(false);
  }, [snap.finalDraft, selectedId, sessionNonce]);

  const topic: Topic = useMemo(() => {
    if (selectedId === "custom") {
      return {
        id: "custom",
        label: customPrompt.trim()
          ? `Custom: ${customPrompt.trim().slice(0, 48)}`
          : "Custom Dilemma",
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

  const wsStorageKey = `mm_home_ws_${selectedId}_${sessionNonce}`;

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

  function handleStartNewDraft() {
    try {
      localStorage.removeItem(wsStorageKey);
    } catch {
      // Ignore
    }
    setSessionNonce((n) => n + 1);
    setConfBefore(null);
    setConfAfter(null);
    setSnap(EMPTY_SNAP);
    setShowTrace(false);
    setChatMessages([]);
    setChatInput("");
    setChatError(null);
    setJustSaved(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSaveCurrentDraft() {
    if (!snap.finalDraft.trim()) return;
    const entry: SavedDraft = {
      id: `draft_${Date.now()}`,
      savedAt: new Date().toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      dilemmaLabel: topic.label,
      dilemmaPrompt: topic.prompt,
      firstDraft: snap.firstDraft || snap.finalDraft,
      finalDraft: snap.finalDraft,
      marksFixed: snap.marksFixed,
      marksDisagreed: snap.marksDisagreed,
      marksOpen: snap.marksOpen,
      disagreeReasons: snap.disagreeReasons,
      confBefore,
      confAfter,
      helpLevel: snap.helpLevel,
      l3Faded: fadeL3,
    };

    const next = [entry, ...savedDrafts].slice(0, 30);
    setSavedDrafts(next);
    setJustSaved(true);
    try {
      localStorage.setItem(SAVED_DRAFTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  function handleDeleteSaved(id: string) {
    const next = savedDrafts.filter((d) => d.id !== id);
    setSavedDrafts(next);
    if (viewingSavedId === id) setViewingSavedId(null);
    try {
      localStorage.setItem(SAVED_DRAFTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }

  async function handleCopyDraft(entry: SavedDraft) {
    try {
      await navigator.clipboard.writeText(entry.finalDraft);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard errors
    }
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

  const viewingSaved = savedDrafts.find((d) => d.id === viewingSavedId) ?? null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5">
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowHistory((v) => !v);
                setViewingSavedId(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                showHistory
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Saved ({savedDrafts.length})</span>
            </button>

            <Link
              href="/study"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              Join Study
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-3 px-4 py-4">
        {/* Saved Drafts History Panel (Local Browser Storage) */}
        {showHistory && (
          <section className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Saved Drafts History
                </p>
                <p className="text-[11px] text-slate-500">
                  Stored privately on this device (no login required).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowHistory(false);
                  setViewingSavedId(null);
                }}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {savedDrafts.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No saved drafts yet. Finish a draft and click{" "}
                <strong>Save to History</strong> to keep it here.
              </p>
            ) : viewingSaved ? (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingSavedId(null)}
                    className="text-xs font-semibold text-slate-600 underline hover:text-slate-900"
                  >
                    ← Back to all saved drafts
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyDraft(viewingSaved)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === viewingSaved.id ? "Copied!" : "Copy final"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(viewingSaved.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                </div>

                <ThinkingTraceCard
                  dilemmaLabel={`${viewingSaved.dilemmaLabel} · ${viewingSaved.savedAt}`}
                  firstDraft={viewingSaved.firstDraft}
                  finalDraft={viewingSaved.finalDraft}
                  marksFixed={viewingSaved.marksFixed}
                  marksDisagreed={viewingSaved.marksDisagreed}
                  marksOpen={viewingSaved.marksOpen}
                  disagreeReasons={viewingSaved.disagreeReasons}
                  confBefore={viewingSaved.confBefore}
                  confAfter={viewingSaved.confAfter}
                  helpLevel={viewingSaved.helpLevel}
                  l3Faded={viewingSaved.l3Faded}
                />
              </div>
            ) : (
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
                {savedDrafts.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
                  >
                    <button
                      type="button"
                      onClick={() => setViewingSavedId(entry.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {entry.dilemmaLabel}
                        </p>
                        <span className="text-[11px] text-slate-500">
                          {entry.savedAt}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                        {entry.finalDraft}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-emerald-700">
                        {entry.marksFixed} Fixed · {entry.marksDisagreed}{" "}
                        Disagreed · View Thinking Trace →
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(entry.id)}
                      title="Delete saved draft"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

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

          {/* Dilemma Pills + L3 Fade Preview + Restart */}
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

            <div className="flex items-center gap-1.5">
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

              {(snap.finalDraft.trim().length > 0 || chatMessages.length > 0) && (
                <button
                  type="button"
                  onClick={handleStartNewDraft}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  New Draft
                </button>
              )}
            </div>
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
            {hydrated && (
              <MuteMindWorkspace
                key={`${selectedId}_${sessionNonce}`}
                topic={topic}
                fadeL3={fadeL3}
                storageKey={wsStorageKey}
                onSnapshotChange={setSnap}
              />
            )}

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

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCurrentDraft}
                    disabled={justSaved}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      justSaved
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {justSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        Saved to History
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        Save Draft
                      </>
                    )}
                  </button>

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
                </div>
              </section>
            )}

            {showTrace && (
              <div className="space-y-3">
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

                {/* Post-Trace Action Bar: Save & Start New Draft */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                  <p className="text-xs text-slate-600">
                    Happy with your final draft? Save it to history or start a
                    fresh one.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveCurrentDraft}
                      disabled={justSaved}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        justSaved
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {justSaved ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5" />
                          Saved!
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-3.5 w-3.5" />
                          Save to History
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleStartNewDraft}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Start New Draft
                    </button>
                  </div>
                </div>
              </div>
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
