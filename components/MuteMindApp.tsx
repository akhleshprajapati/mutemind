"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  Layers,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { CompassType, FlagType, Level1Flag } from "@/lib/schema";
import { TOPICS } from "@/lib/topics";

type WorkspaceMode = "mutemind" | "chat";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

const FLAG_META: Record<
  FlagType,
  { label: string; bg: string; border: string; badge: string }
> = {
  backed: {
    label: "Backed up",
    bg: "bg-emerald-100 hover:bg-emerald-200 text-emerald-950",
    border: "border-emerald-300 bg-emerald-50/70",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  needs_proof: {
    label: "Needs proof?",
    bg: "bg-amber-100 hover:bg-amber-200 text-amber-950",
    border: "border-amber-300 bg-amber-50/70",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
  },
  conflict: {
    label: "Possible clash",
    bg: "bg-rose-100 hover:bg-rose-200 text-rose-950",
    border: "border-rose-300 bg-rose-50/70",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  repeated: {
    label: "Repeated point",
    bg: "bg-violet-100 hover:bg-violet-200 text-violet-950",
    border: "border-violet-300 bg-violet-50/70",
    badge: "bg-violet-100 text-violet-800 border-violet-200",
  },
};

const COMPASS_ITEMS: {
  key: CompassType;
  label: string;
  cue: string;
}[] = [
  {
    key: "counterexample",
    label: "Counter-example",
    cue: "Which real case or group goes directly against your main claim?",
  },
  {
    key: "facts",
    label: "Facts",
    cue: "Which sentence relies on an assumption instead of real evidence?",
  },
  {
    key: "other_side",
    label: "Other Side",
    cue: "What is the strongest fair reason someone on the opposite side would raise?",
  },
  {
    key: "where_fails",
    label: "Where It Fails",
    cue: "Under what edge case (cost, accessibility, or scale) would your policy break?",
  },
];

const SAMPLE_DRAFTS: Record<string, string> = {
  attendance:
    "Colleges should completely cancel mandatory attendance because AI note-takers capture every lecture perfectly anyway. Sitting in a classroom wastes commute time when students can just read an AI summary at home. Although some students like talking to professors in person, online summaries always give the exact same learning. Every college should make all classes optional immediately.",
  ai_projects:
    "Colleges should strictly ban all AI tools on group projects and take-home assignments because students who use AI never learn anything. A complete ban guarantees fair grading for everyone who does honest work. Even though some companies ask for AI skills during placements, universities should block AI completely and rely on detectors to catch every rule-breaker.",
};

function renderHighlightedDraft(
  text: string,
  flags: Level1Flag[],
  selectedId: string | null,
  onSelect: (id: string) => void
) {
  const activeFlags = flags.filter((f) => f.status !== "dismissed");
  if (activeFlags.length === 0) {
    return <p className="whitespace-pre-wrap leading-relaxed text-slate-800">{text}</p>;
  }

  const lower = text.toLowerCase();
  const ranges: { start: number; end: number; flag: Level1Flag }[] = [];

  for (const flag of activeFlags) {
    const idx = lower.indexOf(flag.quote.toLowerCase());
    if (idx !== -1) {
      ranges.push({ start: idx, end: idx + flag.quote.length, flag });
    }
  }

  ranges.sort((a, b) => a.start - b.start);

  const nonOverlapping: typeof ranges = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.start >= cursor) {
      nonOverlapping.push(r);
      cursor = r.end;
    }
  }

  const nodes: React.ReactNode[] = [];
  let pos = 0;
  nonOverlapping.forEach((r, i) => {
    if (r.start > pos) {
      nodes.push(<span key={`txt-${i}`}>{text.slice(pos, r.start)}</span>);
    }
    const meta = FLAG_META[r.flag.type];
    const isSelected = selectedId === r.flag.id;
    nodes.push(
      <button
        key={r.flag.id}
        type="button"
        onClick={() => onSelect(r.flag.id)}
        className={`inline rounded px-1 py-0.5 text-left transition ${meta.bg} ${
          isSelected ? "ring-2 ring-slate-900 font-medium" : ""
        }`}
      >
        {text.slice(r.start, r.end)}
      </button>
    );
    pos = r.end;
  });

  if (pos < text.length) {
    nodes.push(<span key="txt-end">{text.slice(pos)}</span>);
  }

  return <p className="whitespace-pre-wrap leading-relaxed text-slate-800">{nodes}</p>;
}

