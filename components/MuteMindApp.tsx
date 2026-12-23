"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  HelpCircle,
  Layers,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  CompassType,
  DismissReason,
  FlagType,
  Level1Flag,
} from "@/lib/schema";
import { TOPICS } from "@/lib/topics";

type WorkspaceMode = "mutemind" | "chat";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

interface SavedWorkspaceState {
  mode: WorkspaceMode;
  topicId: string;
  customTopic: string;
  showGuide: boolean;
  draft: string;
  initialDraft: string;
  confidence: number | null;
  postConfidence: number | null;
  flags: Level1Flag[];
  hasScanned: boolean;
  activeRung: 1 | 2 | 3;
  highestRungUsed: 1 | 2 | 3;
  activeCompass: CompassType | null;
  showL3Card: boolean;
  finished: boolean;
  completedSessions: number;
  chatMessages: ChatMsg[];
}

const STORAGE_KEY = "mutemind_workspace_v2";
const MIN_WORDS = 20;

const FLAG_META: Record<
  FlagType,
  {
    symbol: string;
    label: string;
    bg: string;
    underline: string;
    border: string;
    badge: string;
  }
> = {
  backed: {
    symbol: "✓",
    label: "Backed up",
    bg: "bg-emerald-100 hover:bg-emerald-200 text-emerald-950",
    underline: "underline decoration-emerald-600 decoration-2 decoration-solid underline-offset-2",
    border: "border-emerald-300 bg-emerald-50/70",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  needs_proof: {
    symbol: "?",
    label: "Needs proof?",
    bg: "bg-amber-100 hover:bg-amber-200 text-amber-950",
    underline: "underline decoration-amber-600 decoration-2 decoration-dashed underline-offset-2",
    border: "border-amber-300 bg-amber-50/70",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
  },
  conflict: {
    symbol: "≠",
    label: "Possible clash",
    bg: "bg-rose-100 hover:bg-rose-200 text-rose-950",
    underline: "underline decoration-rose-600 decoration-2 decoration-wavy underline-offset-2",
    border: "border-rose-300 bg-rose-50/70",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  repeated: {
    symbol: "↻",
    label: "Repeated point",
    bg: "bg-violet-100 hover:bg-violet-200 text-violet-950",
    underline: "underline decoration-violet-600 decoration-2 decoration-dotted underline-offset-2",
    border: "border-violet-300 bg-violet-50/70",
    badge: "bg-violet-100 text-violet-800 border-violet-200",
  },
};

const DISMISS_REASONS: { key: DismissReason; label: string }[] = [
  { key: "valid_point", label: "My point is valid" },
  { key: "ai_misread", label: "AI misread me" },
  { key: "not_relevant", label: "Not relevant" },
];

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
    return (
      <p className="whitespace-pre-wrap leading-relaxed text-slate-800">
        {text}
      </p>
    );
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
        className={`inline rounded px-1 py-0.5 text-left transition ${meta.bg} ${meta.underline} ${
          isSelected ? "font-medium ring-2 ring-slate-900" : ""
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

  return (
    <p className="whitespace-pre-wrap leading-relaxed text-slate-800">{nodes}</p>
  );
}

export default function MuteMindApp() {
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [mode, setMode] = useState<WorkspaceMode>("mutemind");
  const [topicId, setTopicId] = useState<string>(TOPICS[0].id);
  const [customTopic, setCustomTopic] = useState<string>("");
  const [showGuide, setShowGuide] = useState<boolean>(true);

  // MuteMind state
  const [draft, setDraft] = useState<string>("");
  const [initialDraft, setInitialDraft] = useState<string>("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [postConfidence, setPostConfidence] = useState<number | null>(null);
  const [flags, setFlags] = useState<Level1Flag[]>([]);
  const [selectedFlagId, setSelectedFlagId] = useState<string | null>(null);
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string>("");
  const [hasScanned, setHasScanned] = useState<boolean>(false);
  const [activeRung, setActiveRung] = useState<1 | 2 | 3>(1);
  const [highestRungUsed, setHighestRungUsed] = useState<1 | 2 | 3>(1);
  const [activeCompass, setActiveCompass] = useState<CompassType | null>(null);
  const [showL3Card, setShowL3Card] = useState<boolean>(false);
  const [finished, setFinished] = useState<boolean>(false);
  const [completedSessions, setCompletedSessions] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);

  // Chat AI baseline state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string>("");

  const resultsRef = useRef<HTMLDivElement | null>(null);

  // Restore saved state on mount so page refreshes never wipe typed text
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedWorkspaceState>;
        if (saved.mode === "mutemind" || saved.mode === "chat") {
          setMode(saved.mode);
        }
        if (typeof saved.topicId === "string" && saved.topicId) {
          setTopicId(saved.topicId);
        }
        if (typeof saved.customTopic === "string") {
          setCustomTopic(saved.customTopic);
        }
        if (typeof saved.showGuide === "boolean") {
          setShowGuide(saved.showGuide);
        }
        if (typeof saved.draft === "string") setDraft(saved.draft);
        if (typeof saved.initialDraft === "string") {
          setInitialDraft(saved.initialDraft);
        }
        if (typeof saved.confidence === "number" || saved.confidence === null) {
          setConfidence(saved.confidence);
        }
        if (
          typeof saved.postConfidence === "number" ||
          saved.postConfidence === null
        ) {
          setPostConfidence(saved.postConfidence);
        }
        if (Array.isArray(saved.flags)) setFlags(saved.flags);
        if (typeof saved.hasScanned === "boolean") {
          setHasScanned(saved.hasScanned);
        }
        if (saved.activeRung === 1 || saved.activeRung === 2 || saved.activeRung === 3) {
          setActiveRung(saved.activeRung);
        }
        if (
          saved.highestRungUsed === 1 ||
          saved.highestRungUsed === 2 ||
          saved.highestRungUsed === 3
        ) {
          setHighestRungUsed(saved.highestRungUsed);
        }
        if (saved.activeCompass) setActiveCompass(saved.activeCompass);
        if (typeof saved.showL3Card === "boolean") {
          setShowL3Card(saved.showL3Card);
        }
        if (typeof saved.finished === "boolean") setFinished(saved.finished);
        if (typeof saved.completedSessions === "number") {
          setCompletedSessions(saved.completedSessions);
        }
        if (Array.isArray(saved.chatMessages)) {
          setChatMessages(saved.chatMessages);
        }
      }
    } catch {
      // Ignore corrupted localStorage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save whenever user types or updates state
  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: SavedWorkspaceState = {
        mode,
        topicId,
        customTopic,
        showGuide,
        draft,
        initialDraft,
        confidence,
        postConfidence,
        flags,
        hasScanned,
        activeRung,
        highestRungUsed,
        activeCompass,
        showL3Card,
        finished,
        completedSessions,
        chatMessages,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    mode,
    topicId,
    customTopic,
    showGuide,
    draft,
    initialDraft,
    confidence,
    postConfidence,
    flags,
    hasScanned,
    activeRung,
    highestRungUsed,
    activeCompass,
    showL3Card,
    finished,
    completedSessions,
    chatMessages,
  ]);

  const currentTopic = TOPICS.find((t) => t.id === topicId) ?? null;
  const activePrompt =
    topicId === "custom"
      ? customTopic.trim() || "Write your own argument on any topic."
      : currentTopic?.prompt ?? "";

  const wordCount = draft.trim().split(/\s+/).filter(Boolean).length;
  const wordsRemaining = Math.max(0, MIN_WORDS - wordCount);
  const canScan = wordCount >= MIN_WORDS && confidence !== null && !scanning;
  const step1Done = wordCount >= MIN_WORDS && confidence !== null;
  const activeStep: 1 | 2 | 3 = !step1Done ? 1 : !hasScanned ? 2 : 3;

  function resetWorkspace(nextTopicId?: string) {
    if (nextTopicId) setTopicId(nextTopicId);
    setDraft("");
    setInitialDraft("");
    setConfidence(null);
    setPostConfidence(null);
    setFlags([]);
    setSelectedFlagId(null);
    setScanError("");
    setHasScanned(false);
    setActiveRung(1);
    setHighestRungUsed(1);
    setActiveCompass(null);
    setShowL3Card(false);
    setFinished(false);
    setCopied(false);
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
        flags?: Omit<Level1Flag, "status" | "dismissReason">[];
        error?: string;
      };
      if (!res.ok || data.error) {
        setScanError(
          data.error ?? "Could not scan right now. Please try again."
        );
        return;
      }
      if (!initialDraft) {
        setInitialDraft(draft);
      }
      const nextFlags: Level1Flag[] = (data.flags ?? []).map((f) => ({
        ...f,
        status: "pending",
      }));
      setFlags(nextFlags);
      setSelectedFlagId(nextFlags[0]?.id ?? null);
      setHasScanned(true);
      setActiveRung(1);

      setTimeout(() => {
        resultsRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 120);
    } catch {
      setScanError(
        "Network hiccup while scanning. Your text is saved — please tap again."
      );
    } finally {
      setScanning(false);
    }
  }

  function updateFlagStatus(id: string, status: "accepted" | "dismissed") {
    setFlags((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              status,
              dismissReason:
                status === "accepted" ? undefined : f.dismissReason,
            }
          : f
      )
    );
  }

  function updateDismissReason(id: string, reason: DismissReason) {
    setFlags((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, status: "dismissed", dismissReason: reason } : f
      )
    );
  }

  function openCompass(key: CompassType) {
    setActiveCompass(key);
    setActiveRung((prev) => (prev < 2 ? 2 : prev));
    setHighestRungUsed((prev) => (prev < 2 ? 2 : prev));
  }

  function openLevel3() {
    setShowL3Card(true);
    setActiveRung(3);
    setHighestRungUsed(3);
  }

  function handleFinish() {
    if (postConfidence === null && confidence !== null) {
      setPostConfidence(confidence);
    }
    setFinished(true);
    setCompletedSessions((prev) => prev + 1);
  }

  async function handleCopyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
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
      setChatError("Network error while contacting Chat AI. Please try again.");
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
  const didRevise =
    Boolean(initialDraft.trim()) && draft.trim() !== initialDraft.trim();

  let nextActionHint = "";
  if (wordsRemaining > 0 && confidence === null) {
    nextActionHint = `To unlock: write ${wordsRemaining} more words & pick confidence (1–5).`;
  } else if (wordsRemaining > 0) {
    nextActionHint = `To unlock: write ${wordsRemaining} more words.`;
  } else if (confidence === null) {
    nextActionHint = "Almost there: pick your confidence (1–5) above.";
  } else if (!hasScanned) {
    nextActionHint = "Ready! Click Check My Thinking to scan your paragraph.";
  } else {
    nextActionHint =
      "Edit your paragraph anytime, re-scan, or pick final confidence and click Finish Session.";
  }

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
                AI that challenges your thinking without replacing it.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {showGuide ? "Hide Guide" : "How It Works"}
            </button>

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
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {/* Clear 3-Step Onboarding Strip */}
        {showGuide && mode === "mutemind" && !finished && (
          <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-sky-950">
                How MuteMind works — follow these 3 simple steps (no chatbot, no
                AI writing your essay):
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-xs font-medium text-sky-700 underline hover:text-sky-900"
              >
                Got it
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {[
                {
                  num: 1 as const,
                  title: "Write Your Own View",
                  desc: "Read the topic below, type 2–4 short sentences (20+ words, or click Load sample draft), and pick confidence 1–5.",
                  done: step1Done,
                },
                {
                  num: 2 as const,
                  title: "Click Check My Thinking",
                  desc: "AI stays silent and puts clickable flags on your own sentences explaining why a gap may exist.",
                  done: hasScanned,
                },
                {
                  num: 3 as const,
                  title: "Review, Challenge & Finish",
                  desc: "Keep or Dismiss flags (even challenge the AI), tap optional Clues or Fact Cards if stuck, edit, and finish.",
                  done: finished,
                },
              ].map((s) => {
                const isCurrent = activeStep === s.num && !s.done;
                return (
                  <div
                    key={s.num}
                    className={`rounded-lg border p-3 transition ${
                      s.done
                        ? "border-emerald-300 bg-emerald-50/80"
                        : isCurrent
                          ? "border-slate-900 bg-white shadow-xs"
                          : "border-sky-200/80 bg-white/70"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          s.done
                            ? "bg-emerald-600 text-white"
                            : isCurrent
                              ? "bg-slate-900 text-white"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {s.done ? <Check className="h-3 w-3" /> : s.num}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">
                        {s.title}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                      {s.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Topic Selector */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Choose Topic:
              </span>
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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Comparison Mode: Normal Chat AI
                </h2>
                <p className="text-xs text-slate-500">
                  This shows how a normal chatbot instantly writes the answer
                  for you. Switch back to{" "}
                  <span className="font-semibold text-slate-700">
                    MuteMind Redesign
                  </span>{" "}
                  at the top right to see the difference.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChatInput(
                    "Write a short paragraph answering this topic for me."
                  );
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Fill sample prompt
              </button>
            </div>

            <div className="mb-4 max-h-96 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-4">
              {chatMessages.length === 0 ? (
                <p className="text-center text-xs text-slate-500">
                  Click{" "}
                  <span className="font-semibold">Fill sample prompt</span> and
                  hit <span className="font-semibold">Send</span> to see how a
                  regular AI chatbot answers this dilemma.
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
          /* QUIET FINISH / COGNITIVE REFLECTION RECORD */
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
                  record of your own thinking and revisions.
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

            {didRevise && (
              <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3.5 text-xs">
                <p className="font-semibold text-sky-950">
                  Your Self-Revision Record (AI wrote 0 words)
                </p>
                <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                  First draft before flags:
                </p>
                <p className="mt-0.5 italic text-slate-600">{initialDraft}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Authorship</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  100% Yours
                </p>
                <p className="text-[10px] text-slate-500">
                  {didRevise ? "Revised after flags" : "Original draft kept"}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Highest Help Used</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  Level {highestRungUsed} of 3
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Confidence Shift</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {confidence ?? "-"} → {postConfidence ?? confidence ?? "-"} / 5
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Your Flag Choices</p>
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
                Try Next Topic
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
                    Step 1: Write Your Own Argument First
                  </h2>
                  <p className="text-xs text-slate-500">
                    Type 2–4 short sentences (at least {MIN_WORDS} words). Your
                    draft auto-saves if you refresh.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {draft.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => resetWorkspace()}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Clear
                    </button>
                  )}
                  {topicId !== "custom" && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(SAMPLE_DRAFTS[topicId] ?? "");
                        setConfidence(3);
                      }}
                      className="rounded-md border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-900 hover:bg-sky-100"
                    >
                      Load sample draft
                    </button>
                  )}
                </div>
              </div>

              <textarea
                rows={6}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Start typing your view here... (at least ${MIN_WORDS} words, e.g., 2–4 short sentences)`}
                className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
              />

              {/* Confidence Calibration Gate */}
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-3 transition ${
                  wordCount >= MIN_WORDS && confidence === null
                    ? "border-amber-300 bg-amber-50/70"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Initial confidence BEFORE checking flags (1–5)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    1 = Just guessing · 5 = Very sure ({wordCount} / {MIN_WORDS}
                    + words)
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

              {hasScanned && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Final confidence AFTER reviewing flags (1–5)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Update after revising your draft (recorded on your exit
                      trace)
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setPostConfidence(num)}
                        className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                          postConfidence === num
                            ? "bg-emerald-700 text-white"
                            : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {scanError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {scanError}
                </div>
              )}

              {/* Primary Action Row + Live Next-Step Helper */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleScan}
                    disabled={!canScan}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Eye className="h-4 w-4" />
                    {scanning
                      ? "Scanning your draft..."
                      : hasScanned
                        ? "Re-Check My Thinking"
                        : "Step 2: Check My Thinking"}
                  </button>

                  {wordCount >= MIN_WORDS && (
                    <button
                      type="button"
                      onClick={handleFinish}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Finish Session
                    </button>
                  )}
                </div>

                <p
                  className={`text-xs font-medium ${
                    canScan && !hasScanned
                      ? "text-emerald-700"
                      : "text-slate-500"
                  }`}
                >
                  {nextActionHint}
                </p>
              </div>

              {/* Interactive Highlighted Draft View */}
              {hasScanned && (
                <div
                  ref={resultsRef}
                  className="space-y-3 border-t border-slate-200 pt-4"
                >
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    {flags.length === 0 ? (
                      <>
                        <span className="font-semibold">
                          No structural gaps flagged:
                        </span>{" "}
                        Your draft already covers a clear stance and reasoning.
                        You can still test Level 2 clues or click Finish
                        Session.
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">
                          Scan complete ({flags.length} flag
                          {flags.length === 1 ? "" : "s"} found):
                        </span>{" "}
                        Click any underlined highlight below or review the cards
                        in the Help Ladder, then edit your paragraph above.
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Your Draft With Silent Flags
                    </h3>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {(Object.keys(FLAG_META) as FlagType[]).map((ft) => (
                        <span
                          key={ft}
                          className={`rounded border px-2 py-0.5 ${FLAG_META[ft].badge}`}
                        >
                          {FLAG_META[ft].symbol} {FLAG_META[ft].label}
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
                    Step 3: Quiet Help Ladder
                  </h2>
                  <p className="text-xs text-slate-500">
                    You choose how much help you want. AI can be wrong—override
                    freely.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  {hasScanned ? `Level ${activeRung} of 3` : "Locked"}
                </span>
              </div>

              {!hasScanned ? (
                <div className="space-y-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-800">
                    Finish Step 1 &amp; click Check My Thinking to unlock 3
                    quiet help levels:
                  </p>
                  <ul className="space-y-2 text-xs text-slate-600">
                    <li className="flex items-start gap-2">
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                        L1
                      </span>
                      <span>
                        <strong>Silent Flags:</strong> Spots missing proof,
                        clashes, or repeated lines in your own text.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                        L2
                      </span>
                      <span>
                        <strong>4 Clue Buttons:</strong> Short thinking prompts
                        if you feel stuck—still no AI essay.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                        L3
                      </span>
                      <span>
                        <strong>Plain Fact Cards:</strong> Short verified
                        research snippets with real links.
                      </span>
                    </li>
                  </ul>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* LEVEL 1: OVERRIDABLE FLAGS */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                        <Eye className="h-3.5 w-3.5" />
                        Level 1 — Clickable Flags (Lightest)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Keep or Dismiss each
                      </span>
                    </div>

                    {flags.length === 0 ? (
                      <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                        No significant gaps detected on this draft. Try Level 2
                        clues below to stress-test your point, or click Finish
                        Session.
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
                                  ? "border-slate-200 bg-slate-50 opacity-75"
                                  : meta.border
                              } ${isSelected ? "ring-1 ring-slate-900" : ""}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`rounded border px-2 py-0.5 text-[11px] font-medium ${meta.badge}`}
                                >
                                  {meta.symbol} {meta.label}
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

                              {flag.status === "dismissed" && (
                                <div
                                  className="mt-2 border-t border-slate-200 pt-2"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <p className="mb-1 text-[10px] font-medium text-slate-500">
                                    AI can be wrong — why dismiss? (optional)
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {DISMISS_REASONS.map((r) => (
                                      <button
                                        key={r.key}
                                        type="button"
                                        onClick={() =>
                                          updateDismissReason(flag.id, r.key)
                                        }
                                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                                          flag.dismissReason === r.key
                                            ? "border-slate-900 bg-slate-900 text-white"
                                            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                                        }`}
                                      >
                                        {r.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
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
                      Level 2 — 4 Thinking Clues (If Stuck)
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
                            Need real facts? Open Level 3 Fact Card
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
                        Level 3 — Verified Fact Card (No AI Essay)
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
