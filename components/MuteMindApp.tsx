"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  HelpCircle,
  Layers,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import {
  CompassType,
  DismissReason,
  FlagType,
  Level1Flag,
} from "@/lib/schema";
import { STRESS_TEST_PROMPTS, TOPICS } from "@/lib/topics";

type WorkspaceMode = "mutemind" | "chat";
type MobilePane = "draft" | "help";
type LadderTab = 1 | 2 | 3;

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
  scanRounds: number;
  priorKeptCount: number;
  priorDismissedCount: number;
  activeRung: LadderTab;
  highestRungUsed: LadderTab;
  activeCompass: CompassType | null;
  showL3Card: boolean;
  l2ManuallyUnlocked: boolean;
  l3ManuallyUnlocked: boolean;
  stressTestOpened: boolean;
  finished: boolean;
  completedSessions: number;
  chatMessages: ChatMsg[];
}

const STORAGE_KEY = "mutemind_workspace_v3";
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
    underline:
      "underline decoration-emerald-600 decoration-2 decoration-solid underline-offset-2",
    border: "border-emerald-300 bg-emerald-50/70",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  needs_proof: {
    symbol: "?",
    label: "Needs proof?",
    bg: "bg-amber-100 hover:bg-amber-200 text-amber-950",
    underline:
      "underline decoration-amber-600 decoration-2 decoration-dashed underline-offset-2",
    border: "border-amber-300 bg-amber-50/70",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
  },
  conflict: {
    symbol: "≠",
    label: "Possible clash",
    bg: "bg-rose-100 hover:bg-rose-200 text-rose-950",
    underline:
      "underline decoration-rose-600 decoration-2 decoration-wavy underline-offset-2",
    border: "border-rose-300 bg-rose-50/70",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  repeated: {
    symbol: "↻",
    label: "Repeated point",
    bg: "bg-violet-100 hover:bg-violet-200 text-violet-950",
    underline:
      "underline decoration-violet-600 decoration-2 decoration-dotted underline-offset-2",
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
  const [pendingTopicSwitch, setPendingTopicSwitch] = useState<string | null>(
    null
  );
  const [showGuide, setShowGuide] = useState<boolean>(false);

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
  const [scanRounds, setScanRounds] = useState<number>(0);
  const [priorKeptCount, setPriorKeptCount] = useState<number>(0);
  const [priorDismissedCount, setPriorDismissedCount] = useState<number>(0);
  const [activeRung, setActiveRung] = useState<LadderTab>(1);
  const [highestRungUsed, setHighestRungUsed] = useState<LadderTab>(1);
  const [activeCompass, setActiveCompass] = useState<CompassType | null>(null);
  const [showL3Card, setShowL3Card] = useState<boolean>(false);
  const [l2ManuallyUnlocked, setL2ManuallyUnlocked] = useState<boolean>(false);
  const [l3ManuallyUnlocked, setL3ManuallyUnlocked] = useState<boolean>(false);
  const [stressTestOpened, setStressTestOpened] = useState<boolean>(false);
  const [finished, setFinished] = useState<boolean>(false);
  const [completedSessions, setCompletedSessions] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);

  // Mobile UX state
  const [mobilePane, setMobilePane] = useState<MobilePane>("draft");
  const [quickEditOpen, setQuickEditOpen] = useState<boolean>(false);

  // Chat AI baseline state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string>("");

  const quickEditRef = useRef<HTMLTextAreaElement | null>(null);
  const mainDraftRef = useRef<HTMLTextAreaElement | null>(null);

  // Restore saved state on mount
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
        if (typeof saved.scanRounds === "number") setScanRounds(saved.scanRounds);
        if (typeof saved.priorKeptCount === "number") {
          setPriorKeptCount(saved.priorKeptCount);
        }
        if (typeof saved.priorDismissedCount === "number") {
          setPriorDismissedCount(saved.priorDismissedCount);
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
        if (typeof saved.l2ManuallyUnlocked === "boolean") {
          setL2ManuallyUnlocked(saved.l2ManuallyUnlocked);
        }
        if (typeof saved.l3ManuallyUnlocked === "boolean") {
          setL3ManuallyUnlocked(saved.l3ManuallyUnlocked);
        }
        if (typeof saved.stressTestOpened === "boolean") {
          setStressTestOpened(saved.stressTestOpened);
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
      // Ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save whenever state changes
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
        scanRounds,
        priorKeptCount,
        priorDismissedCount,
        activeRung,
        highestRungUsed,
        activeCompass,
        showL3Card,
        l2ManuallyUnlocked,
        l3ManuallyUnlocked,
        stressTestOpened,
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
    scanRounds,
    priorKeptCount,
    priorDismissedCount,
    activeRung,
    highestRungUsed,
    activeCompass,
    showL3Card,
    l2ManuallyUnlocked,
    l3ManuallyUnlocked,
    stressTestOpened,
    finished,
    completedSessions,
    chatMessages,
  ]);

  const currentTopic = TOPICS.find((t) => t.id === topicId) ?? null;
  const activeTopicLabel =
    topicId === "custom"
      ? customTopic.trim()
        ? `Custom: ${customTopic.trim().slice(0, 60)}`
        : "Custom Topic"
      : currentTopic?.label ?? "Selected Dilemma";
  const activePrompt =
    topicId === "custom"
      ? customTopic.trim() || "Write your own argument on any topic."
      : currentTopic?.prompt ?? "";

  const wordCount = draft.trim().split(/\s+/).filter(Boolean).length;
  const wordsRemaining = Math.max(0, MIN_WORDS - wordCount);
  const canScan = wordCount >= MIN_WORDS && confidence !== null && !scanning;
  const isTopicLocked =
    mode === "mutemind" &&
    !finished &&
    (draft.trim().length > 0 || hasScanned);

  // Cumulative flag metrics (never wiped on re-scan!)
  const currentKept = flags.filter((f) => f.status === "accepted").length;
  const currentDismissed = flags.filter((f) => f.status === "dismissed").length;
  const totalKept = priorKeptCount + currentKept;
  const totalDismissed = priorDismissedCount + currentDismissed;
  const didRevise =
    Boolean(initialDraft.trim()) && draft.trim() !== initialDraft.trim();

  // Visual Fading logic: dim/fold higher scaffolds as argument improves or across sessions
  const improvementFlagsCount = flags.filter((f) => f.type !== "backed").length;
  const hasBackedEvidence = flags.some((f) => f.type === "backed");
  const isL3Faded =
    hasScanned &&
    !l3ManuallyUnlocked &&
    (completedSessions > 0 ||
      (scanRounds >= 2 && improvementFlagsCount <= 1) ||
      (hasBackedEvidence && improvementFlagsCount <= 1) ||
      improvementFlagsCount === 0);
  const isL2Faded =
    hasScanned &&
    !l2ManuallyUnlocked &&
    improvementFlagsCount === 0 &&
    (scanRounds >= 2 || didRevise || completedSessions > 0);

  const scaffoldStageLabel = !hasScanned
    ? "Attempt First"
    : isL2Faded
      ? "Solo Ready"
      : isL3Faded
        ? "L3 Faded (L1–L2)"
        : "Full Ladder (L1–L3)";

  function resetWorkspace(nextTopicId?: string) {
    if (nextTopicId) setTopicId(nextTopicId);
    setPendingTopicSwitch(null);
    setDraft("");
    setInitialDraft("");
    setConfidence(null);
    setPostConfidence(null);
    setFlags([]);
    setSelectedFlagId(null);
    setScanError("");
    setHasScanned(false);
    setScanRounds(0);
    setPriorKeptCount(0);
    setPriorDismissedCount(0);
    setActiveRung(1);
    setHighestRungUsed(1);
    setActiveCompass(null);
    setShowL3Card(false);
    setL2ManuallyUnlocked(false);
    setL3ManuallyUnlocked(false);
    setStressTestOpened(false);
    setFinished(false);
    setCopied(false);
    setMobilePane("draft");
    setQuickEditOpen(false);
    setChatMessages([]);
    setChatInput("");
    setChatError("");
  }

  function requestTopicSwitch(nextId: string) {
    if (nextId === topicId) return;
    if (isTopicLocked) {
      setPendingTopicSwitch(nextId);
      return;
    }
    resetWorkspace(nextId);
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
      // Preserve prior round's Keep/Dismiss decisions before loading fresh flags
      if (hasScanned && flags.length > 0) {
        setPriorKeptCount((prev) => prev + currentKept);
        setPriorDismissedCount((prev) => prev + currentDismissed);
      }
      const nextFlags: Level1Flag[] = (data.flags ?? []).map((f) => ({
        ...f,
        status: "pending",
      }));
      setFlags(nextFlags);
      setSelectedFlagId(nextFlags[0]?.id ?? null);
      setHasScanned(true);
      setScanRounds((prev) => prev + 1);
      setActiveRung(1);
      setMobilePane("help");
      setQuickEditOpen(false);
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
    setActiveRung(2);
    setHighestRungUsed((prev) => (prev < 2 ? 2 : prev));
  }

  function openLevel3() {
    setL3ManuallyUnlocked(true);
    setShowL3Card(true);
    setActiveRung(3);
    setHighestRungUsed(3);
  }

  function handleSelectLadderTab(tab: LadderTab) {
    setActiveRung(tab);
    if (tab === 2 && !isL2Faded) {
      setHighestRungUsed((prev) => (prev < 2 ? 2 : prev));
    }
    if (tab === 3 && !isL3Faded) {
      setShowL3Card(true);
      setHighestRungUsed(3);
    }
  }

  function handleFinish() {
    setFinished(true);
    setCompletedSessions((prev) => prev + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleCopyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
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
      : currentTopic?.cards[0] ?? null;

  const stressTestPrompt =
    STRESS_TEST_PROMPTS[topicId] ?? STRESS_TEST_PROMPTS.custom;

  const pendingTopicLabel =
    pendingTopicSwitch === "custom"
      ? "Custom Topic"
      : TOPICS.find((t) => t.id === pendingTopicSwitch)?.label ??
        "another topic";

  const confidenceDelta =
    confidence !== null && postConfidence !== null
      ? postConfidence - confidence
      : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-slate-900">
                MuteMind
              </h1>
              <p className="text-[11px] text-slate-500">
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

            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setMode("chat")}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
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
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                  mode === "mutemind"
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                MuteMind
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-4">
        {/* Optional Compact Guide */}
        {showGuide && mode === "mutemind" && !finished && (
          <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-sky-950">
                3-Step Quiet Loop: 1) Write your own view → 2) Inspect silent
                flags → 3) Revise as the AI ladder fades away.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="shrink-0 font-medium text-sky-700 underline"
              >
                Hide
              </button>
            </div>
          </section>
        )}

        {/* Topic Selector with Dilemma Lock */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Dilemma:
              </span>
              {TOPICS.map((t) => {
                const isSelected = topicId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => requestTopicSwitch(t.id)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                      isSelected
                        ? "bg-slate-900 text-white"
                        : isTopicLocked
                          ? "bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {isSelected && isTopicLocked && (
                      <Lock className="h-3 w-3 opacity-80" />
                    )}
                    {t.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => requestTopicSwitch("custom")}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                  topicId === "custom"
                    ? "bg-slate-900 text-white"
                    : isTopicLocked
                      ? "bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {topicId === "custom" && isTopicLocked && (
                  <Lock className="h-3 w-3 opacity-80" />
                )}
                Custom Topic
              </button>
            </div>

            {isTopicLocked && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                <Lock className="h-3 w-3" />
                Locked to active draft
              </span>
            )}
          </div>

          {pendingTopicSwitch && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <span>
                Switch to <strong>{pendingTopicLabel}</strong>? This clears your
                current draft and flags so topics never mix.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => resetWorkspace(pendingTopicSwitch)}
                  className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                >
                  Confirm Switch
                </button>
                <button
                  type="button"
                  onClick={() => setPendingTopicSwitch(null)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  Keep Current
                </button>
              </div>
            </div>
          )}

          {topicId === "custom" ? (
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              disabled={hasScanned}
              placeholder="Enter any policy question or argument prompt..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          ) : (
            <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">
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
                  Baseline Contrast: Normal Chat AI
                </h2>
                <p className="text-xs text-slate-500">
                  On the exact same dilemma, a standard chatbot writes ~120
                  words for you immediately. Switch to{" "}
                  <strong>MuteMind</strong> above to contrast.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setChatInput(
                    "Write a short paragraph answering this topic for me."
                  )
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Try typical student prompt
              </button>
            </div>

            <div className="mb-4 max-h-96 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-4">
              {chatMessages.length === 0 ? (
                <p className="text-center text-xs text-slate-500">
                  Ask the chatbot to answer{" "}
                  <strong>{activeTopicLabel}</strong> to see the default
                  outsourcing loop.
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
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Clean Exit
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                    <Lock className="h-3 w-3" />
                    {activeTopicLabel}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-semibold text-slate-900">
                  Quiet Independence Trace
                </h2>
                <p className="text-xs text-slate-500">
                  No scores, no rankings, no follow-up chat loops — just a transparent record of your own reasoning.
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

            {/* 1-Beat Normal Chat AI vs. MuteMind Contrast Strip */}
            <div className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Normal Chat AI (Baseline)
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Generates a ~120-word answer on demand — easy to copy without
                  forming your own stance first.
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                  MuteMind (This Session)
                </p>
                <p className="mt-1 text-xs font-medium text-emerald-950">
                  AI wrote <strong>0 words</strong>. You wrote{" "}
                  <strong>{wordCount} words</strong> across{" "}
                  <strong>{scanRounds}</strong> scan
                  {scanRounds === 1 ? "" : "s"} and made{" "}
                  <strong>{totalKept + totalDismissed}</strong> flag decisions.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
              {draft}
            </div>

            {didRevise && (
              <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3.5 text-xs">
                <p className="font-semibold text-sky-950">
                  Before → After Self-Revision Trace (AI wrote 0 words)
                </p>
                <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                  Initial draft before first scan:
                </p>
                <p className="mt-0.5 italic text-slate-600">{initialDraft}</p>
              </div>
            )}

            {/* Final Confidence Confirm (if not already tapped) */}
            {postConfidence === null && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                <p className="text-xs font-semibold text-amber-950">
                  Set your final confidence to record shift (1–5):
                </p>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPostConfidence(num)}
                      className="h-7 w-7 rounded-full border border-amber-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-900 hover:text-white"
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Authorship</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  100% Yours
                </p>
                <p className="text-[10px] text-slate-500">
                  {didRevise ? "Self-revised" : "Original kept"}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Scaffold Fading</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  Max L{highestRungUsed} / 3
                </p>
                <p className="text-[10px] text-slate-500">
                  {scaffoldStageLabel}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">Confidence Shift</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {confidence ?? "-"} → {postConfidence ?? "?"} / 5
                </p>
                <p className="text-[10px] text-slate-500">
                  {confidenceDelta === null
                    ? "Tap final above"
                    : confidenceDelta > 0
                      ? `+${confidenceDelta} calibration`
                      : confidenceDelta < 0
                        ? `${confidenceDelta} recalibrated`
                        : "Steady confidence"}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[11px] text-slate-500">
                  Cumulative Choices
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {totalKept} kept · {totalDismissed} dismissed
                </p>
                <p className="text-[10px] text-slate-500">
                  Across {scanRounds} scan{scanRounds === 1 ? "" : "s"}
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
                Try Next Dilemma (L3 Faded)
              </button>
            </div>
          </section>
        ) : (
          /* MODE 2: MUTEMIND NON-CONVERSATIONAL WORKSPACE */
          <div className="space-y-3">
            {/* Mobile Pane Switcher (eliminates long mobile scrolling) */}
            <div className="sticky top-[57px] z-10 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-xs backdrop-blur lg:hidden">
              <button
                type="button"
                onClick={() => setMobilePane("draft")}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  mobilePane === "draft"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                1. Your Draft ({wordCount}w)
              </button>
              <button
                type="button"
                onClick={() => setMobilePane("help")}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  mobilePane === "help"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                2. Flags &amp; Help {hasScanned ? `(${flags.length})` : "(Locked)"}
              </button>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              {/* LEFT: ATTEMPT-FIRST WRITING SPACE */}
              <section
                className={`space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7 ${
                  mobilePane === "help" ? "hidden lg:block" : "block"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Step 1: Write Your Own Argument First
                    </h2>
                    <p className="text-xs text-slate-500">
                      Type 2–4 short sentences ({MIN_WORDS}+ words). Auto-saves
                      across refreshes.
                    </p>
                  </div>
                  {draft.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => resetWorkspace()}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <textarea
                  ref={mainDraftRef}
                  rows={5}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Write your own stance here... (at least ${MIN_WORDS} words, e.g., 2–4 short sentences)`}
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
                />

                {/* Quiet de-emphasized sample preview link (only when empty) */}
                {draft.trim().length === 0 && topicId !== "custom" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(SAMPLE_DRAFTS[topicId] ?? "");
                        setConfidence(3);
                      }}
                      className="text-[11px] font-medium text-slate-400 underline hover:text-slate-600"
                    >
                      Just testing? Load a flawed sample draft
                    </button>
                  </div>
                )}

                {/* Confidence Calibration */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition ${
                      wordCount >= MIN_WORDS && confidence === null
                        ? "border-amber-300 bg-amber-50/70"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800">
                        Before scan (1–5)
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {wordCount} / {MIN_WORDS}+ words
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setConfidence(num)}
                          className={`h-7 w-7 rounded-full text-xs font-semibold transition ${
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
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-2.5">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          After revising (1–5)
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Records confidence shift
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setPostConfidence(num)}
                            className={`h-7 w-7 rounded-full text-xs font-semibold transition ${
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
                </div>

                {scanError && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {scanError}
                  </div>
                )}

                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleScan}
                    disabled={!canScan}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Eye className="h-4 w-4" />
                    {scanning
                      ? "Scanning..."
                      : hasScanned
                        ? `Re-Check Draft (Round ${scanRounds + 1})`
                        : "Check My Thinking"}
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

                {!canScan && !scanning && (
                  <p className="text-xs text-slate-500">
                    {wordsRemaining > 0 && confidence === null
                      ? `Write ${wordsRemaining} more words & pick initial confidence (1–5) to scan.`
                      : wordsRemaining > 0
                        ? `Write ${wordsRemaining} more words to scan.`
                        : "Pick initial confidence (1–5) above to scan."}
                  </p>
                )}

                {/* Interactive Highlighted Draft View */}
                {hasScanned && (
                  <div className="space-y-2.5 border-t border-slate-200 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Highlighted Draft ({flags.length} flag
                        {flags.length === 1 ? "" : "s"})
                      </h3>
                      <div className="flex flex-wrap gap-1 text-[10px]">
                        {(Object.keys(FLAG_META) as FlagType[]).map((ft) => (
                          <span
                            key={ft}
                            className={`rounded border px-1.5 py-0.5 ${FLAG_META[ft].badge}`}
                          >
                            {FLAG_META[ft].symbol} {FLAG_META[ft].label}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
                      {renderHighlightedDraft(
                        draft,
                        flags,
                        selectedFlagId,
                        (id) => {
                          setSelectedFlagId(id);
                          setActiveRung(1);
                          setMobilePane("help");
                        }
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* RIGHT: TABBED & VISUALLY FADING HELP LADDER */}
              <aside
                className={`space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-5 ${
                  mobilePane === "draft" ? "hidden lg:block" : "block"
                }`}
              >
                {/* Header + Visual Fading Scaffold Meter */}
                <div className="space-y-2.5 border-b border-slate-100 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Fading Help Ladder
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Scaffolds step back as your reasoning strengthens.
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        isL2Faded
                          ? "bg-emerald-100 text-emerald-800"
                          : isL3Faded
                            ? "bg-sky-100 text-sky-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {scaffoldStageLabel}
                    </span>
                  </div>

                  {/* Visual Fading Bar */}
                  {hasScanned && (
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold">
                      <div className="rounded-md border border-slate-900 bg-slate-900 px-2 py-1 text-center text-white">
                        L1 Flags · Active
                      </div>
                      <div
                        className={`rounded-md border px-2 py-1 text-center transition ${
                          isL2Faded
                            ? "border-dashed border-emerald-300 bg-emerald-50 text-emerald-700 opacity-75"
                            : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        L2 Clues · {isL2Faded ? "Faded" : "Open"}
                      </div>
                      <div
                        className={`rounded-md border px-2 py-1 text-center transition ${
                          isL3Faded
                            ? "border-dashed border-emerald-300 bg-emerald-50 text-emerald-700 opacity-75"
                            : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        L3 Facts · {isL3Faded ? "Faded" : "Open"}
                      </div>
                    </div>
                  )}
                </div>

                {/* Mobile Inline Quick-Edit Drawer (edit while reading flags!) */}
                {hasScanned && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 lg:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickEditOpen((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {quickEditOpen
                          ? "Hide Quick Draft Editor"
                          : "Edit Draft While Reading Flags"}
                      </button>
                      <button
                        type="button"
                        onClick={handleScan}
                        disabled={!canScan}
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
                      >
                        {scanning ? "..." : "Re-Check"}
                      </button>
                    </div>
                    {quickEditOpen && (
                      <div className="mt-2 space-y-2">
                        <textarea
                          ref={quickEditRef}
                          rows={4}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white p-2 text-xs leading-relaxed focus:border-slate-900 focus:outline-none"
                        />
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{wordCount} words</span>
                          <button
                            type="button"
                            onClick={handleFinish}
                            className="font-semibold text-emerald-700 underline"
                          >
                            Finish Session →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {!hasScanned ? (
                  <div className="space-y-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-800">
                      Write your own view first to unlock the 3-level ladder:
                    </p>
                    <ul className="space-y-2 text-xs text-slate-600">
                      <li className="flex items-start gap-2">
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                          L1
                        </span>
                        <span>
                          <strong>Silent Flags:</strong> Clickable reasoning
                          checks on your exact sentences.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                          L2
                        </span>
                        <span>
                          <strong>Clues + Stress-Test:</strong> Short blind-spot
                          prompts and a 1-line pushback.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                          L3
                        </span>
                        <span>
                          <strong>Verified Fact Cards:</strong> Short cited
                          snippets that fade away as your draft improves.
                        </span>
                      </li>
                    </ul>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {/* Compact Segmented Tabs for L1 / L2 / L3 */}
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium">
                      <button
                        type="button"
                        onClick={() => handleSelectLadderTab(1)}
                        className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 transition ${
                          activeRung === 1
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        L1 ({flags.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectLadderTab(2)}
                        className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 transition ${
                          activeRung === 2
                            ? "bg-white text-slate-900 shadow-xs"
                            : isL2Faded
                              ? "text-slate-400 hover:text-slate-700"
                              : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {isL2Faded ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <Compass className="h-3.5 w-3.5" />
                        )}
                        L2 Clues
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectLadderTab(3)}
                        className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 transition ${
                          activeRung === 3
                            ? "bg-white text-slate-900 shadow-xs"
                            : isL3Faded
                              ? "text-slate-400 hover:text-slate-700"
                              : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {isL3Faded ? (
                          <Lock className="h-3 w-3" />
                        ) : (
                          <BookOpen className="h-3.5 w-3.5" />
                        )}
                        L3 Facts
                      </button>
                    </div>

                    {/* TAB 1: OVERRIDABLE FLAGS */}
                    {activeRung === 1 && (
                      <div className="space-y-2.5">
                        {flags.length === 0 ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                            <p className="font-semibold">
                              Strong draft — 0 structural gaps flagged.
                            </p>
                            <p className="mt-1 text-emerald-800">
                              Higher scaffolds have faded so you can finish
                              independently, or test yourself with a Level 2
                              stress-test.
                            </p>
                          </div>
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
                                          updateFlagStatus(
                                            flag.id,
                                            "dismissed"
                                          );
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
                                        AI can be wrong — why dismiss?
                                        (optional)
                                      </p>
                                      <div className="flex flex-wrap gap-1">
                                        {DISMISS_REASONS.map((r) => (
                                          <button
                                            key={r.key}
                                            type="button"
                                            onClick={() =>
                                              updateDismissReason(
                                                flag.id,
                                                r.key
                                              )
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

                        <p className="text-[11px] text-slate-500">
                          Session choices so far:{" "}
                          <strong>{totalKept} kept</strong> ·{" "}
                          <strong>{totalDismissed} dismissed</strong>
                        </p>
                      </div>
                    )}

                    {/* TAB 2: BLIND-SPOT COMPASS + CALM STRESS-TEST */}
                    {activeRung === 2 && (
                      <div className="space-y-3">
                        {isL2Faded ? (
                          <div className="space-y-2.5 rounded-lg border border-dashed border-emerald-300 bg-emerald-50/70 p-4 text-center">
                            <p className="text-xs font-semibold text-emerald-950">
                              Level 2 Faded — You&apos;re Ready to Reason Solo
                            </p>
                            <p className="text-[11px] text-emerald-800">
                              Your revised draft triggered 0 improvement flags.
                              MuteMind steps back automatically so you stay
                              independent.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setL2ManuallyUnlocked(true);
                                setHighestRungUsed((prev) =>
                                  prev < 2 ? 2 : prev
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              Unlock Clues Anyway
                            </button>
                          </div>
                        ) : (
                          <>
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
                                    COMPASS_ITEMS.find(
                                      (c) => c.key === activeCompass
                                    )?.cue
                                  }
                                </p>
                                <button
                                  type="button"
                                  onClick={openLevel3}
                                  className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                                >
                                  <BookOpen className="h-3 w-3" />
                                  Open matching Level 3 Fact Card
                                </button>
                              </div>
                            )}

                            {/* Calm 1-Line Counter-Stance Stress-Test */}
                            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-950">
                                  <Sparkles className="h-3.5 w-3.5" />
                                  Stress-Test Your Claim (1-Line Pushback)
                                </span>
                                {!stressTestOpened && (
                                  <button
                                    type="button"
                                    onClick={() => setStressTestOpened(true)}
                                    className="rounded-md bg-sky-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-800"
                                  >
                                    Show Pushback
                                  </button>
                                )}
                              </div>
                              {stressTestOpened ? (
                                <div className="mt-2 space-y-2">
                                  <p className="text-xs leading-relaxed text-sky-950">
                                    {stressTestPrompt}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setQuickEditOpen(true);
                                      setTimeout(() => {
                                        quickEditRef.current?.focus();
                                        mainDraftRef.current?.focus();
                                      }, 50);
                                    }}
                                    className="text-[11px] font-semibold text-sky-800 underline hover:text-sky-950"
                                  >
                                    Add 1 sentence defending your view →
                                  </button>
                                </div>
                              ) : (
                                <p className="mt-1 text-[11px] text-sky-800">
                                  Want deeper friction? Test your argument
                                  against one calm counter-objection (still 0 AI
                                  prose).
                                </p>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* TAB 3: VERIFIED FACT CARDS (VISUALLY FADES WHEN STRONG) */}
                    {activeRung === 3 && (
                      <div className="space-y-3">
                        {isL3Faded ? (
                          <div className="space-y-2.5 rounded-lg border border-dashed border-emerald-300 bg-emerald-50/70 p-4 text-center">
                            <p className="text-xs font-semibold text-emerald-950">
                              Level 3 Faded — Stronger Argument Detected
                            </p>
                            <p className="text-[11px] text-emerald-800">
                              Because you{" "}
                              {completedSessions > 0
                                ? `already completed ${completedSessions} session${completedSessions === 1 ? "" : "s"}`
                                : "strengthened your draft with evidence"}
                              , MuteMind fades external fact cards first to keep
                              you thinking independently.
                            </p>
                            <button
                              type="button"
                              onClick={openLevel3}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              Unlock Verified Fact Cards
                            </button>
                          </div>
                        ) : currentTopic ? (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap gap-1">
                              {COMPASS_ITEMS.map((item) => (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() => {
                                    setActiveCompass(item.key);
                                    setShowL3Card(true);
                                    setHighestRungUsed(3);
                                  }}
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                    (activeCompass ?? currentTopic.cards[0]?.compass) ===
                                    item.key
                                      ? "bg-slate-900 text-white"
                                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                  }`}
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>

                            {matchedCard && (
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
                            )}
                          </div>
                        ) : (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                            Anti-hallucination guardrail: Pre-verified source
                            cards are locked to built-in dilemmas so the AI
                            never invents fake links. Use Level 1 &amp; Level 2
                            for custom topics.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