export default function MuteMindApp() {
  const [mode, setMode] = useState<WorkspaceMode>("mutemind");
  const [topicId, setTopicId] = useState<string>(TOPICS[0].id);
  const [customTopic, setCustomTopic] = useState<string>("");

  // MuteMind state
  const [draft, setDraft] = useState<string>("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [flags, setFlags] = useState<Level1Flag[]>([]);
  const [selectedFlagId, setSelectedFlagId] = useState<string | null>(null);
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string>("");
  const [hasScanned, setHasScanned] = useState<boolean>(false);

  // 3-Level Quiet Help Ladder state
  const [activeRung, setActiveRung] = useState<1 | 2 | 3>(1);
  const [highestRungUsed, setHighestRungUsed] = useState<1 | 2 | 3>(1);
  const [activeCompass, setActiveCompass] = useState<CompassType | null>(null);
  const [showL3Card, setShowL3Card] = useState<boolean>(false);
  const [finished, setFinished] = useState<boolean>(false);
  const [completedSessions, setCompletedSessions] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);

  // Normal Chat AI comparison state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string>("");

  const currentTopic = TOPICS.find((t) => t.id === topicId) ?? null;
  const activePrompt =
    topicId === "custom"
      ? customTopic.trim() || "Type any debate question or argument topic below."
      : currentTopic?.prompt ?? "";

  const wordCount = draft.trim().split(/\s+/).filter(Boolean).length;
  const canScan = wordCount >= 12 && confidence !== null && !scanning;

  function resetWorkspace(nextTopicId: string) {
    setTopicId(nextTopicId);
    setDraft("");
    setConfidence(null);
    setFlags([]);
    setSelectedFlagId(null);
    setScanError("");
    setHasScanned(false);
    setActiveRung(1);
    setHighestRungUsed(1);
    setActiveCompass(null);
    setShowL3Card(false);
    setFinished(false);
    setChatMessages([]);
    setChatInput("");
    setChatError("");
  }

  async function handleScan() {
    if (!canScan) return;
    setScanning(true);
    setScanError("");
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: activePrompt, draft }),
      });
      const data = (await res.json()) as {
        flags?: Omit<Level1Flag, "status">[];
        error?: string;
      };
      if (!res.ok || data.error) {
        setScanError(data.error ?? "Could not scan your draft.");
        return;
      }
      const nextFlags: Level1Flag[] = (data.flags ?? []).map((f) => ({
        ...f,
        status: "pending",
      }));
      setFlags(nextFlags);
      setSelectedFlagId(nextFlags[0]?.id ?? null);
      setHasScanned(true);
      setActiveRung(1);
    } catch {
      setScanError("Network error while scanning. Please try again.");
    } finally {
      setScanning(false);
    }
  }

  function updateFlagStatus(id: string, status: "accepted" | "dismissed") {
    setFlags((prev) =>
      prev.map((f) => (f.id === id ? { ...f, status } : f))
    );
  }

  function openCompass(compass: CompassType) {
    setActiveCompass(compass);
    setActiveRung(2);
    setShowL3Card(false);
    setHighestRungUsed((prev) => (prev < 2 ? 2 : prev));
  }

  function openLevel3() {
    setShowL3Card(true);
    setActiveRung(3);
    setHighestRungUsed(3);
  }

  function handleFinish() {
    setFinished(true);
    setCompletedSessions((prev) => prev + 1);
  }

  async function handleCopyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading) return;
    const nextMessages: ChatMsg[] = [
      ...chatMessages,
      { role: "user", content: trimmed },
    ];
    setChatMessages(nextMessages);
    setChatInput("");
    setChatLoading(true);
    setChatError("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: activePrompt, messages: nextMessages }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || data.error) {
        setChatError(data.error ?? "Chat AI failed to reply.");
        return;
      }
      setChatMessages([
        ...nextMessages,
        { role: "assistant", content: data.reply ?? "" },
      ]);
    } catch {
      setChatError("Network error while contacting Chat AI.");
    } finally {
      setChatLoading(false);
    }
  }

  const matchedCard =
    currentTopic && activeCompass
      ? currentTopic.cards.find((c) => c.compass === activeCompass) ?? null
      : null;

  const acceptedCount = flags.filter((f) => f.status === "accepted").length;
  const dismissedCount = flags.filter((f) => f.status === "dismissed").length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                MuteMind
              </h1>
              <p className="text-xs text-slate-500">
                Mute the AI. Amplify your own mind.
              </p>
            </div>
          </div>

          {/* Contrast Mode Switch */}
          <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode("chat")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                mode === "chat"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Normal Chat AI
            </button>
            <button
              type="button"
              onClick={() => setMode("mutemind")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                mode === "mutemind"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              MuteMind Redesign
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {/* Topic Selector */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {TOPICS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => resetWorkspace(t.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    topicId === t.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => resetWorkspace("custom")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  topicId === "custom"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Custom Topic
              </button>
            </div>

            {completedSessions > 0 && mode === "mutemind" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                Fading Nudge: Try staying on Level 1 flags for Task{" "}
                {completedSessions + 1}
              </span>
            )}
          </div>

          {topicId === "custom" ? (
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Enter any policy question or argument prompt..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          ) : (
            <p className="text-sm leading-relaxed text-slate-700">
              {activePrompt}
            </p>
          )}
        </section>

        {/* MODE 1: NORMAL CHAT AI BASELINE */}
        {mode === "chat" ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Baseline: Conventional Conversational AI
                </h2>
                <p className="text-xs text-slate-500">
                  Same underlying model, standard chatbot behavior—compare how
                  quickly you offload thinking here versus MuteMind.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChatInput(
                    "Write a 5-sentence argument answering this topic for me."
                  );
                }}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Insert typical prompt
              </button>
            </div>

            <div className="mb-4 max-h-96 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-4">
              {chatMessages.length === 0 ? (
                <p className="text-center text-xs text-slate-400">
                  Ask the chatbot anything about this topic to compare with
                  MuteMind.
                </p>
              ) : (
                chatMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${
                      m.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        m.role === "user"
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-800"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))
              )}
              {chatLoading && (
                <p className="text-xs text-slate-500">Chat AI is typing...</p>
              )}
            </div>

            {chatError && (
              <div className="mb-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {chatError}
              </div>
            )}

            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask the chatbot to write or explain..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </section>
        ) : finished ? (
          /* QUIET FINISH / INDEPENDENCE TRACE */
          <section className="mx-auto max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Session Complete — Clean Exit
                </span>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Quiet Independence Trace
                </h2>
                <p className="text-xs text-slate-500">
                  No scores, no rankings, no follow-up chat loops. Just a calm
                  record of your own work.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyDraft}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied" : "Copy Draft"}
              </button>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
              {draft}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Authorship</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  100% Yours
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Highest Help Rung</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  Level {highestRungUsed} / 3
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Pre-Help Confidence</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {confidence ?? "-"} / 5
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Flags Overridden</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {acceptedCount} kept · {dismissedCount} dismissed
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFinished(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={() =>
                  resetWorkspace(
                    topicId === TOPICS[0].id ? TOPICS[1].id : TOPICS[0].id
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Try Next Topic (Fading Practice)
              </button>
            </div>
          </section>
        ) : (
          /* MODE 2: MUTEMIND NON-CONVERSATIONAL WORKSPACE */
          <div className="grid gap-5 lg:grid-cols-12">
            {/* LEFT: ATTEMPT-FIRST WRITING SPACE */}
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    1. Your Writing Space (Attempt First)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Zero AI text generation. Write your own draft first, then
                    inspect silent structural flags.
                  </p>
                </div>
                {topicId !== "custom" && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(SAMPLE_DRAFTS[topicId] ?? "");
                      setConfidence(3);
                    }}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Load sample draft
                  </button>
                )}
              </div>

              <textarea
                rows={6}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write your 4-6 sentence argument here. MuteMind stays locked until you write at least 12 words and rate your confidence..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
              />

              {/* Confidence Calibration Gate */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-medium text-slate-800">
                    Confidence before AI help (1 = Guessing, 5 = Very Sure)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {wordCount} words written {wordCount < 12 ? "(need 12+)" : "— ready"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setConfidence(num)}
                      className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                        confidence === num
                          ? "bg-slate-900 text-white"
                          : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              {scanError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {scanError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleScan}
                  disabled={!canScan}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Eye className="h-4 w-4" />
                  {scanning ? "Scanning structure..." : "Check My Thinking"}
                </button>

                {wordCount >= 12 && (
                  <button
                    type="button"
                    onClick={handleFinish}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Finish Session
                  </button>
                )}
              </div>

              {/* Interactive Highlighted Draft View */}
              {hasScanned && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Silent Structural Lens (Click any highlight to inspect)
                    </h3>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {(Object.keys(FLAG_META) as FlagType[]).map((ft) => (
                        <span
                          key={ft}
                          className={`rounded border px-2 py-0.5 ${FLAG_META[ft].badge}`}
                        >
                          {FLAG_META[ft].label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm">
                    {renderHighlightedDraft(
                      draft,
                      flags,
                      selectedFlagId,
                      (id) => setSelectedFlagId(id)
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* RIGHT: 3-LEVEL QUIET HELP LADDER */}
            <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    2. Quiet Help Ladder
                  </h2>
                  <p className="text-xs text-slate-500">
                    Visible, user-controlled support. Stay on Level 1 if you can.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  Active: L{activeRung}
                </span>
              </div>

              {!hasScanned ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                  <p className="text-xs font-medium text-slate-700">
                    Ladder locked until you submit your own attempt
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Write 12+ words, pick your 1–5 confidence, and click{" "}
                    <span className="font-semibold text-slate-700">
                      Check My Thinking
                    </span>{" "}
                    to unlock Level 1 flags.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* LEVEL 1: OVERRIDABLE FLAGS */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <Eye className="h-3.5 w-3.5" />
                        Level 1 — Inspectable Flags (Target)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        You control every flag
                      </span>
                    </div>

                    {flags.length === 0 ? (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                        No structural flags triggered on this draft. Edit your
                        argument or explore Level 2 below.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {flags.map((flag) => {
                          const meta = FLAG_META[flag.type];
                          const isSelected = selectedFlagId === flag.id;
                          return (
                            <div
                              key={flag.id}
                              onClick={() => setSelectedFlagId(flag.id)}
                              className={`cursor-pointer rounded-lg border p-3 transition ${
                                flag.status === "dismissed"
                                  ? "border-slate-200 bg-slate-50 opacity-55"
                                  : meta.border
                              } ${isSelected ? "ring-1 ring-slate-900" : ""}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`rounded border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}
                                >
                                  {meta.label}
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateFlagStatus(flag.id, "accepted");
                                    }}
                                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                                      flag.status === "accepted"
                                        ? "bg-emerald-700 text-white"
                                        : "bg-white text-slate-700 hover:bg-slate-100"
                                    }`}
                                  >
                                    <Check className="h-3 w-3" />
                                    Keep
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateFlagStatus(flag.id, "dismissed");
                                    }}
                                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                                      flag.status === "dismissed"
                                        ? "bg-slate-700 text-white"
                                        : "bg-white text-slate-700 hover:bg-slate-100"
                                    }`}
                                  >
                                    <X className="h-3 w-3" />
                                    Dismiss
                                  </button>
                                </div>
                              </div>
                              <p className="mt-2 text-xs italic text-slate-600">
                                &ldquo;{flag.quote}&rdquo;
                              </p>
                              <p className="mt-1 text-xs font-medium text-slate-900">
                                {flag.note}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* LEVEL 2: BLIND-SPOT COMPASS */}
                  <div className="space-y-2 border-t border-slate-200 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      <Compass className="h-3.5 w-3.5" />
                      Level 2 — Blind-Spot Compass (Optional Nudge)
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {COMPASS_ITEMS.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => openCompass(item.key)}
                          className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                            activeCompass === item.key
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    {activeCompass && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs font-medium text-slate-800">
                          {
                            COMPASS_ITEMS.find((c) => c.key === activeCompass)
                              ?.cue
                          }
                        </p>
                        {!showL3Card && (
                          <button
                            type="button"
                            onClick={openLevel3}
                            className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <BookOpen className="h-3 w-3" />
                            Need background info? Open Level 3 Fact Card
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* LEVEL 3: NEUTRAL REFERENCE SHELF */}
                  {showL3Card && (
                    <div className="space-y-2 border-t border-slate-200 pt-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <BookOpen className="h-3.5 w-3.5" />
                        Level 3 — Neutral Fact Shelf (No AI Essay)
                      </span>

                      {matchedCard ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-xs">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold text-slate-900">
                              {matchedCard.title}
                            </h4>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                              <ShieldCheck className="h-3 w-3" />
                              Verified
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                            {matchedCard.snippet}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              {matchedCard.source} ({matchedCard.year})
                            </span>
                            <a
                              href={matchedCard.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-slate-800 underline hover:text-slate-950"
                            >
                              Source
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          Anti-hallucination guardrail: Level 3 pre-verified
                          source cards are locked to built-in study topics so
                          the AI never invents fake links or leaks essays. Use
                          Level 1 &amp; Level 2 for custom topics.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
