"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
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
import { TOPICS, TRANSFER_QUESTION } from "@/lib/topics";

type TrackCode = "A" | "B" | "C" | "D";
type TaskMode = "chat" | "mutemind";
type Stage = "consent" | "task1" | "task2" | "transfer" | "done";
type ToolChoice = "chat" | "mutemind" | "same";
type MobilePane = "primary" | "secondary";
type LadderTab = 1 | 2 | 3;

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

interface TaskPlan {
  mode: TaskMode;
  topicIndex: 0 | 1;
}

interface TaskResult {
  orderIndex: 1 | 2;
  mode: TaskMode;
  topicId: string;
  initialDraft: string;
  revisedAfterScan: boolean;
  answer: string;
  wordCount: number;
  durationSec: number;
  preConfidence: number | null;
  postConfidence: number;
  chatTurns: number;
  scanCount: number;
  flagsShown: number;
  flagsKept: number;
  flagsDismissed: number;
  dismissReasonsSummary: string;
  highestRungUsed: LadderTab;
  compassClicks: number;
  l3Opened: boolean;
  modelsUsed: string[];
}

interface FlatStudyPayload {
  participantId: string;
  submittedAt: string;
  track: TrackCode;
  orderLabel: string;
  totalDurationSec: number;
  isRushed: string;
  t1_mode: TaskMode;
  t1_topic: string;
  t1_answer: string;
  t1_words: number;
  t1_sec: number;
  t1_preConf: number | string;
  t1_postConf: number;
  t1_chatTurns: number;
  t1_scans: number;
  t1_flagsShown: number;
  t1_flagsKept: number;
  t1_flagsDismissed: number;
  t1_highestRung: number;
  t1_compassClicks: number;
  t1_l3Opened: string;
  t2_mode: TaskMode;
  t2_topic: string;
  t2_answer: string;
  t2_words: number;
  t2_sec: number;
  t2_preConf: number | string;
  t2_postConf: number;
  t2_chatTurns: number;
  t2_scans: number;
  t2_flagsShown: number;
  t2_flagsKept: number;
  t2_flagsDismissed: number;
  t2_highestRung: number;
  t2_compassClicks: number;
  t2_l3Opened: string;
  transferAnswer: string;
  transferWords: number;
  transferConfidence: number;
  transferSec: number;
  preferredTool: ToolChoice;
  ownershipTool: ToolChoice;
  feedbackQuote: string;
  t1_initialDraft: string;
  t1_revised: string;
  t1_dismissReasons: string;
  t2_initialDraft: string;
  t2_revised: string;
  t2_dismissReasons: string;
  modelsUsed: string;
}

interface SavedStudyState {
  participantId: string;
  track: TrackCode;
  stage: Stage;
  consented: boolean;
  studyStartMs: number | null;
  stageStartMs: number | null;
  task1Result: TaskResult | null;
  task2Result: TaskResult | null;
  draft: string;
  initialDraft: string;
  preConfidence: number | null;
  postConfidence: number | null;
  chatMessages: ChatMsg[];
  chatTurns: number;
  flags: Level1Flag[];
  priorFlagsShown: number;
  priorFlagsKept: number;
  priorFlagsDismissed: number;
  priorDismissReasons: string[];
  hasScanned: boolean;
  scanCount: number;
  activeRung: LadderTab;
  highestRungUsed: LadderTab;
  activeCompass: CompassType | null;
  compassClicks: number;
  showL3Card: boolean;
  l3Opened: boolean;
  taskModels: string[];
  transferAnswer: string;
  transferConfidence: number | null;
  preferredTool: ToolChoice | null;
  ownershipTool: ToolChoice | null;
  feedbackQuote: string;
  finalPayload: FlatStudyPayload | null;
  savedToSheet: boolean;
  submitMessage: string;
}

const STORAGE_KEY = "mutemind_study_v3";
const MIN_TASK_WORDS = 20;
const MIN_TRANSFER_WORDS = 15;

const TRACK_CODES: TrackCode[] = ["A", "B", "C", "D"];

const TRACKS: Record<TrackCode, { label: string; steps: [TaskPlan, TaskPlan] }> = {
  A: {
    label: "Chat(D1) -> MuteMind(D2)",
    steps: [
      { mode: "chat", topicIndex: 0 },
      { mode: "mutemind", topicIndex: 1 },
    ],
  },
  B: {
    label: "Chat(D2) -> MuteMind(D1)",
    steps: [
      { mode: "chat", topicIndex: 1 },
      { mode: "mutemind", topicIndex: 0 },
    ],
  },
  C: {
    label: "MuteMind(D1) -> Chat(D2)",
    steps: [
      { mode: "mutemind", topicIndex: 0 },
      { mode: "chat", topicIndex: 1 },
    ],
  },
  D: {
    label: "MuteMind(D2) -> Chat(D1)",
    steps: [
      { mode: "mutemind", topicIndex: 1 },
      { mode: "chat", topicIndex: 0 },
    ],
  },
};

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

const COMPASS_ITEMS: { key: CompassType; label: string; cue: string }[] = [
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

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function generateParticipantId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `MM-${num}`;
}

function pickRandomTrack(): TrackCode {
  return TRACK_CODES[Math.floor(Math.random() * TRACK_CODES.length)];
}

function summarizeDismissReasons(
  priorReasons: string[],
  currentFlags: Level1Flag[]
): string {
  const counts: Record<string, number> = {};
  for (const r of priorReasons) {
    counts[r] = (counts[r] ?? 0) + 1;
  }
  for (const f of currentFlags) {
    if (f.status === "dismissed") {
      const key = f.dismissReason ?? "unspecified";
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  return Object.entries(counts)
    .map(([k, v]) => `${k}:${v}`)
    .join(", ");
}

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

export default function StudyFlow() {
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [participantId, setParticipantId] = useState<string>("MM-....");
  const [track, setTrack] = useState<TrackCode>("A");
  const [stage, setStage] = useState<Stage>("consent");
  const [consented, setConsented] = useState<boolean>(false);

  const [studyStartMs, setStudyStartMs] = useState<number | null>(null);
  const [stageStartMs, setStageStartMs] = useState<number | null>(null);
  const [task1Result, setTask1Result] = useState<TaskResult | null>(null);
  const [task2Result, setTask2Result] = useState<TaskResult | null>(null);

  // Active task state
  const [draft, setDraft] = useState<string>("");
  const [initialDraft, setInitialDraft] = useState<string>("");
  const [preConfidence, setPreConfidence] = useState<number | null>(null);
  const [postConfidence, setPostConfidence] = useState<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string>("");
  const [chatTurns, setChatTurns] = useState<number>(0);

  const [flags, setFlags] = useState<Level1Flag[]>([]);
  const [priorFlagsShown, setPriorFlagsShown] = useState<number>(0);
  const [priorFlagsKept, setPriorFlagsKept] = useState<number>(0);
  const [priorFlagsDismissed, setPriorFlagsDismissed] = useState<number>(0);
  const [priorDismissReasons, setPriorDismissReasons] = useState<string[]>([]);
  const [selectedFlagId, setSelectedFlagId] = useState<string | null>(null);
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string>("");
  const [hasScanned, setHasScanned] = useState<boolean>(false);
  const [scanCount, setScanCount] = useState<number>(0);
  const [activeRung, setActiveRung] = useState<LadderTab>(1);
  const [highestRungUsed, setHighestRungUsed] = useState<LadderTab>(1);
  const [activeCompass, setActiveCompass] = useState<CompassType | null>(null);
  const [compassClicks, setCompassClicks] = useState<number>(0);
  const [showL3Card, setShowL3Card] = useState<boolean>(false);
  const [l3Opened, setL3Opened] = useState<boolean>(false);
  const [taskModels, setTaskModels] = useState<string[]>([]);

  // Mobile UX state
  const [mobilePane, setMobilePane] = useState<MobilePane>("primary");
  const [quickEditOpen, setQuickEditOpen] = useState<boolean>(false);

  // Transfer & reflection state
  const [transferAnswer, setTransferAnswer] = useState<string>("");
  const [transferConfidence, setTransferConfidence] = useState<number | null>(
    null
  );
  const [preferredTool, setPreferredTool] = useState<ToolChoice | null>(null);
  const [ownershipTool, setOwnershipTool] = useState<ToolChoice | null>(null);
  const [feedbackQuote, setFeedbackQuote] = useState<string>("");

  // Submission state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [finalPayload, setFinalPayload] = useState<FlatStudyPayload | null>(
    null
  );
  const [savedToSheet, setSavedToSheet] = useState<boolean>(false);
  const [submitMessage, setSubmitMessage] = useState<string>("");
  const [copiedBackup, setCopiedBackup] = useState<boolean>(false);

  // Restore saved progress on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SavedStudyState>;
        setParticipantId(
          typeof saved.participantId === "string" &&
            saved.participantId.startsWith("MM-")
            ? saved.participantId
            : generateParticipantId()
        );
        setTrack(
          saved.track && TRACK_CODES.includes(saved.track)
            ? saved.track
            : pickRandomTrack()
        );
        if (
          saved.stage === "consent" ||
          saved.stage === "task1" ||
          saved.stage === "task2" ||
          saved.stage === "transfer" ||
          saved.stage === "done"
        ) {
          setStage(saved.stage);
        }
        if (typeof saved.consented === "boolean") setConsented(saved.consented);
        if (typeof saved.studyStartMs === "number") {
          setStudyStartMs(saved.studyStartMs);
        }
        if (typeof saved.stageStartMs === "number") {
          setStageStartMs(saved.stageStartMs);
        }
        if (saved.task1Result) setTask1Result(saved.task1Result);
        if (saved.task2Result) setTask2Result(saved.task2Result);
        if (typeof saved.draft === "string") setDraft(saved.draft);
        if (typeof saved.initialDraft === "string") {
          setInitialDraft(saved.initialDraft);
        }
        if (typeof saved.preConfidence === "number") {
          setPreConfidence(saved.preConfidence);
        }
        if (typeof saved.postConfidence === "number") {
          setPostConfidence(saved.postConfidence);
        }
        if (Array.isArray(saved.chatMessages)) {
          setChatMessages(saved.chatMessages);
        }
        if (typeof saved.chatTurns === "number") setChatTurns(saved.chatTurns);
        if (Array.isArray(saved.flags)) setFlags(saved.flags);
        if (typeof saved.priorFlagsShown === "number") {
          setPriorFlagsShown(saved.priorFlagsShown);
        }
        if (typeof saved.priorFlagsKept === "number") {
          setPriorFlagsKept(saved.priorFlagsKept);
        }
        if (typeof saved.priorFlagsDismissed === "number") {
          setPriorFlagsDismissed(saved.priorFlagsDismissed);
        }
        if (Array.isArray(saved.priorDismissReasons)) {
          setPriorDismissReasons(saved.priorDismissReasons);
        }
        if (typeof saved.hasScanned === "boolean") {
          setHasScanned(saved.hasScanned);
        }
        if (typeof saved.scanCount === "number") setScanCount(saved.scanCount);
        if (
          saved.activeRung === 1 ||
          saved.activeRung === 2 ||
          saved.activeRung === 3
        ) {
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
        if (typeof saved.compassClicks === "number") {
          setCompassClicks(saved.compassClicks);
        }
        if (typeof saved.showL3Card === "boolean") {
          setShowL3Card(saved.showL3Card);
        }
        if (typeof saved.l3Opened === "boolean") setL3Opened(saved.l3Opened);
        if (Array.isArray(saved.taskModels)) setTaskModels(saved.taskModels);
        if (typeof saved.transferAnswer === "string") {
          setTransferAnswer(saved.transferAnswer);
        }
        if (typeof saved.transferConfidence === "number") {
          setTransferConfidence(saved.transferConfidence);
        }
        if (saved.preferredTool) setPreferredTool(saved.preferredTool);
        if (saved.ownershipTool) setOwnershipTool(saved.ownershipTool);
        if (typeof saved.feedbackQuote === "string") {
          setFeedbackQuote(saved.feedbackQuote);
        }
        if (saved.finalPayload) setFinalPayload(saved.finalPayload);
        if (typeof saved.savedToSheet === "boolean") {
          setSavedToSheet(saved.savedToSheet);
        }
        if (typeof saved.submitMessage === "string") {
          setSubmitMessage(saved.submitMessage);
        }
      } else {
        setParticipantId(generateParticipantId());
        setTrack(pickRandomTrack());
      }
    } catch {
      setParticipantId(generateParticipantId());
      setTrack(pickRandomTrack());
    } finally {
      setHydrated(true);
    }
  }, []);

  // Auto-save every change to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      const stateToSave: SavedStudyState = {
        participantId,
        track,
        stage,
        consented,
        studyStartMs,
        stageStartMs,
        task1Result,
        task2Result,
        draft,
        initialDraft,
        preConfidence,
        postConfidence,
        chatMessages,
        chatTurns,
        flags,
        priorFlagsShown,
        priorFlagsKept,
        priorFlagsDismissed,
        priorDismissReasons,
        hasScanned,
        scanCount,
        activeRung,
        highestRungUsed,
        activeCompass,
        compassClicks,
        showL3Card,
        l3Opened,
        taskModels,
        transferAnswer,
        transferConfidence,
        preferredTool,
        ownershipTool,
        feedbackQuote,
        finalPayload,
        savedToSheet,
        submitMessage,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    participantId,
    track,
    stage,
    consented,
    studyStartMs,
    stageStartMs,
    task1Result,
    task2Result,
    draft,
    initialDraft,
    preConfidence,
    postConfidence,
    chatMessages,
    chatTurns,
    flags,
    priorFlagsShown,
    priorFlagsKept,
    priorFlagsDismissed,
    priorDismissReasons,
    hasScanned,
    scanCount,
    activeRung,
    highestRungUsed,
    activeCompass,
    compassClicks,
    showL3Card,
    l3Opened,
    taskModels,
    transferAnswer,
    transferConfidence,
    preferredTool,
    ownershipTool,
    feedbackQuote,
    finalPayload,
    savedToSheet,
    submitMessage,
  ]);

  const activeTaskIndex: 0 | 1 | null =
    stage === "task1" ? 0 : stage === "task2" ? 1 : null;
  const activePlan =
    activeTaskIndex !== null ? TRACKS[track].steps[activeTaskIndex] : null;
  const activeTopic =
    activePlan !== null ? TOPICS[activePlan.topicIndex] : null;

  function clearActiveTaskState() {
    setDraft("");
    setInitialDraft("");
    setPreConfidence(null);
    setPostConfidence(null);
    setChatMessages([]);
    setChatInput("");
    setChatError("");
    setChatTurns(0);
    setFlags([]);
    setPriorFlagsShown(0);
    setPriorFlagsKept(0);
    setPriorFlagsDismissed(0);
    setPriorDismissReasons([]);
    setSelectedFlagId(null);
    setScanError("");
    setHasScanned(false);
    setScanCount(0);
    setActiveRung(1);
    setHighestRungUsed(1);
    setActiveCompass(null);
    setCompassClicks(0);
    setShowL3Card(false);
    setL3Opened(false);
    setTaskModels([]);
    setMobilePane("primary");
    setQuickEditOpen(false);
  }

  function handleStartStudy() {
    if (!consented) return;
    const now = Date.now();
    setStudyStartMs(now);
    setStageStartMs(now);
    clearActiveTaskState();
    setStage("task1");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTopic) return;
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
    setChatTurns((prev) => prev + 1);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: activeTopic.prompt,
          messages: nextMessages,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        modelUsed?: string;
        error?: string;
      };
      if (!res.ok || data.error) {
        setChatError(
          data.error ?? "Chat AI is briefly busy. Please tap Send again."
        );
        return;
      }
      if (data.modelUsed) {
        setTaskModels((prev) =>
          prev.includes(data.modelUsed!) ? prev : [...prev, data.modelUsed!]
        );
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

  async function handleScan() {
    if (!activeTopic) return;
    const words = countWords(draft);
    if (words < MIN_TASK_WORDS || preConfidence === null || scanning) return;

    setScanning(true);
    setScanError("");
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: activeTopic.prompt, draft }),
      });
      const data = (await res.json()) as {
        flags?: Omit<Level1Flag, "status" | "dismissReason">[];
        modelUsed?: string;
        error?: string;
      };
      if (!res.ok || data.error) {
        setScanError(
          data.error ??
            "AI servers are briefly busy. Your text is saved — please tap again."
        );
        return;
      }
      if (!initialDraft) {
        setInitialDraft(draft);
      }
      if (data.modelUsed) {
        setTaskModels((prev) =>
          prev.includes(data.modelUsed!) ? prev : [...prev, data.modelUsed!]
        );
      }
      // Preserve cumulative flag telemetry before loading new scan flags
      if (hasScanned && flags.length > 0) {
        setPriorFlagsShown((prev) => prev + flags.length);
        setPriorFlagsKept(
          (prev) => prev + flags.filter((f) => f.status === "accepted").length
        );
        setPriorFlagsDismissed(
          (prev) => prev + flags.filter((f) => f.status === "dismissed").length
        );
        const dismissedThisRound = flags
          .filter((f) => f.status === "dismissed")
          .map((f) => f.dismissReason ?? "unspecified");
        if (dismissedThisRound.length > 0) {
          setPriorDismissReasons((prev) => [...prev, ...dismissedThisRound]);
        }
      }
      const nextFlags: Level1Flag[] = (data.flags ?? []).map((f) => ({
        ...f,
        status: "pending",
      }));
      setFlags(nextFlags);
      setSelectedFlagId(nextFlags[0]?.id ?? null);
      setHasScanned(true);
      setScanCount((prev) => prev + 1);
      setActiveRung(1);
      setMobilePane("secondary");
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
    setCompassClicks((prev) => prev + 1);
    setActiveRung(2);
    setHighestRungUsed((prev) => (prev < 2 ? 2 : prev));
  }

  function openLevel3() {
    setShowL3Card(true);
    setL3Opened(true);
    setActiveRung(3);
    setHighestRungUsed(3);
  }

  function handleSelectLadderTab(tab: LadderTab) {
    setActiveRung(tab);
    if (tab === 2) {
      setHighestRungUsed((prev) => (prev < 2 ? 2 : prev));
    }
    if (tab === 3) {
      setShowL3Card(true);
      setL3Opened(true);
      setHighestRungUsed(3);
    }
  }

  function handleCompleteActiveTask() {
    if (!activePlan || !activeTopic || activeTaskIndex === null) return;
    if (countWords(draft) < MIN_TASK_WORDS || postConfidence === null) return;
    if (activePlan.mode === "mutemind" && !hasScanned) return;

    const now = Date.now();
    const durationSec = stageStartMs
      ? Math.max(1, Math.round((now - stageStartMs) / 1000))
      : 0;

    const currentKept = flags.filter((f) => f.status === "accepted").length;
    const currentDismissed = flags.filter(
      (f) => f.status === "dismissed"
    ).length;

    const result: TaskResult = {
      orderIndex: activeTaskIndex === 0 ? 1 : 2,
      mode: activePlan.mode,
      topicId: activeTopic.id,
      initialDraft: activePlan.mode === "mutemind" ? initialDraft : "",
      revisedAfterScan:
        activePlan.mode === "mutemind" &&
        Boolean(initialDraft.trim()) &&
        draft.trim() !== initialDraft.trim(),
      answer: draft.trim(),
      wordCount: countWords(draft),
      durationSec,
      preConfidence: activePlan.mode === "mutemind" ? preConfidence : null,
      postConfidence,
      chatTurns: activePlan.mode === "chat" ? chatTurns : 0,
      scanCount: activePlan.mode === "mutemind" ? scanCount : 0,
      flagsShown:
        activePlan.mode === "mutemind" ? priorFlagsShown + flags.length : 0,
      flagsKept:
        activePlan.mode === "mutemind" ? priorFlagsKept + currentKept : 0,
      flagsDismissed:
        activePlan.mode === "mutemind"
          ? priorFlagsDismissed + currentDismissed
          : 0,
      dismissReasonsSummary:
        activePlan.mode === "mutemind"
          ? summarizeDismissReasons(priorDismissReasons, flags)
          : "",
      highestRungUsed: activePlan.mode === "mutemind" ? highestRungUsed : 1,
      compassClicks: activePlan.mode === "mutemind" ? compassClicks : 0,
      l3Opened: activePlan.mode === "mutemind" ? l3Opened : false,
      modelsUsed: taskModels,
    };

    if (activeTaskIndex === 0) {
      setTask1Result(result);
      clearActiveTaskState();
      setStageStartMs(now);
      setStage("task2");
    } else {
      setTask2Result(result);
      clearActiveTaskState();
      setStageStartMs(now);
      setStage("transfer");
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function postPayloadToSheet(payload: FlatStudyPayload) {
    setSubmitting(true);
    setSubmitMessage("");
    try {
      const res = await fetch("/api/study-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        savedToSheet?: boolean;
        message?: string;
      };
      if (res.ok && data.savedToSheet) {
        setSavedToSheet(true);
        setSubmitMessage(
          "Your anonymous answers were saved automatically. You can safely close this tab now!"
        );
      } else {
        setSavedToSheet(false);
        setSubmitMessage(
          data.message ??
            "Could not reach the automatic sheet right now. You can retry or copy the backup below."
        );
      }
    } catch {
      setSavedToSheet(false);
      setSubmitMessage(
        "Network error while saving automatically. Tap Retry Save or copy the backup below."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitStudy() {
    if (
      !task1Result ||
      !task2Result ||
      countWords(transferAnswer) < MIN_TRANSFER_WORDS ||
      transferConfidence === null ||
      preferredTool === null ||
      ownershipTool === null ||
      submitting
    ) {
      return;
    }

    const now = Date.now();
    const totalDurationSec = studyStartMs
      ? Math.max(1, Math.round((now - studyStartMs) / 1000))
      : task1Result.durationSec + task2Result.durationSec;
    const transferSec = stageStartMs
      ? Math.max(1, Math.round((now - stageStartMs) / 1000))
      : 0;

    const allModels = Array.from(
      new Set([...task1Result.modelsUsed, ...task2Result.modelsUsed])
    ).join(", ");

    const payload: FlatStudyPayload = {
      participantId,
      submittedAt: new Date(now).toISOString(),
      track,
      orderLabel: TRACKS[track].label,
      totalDurationSec,
      isRushed: totalDurationSec < 120 ? "YES" : "NO",
      t1_mode: task1Result.mode,
      t1_topic: task1Result.topicId,
      t1_answer: task1Result.answer,
      t1_words: task1Result.wordCount,
      t1_sec: task1Result.durationSec,
      t1_preConf: task1Result.preConfidence ?? "",
      t1_postConf: task1Result.postConfidence,
      t1_chatTurns: task1Result.chatTurns,
      t1_scans: task1Result.scanCount,
      t1_flagsShown: task1Result.flagsShown,
      t1_flagsKept: task1Result.flagsKept,
      t1_flagsDismissed: task1Result.flagsDismissed,
      t1_highestRung: task1Result.highestRungUsed,
      t1_compassClicks: task1Result.compassClicks,
      t1_l3Opened: task1Result.l3Opened ? "YES" : "NO",
      t2_mode: task2Result.mode,
      t2_topic: task2Result.topicId,
      t2_answer: task2Result.answer,
      t2_words: task2Result.wordCount,
      t2_sec: task2Result.durationSec,
      t2_preConf: task2Result.preConfidence ?? "",
      t2_postConf: task2Result.postConfidence,
      t2_chatTurns: task2Result.chatTurns,
      t2_scans: task2Result.scanCount,
      t2_flagsShown: task2Result.flagsShown,
      t2_flagsKept: task2Result.flagsKept,
      t2_flagsDismissed: task2Result.flagsDismissed,
      t2_highestRung: task2Result.highestRungUsed,
      t2_compassClicks: task2Result.compassClicks,
      t2_l3Opened: task2Result.l3Opened ? "YES" : "NO",
      transferAnswer: transferAnswer.trim(),
      transferWords: countWords(transferAnswer),
      transferConfidence,
      transferSec,
      preferredTool,
      ownershipTool,
      feedbackQuote: feedbackQuote.trim(),
      t1_initialDraft: task1Result.initialDraft,
      t1_revised:
        task1Result.mode === "mutemind"
          ? task1Result.revisedAfterScan
            ? "YES"
            : "NO"
          : "",
      t1_dismissReasons: task1Result.dismissReasonsSummary,
      t2_initialDraft: task2Result.initialDraft,
      t2_revised:
        task2Result.mode === "mutemind"
          ? task2Result.revisedAfterScan
            ? "YES"
            : "NO"
          : "",
      t2_dismissReasons: task2Result.dismissReasonsSummary,
      modelsUsed: allModels,
    };

    setFinalPayload(payload);
    await postPayloadToSheet(payload);
    setStage("done");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleResetNewSession() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setParticipantId(generateParticipantId());
    setTrack(pickRandomTrack());
    setStage("consent");
    setConsented(false);
    setStudyStartMs(null);
    setStageStartMs(null);
    setTask1Result(null);
    setTask2Result(null);
    clearActiveTaskState();
    setTransferAnswer("");
    setTransferConfidence(null);
    setPreferredTool(null);
    setOwnershipTool(null);
    setFeedbackQuote("");
    setFinalPayload(null);
    setSavedToSheet(false);
    setSubmitMessage("");
  }

  async function handleCopyBackup() {
    if (!finalPayload) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(finalPayload, null, 2));
      setCopiedBackup(true);
      setTimeout(() => setCopiedBackup(false), 1800);
    } catch {
      // Ignore
    }
  }

  function handleDownloadBackup() {
    if (!finalPayload) return;
    const blob = new Blob([JSON.stringify(finalPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mutemind-${finalPayload.participantId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const matchedCard =
    activeTopic && activeCompass
      ? activeTopic.cards.find((c) => c.compass === activeCompass) ?? null
      : activeTopic?.cards[0] ?? null;

  const currentWords = countWords(draft);
  const wordsRemaining = Math.max(0, MIN_TASK_WORDS - currentWords);
  const canScan =
    currentWords >= MIN_TASK_WORDS && preConfidence !== null && !scanning;
  const canFinishTask =
    currentWords >= MIN_TASK_WORDS &&
    postConfidence !== null &&
    (activePlan?.mode === "chat" || hasScanned);

  const transferWords = countWords(transferAnswer);
  const canSubmitFinal =
    transferWords >= MIN_TRANSFER_WORDS &&
    transferConfidence !== null &&
    preferredTool !== null &&
    ownershipTool !== null &&
    !submitting;

  const progressSteps = [
    { key: "task1", label: "Task 1" },
    { key: "task2", label: "Task 2" },
    { key: "transfer", label: "Final Check" },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-slate-900">
                MuteMind Student Study
              </h1>
              <p className="text-[11px] text-slate-500">
                ID: <span className="font-medium">{participantId}</span>
                {stage !== "consent" && stage !== "done" && (
                  <span className="ml-1.5 text-emerald-700">· Auto-saved</span>
                )}
              </p>
            </div>
          </div>

          {stage !== "consent" && stage !== "done" && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium">
              {progressSteps.map((s, idx) => {
                const isActive = stage === s.key;
                const isDone =
                  (s.key === "task1" &&
                    (stage === "task2" || stage === "transfer")) ||
                  (s.key === "task2" && stage === "transfer");
                return (
                  <span
                    key={s.key}
                    className={`rounded-full px-2.5 py-1 ${
                      isDone
                        ? "bg-emerald-100 text-emerald-800"
                        : isActive
                          ? "bg-slate-900 text-white"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {idx + 1}. {s.label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5">
        {/* STAGE 0: CONSENT */}
        {stage === "consent" && (
          <section className="mx-auto max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-900">
                <ShieldCheck className="h-3.5 w-3.5" />
                8–10 Minute Anonymous Student Study
              </span>
              <h2 className="mt-3 text-xl font-semibold text-slate-900">
                How does AI shape the way students think?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                You will write short paragraphs (2–4 sentences each) on two
                everyday college dilemmas — one using a{" "}
                <strong>Normal Chat AI</strong> and one using{" "}
                <strong>MuteMind</strong> (a silent AI that flags gaps without
                writing for you) — followed by one quick unaided question.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
              <p className="font-semibold text-slate-900">
                Privacy &amp; Voluntary Participation:
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>100% Anonymous:</strong> No name, email, login, or IP
                  address is collected. You are identified only as{" "}
                  <strong>{participantId}</strong>.
                </li>
                <li>
                  <strong>Refresh-safe:</strong> Your typing auto-saves in your
                  browser so an accidental refresh won&apos;t wipe your answer.
                </li>
                <li>
                  <strong>No grading:</strong> There are no right or wrong
                  opinions — write honestly in your own words.
                </li>
              </ul>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3.5 text-xs text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span>
                I understand my responses are anonymous and used only for this
                student human–AI interaction research project.
              </span>
            </label>

            <button
              type="button"
              onClick={handleStartStudy}
              disabled={!consented || !hydrated}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Start Study
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* STAGE 1 & 2: ACTIVE TASK */}
        {(stage === "task1" || stage === "task2") &&
          activePlan &&
          activeTopic && (
            <div className="space-y-4">
              {/* Prompt Banner */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
                    {activePlan.mode === "chat" ? (
                      <>
                        <MessageSquare className="h-3.5 w-3.5" />
                        Task {activeTaskIndex === 0 ? "1" : "2"} of 2 — Normal
                        Chat AI
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Task {activeTaskIndex === 0 ? "1" : "2"} of 2 — MuteMind
                        (Silent AI)
                      </>
                    )}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {activeTopic.label}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-800 sm:text-sm">
                  {activeTopic.prompt}
                </p>
              </section>

              {/* CHAT MODE */}
              {activePlan.mode === "chat" ? (
                <div className="space-y-3">
                  {/* Mobile switcher for Chat vs Final Answer */}
                  <div className="sticky top-[57px] z-10 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-xs backdrop-blur lg:hidden">
                    <button
                      type="button"
                      onClick={() => setMobilePane("primary")}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        mobilePane === "primary"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      1. Chat AI ({chatTurns})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobilePane("secondary")}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        mobilePane === "secondary"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      2. Final Answer ({currentWords}w)
                    </button>
                  </div>

                  <div className="grid gap-5 lg:grid-cols-12">
                    <section
                      className={`space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-6 ${
                        mobilePane === "secondary" ? "hidden lg:block" : "block"
                      }`}
                    >
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          Normal Chat AI (Optional Helper)
                        </h2>
                        <p className="text-xs text-slate-500">
                          Ask the chatbot anything you normally would, then
                          write your final paragraph in the answer box.
                        </p>
                      </div>

                      <div className="max-h-72 min-h-[170px] space-y-2.5 overflow-y-auto rounded-lg bg-slate-50 p-3.5">
                        {chatMessages.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-400">
                            Type a message below to chat with the AI assistant.
                          </p>
                        ) : (
                          chatMessages.map((m, idx) => (
                            <div
                              key={idx}
                              className={`flex ${
                                m.role === "user"
                                  ? "justify-end"
                                  : "justify-start"
                              }`}
                            >
                              <div
                                className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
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
                          <p className="text-xs text-slate-500">
                            Chat AI is typing...
                          </p>
                        )}
                      </div>

                      {chatError && (
                        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          {chatError}
                        </div>
                      )}

                      <form onSubmit={handleSendChat} className="flex gap-2">
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          placeholder="Ask Chat AI for ideas or a paragraph..."
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={chatLoading || !chatInput.trim()}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send
                        </button>
                      </form>

                      <button
                        type="button"
                        onClick={() => setMobilePane("secondary")}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 lg:hidden"
                      >
                        Go to Final Answer →
                      </button>
                    </section>

                    <section
                      className={`space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-6 ${
                        mobilePane === "primary" ? "hidden lg:block" : "block"
                      }`}
                    >
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          Your Final Paragraph
                        </h2>
                        <p className="text-xs text-slate-500">
                          Write 2–4 short sentences (at least {MIN_TASK_WORDS}{" "}
                          words) giving your clear stance, one point from the
                          other side, and where you draw the line.
                        </p>
                      </div>

                      <textarea
                        rows={6}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Write your final answer here... (at least ${MIN_TASK_WORDS} words)`}
                        className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-800">
                            How confident are you in your final answer? (1–5)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {currentWords} / {MIN_TASK_WORDS}+ words written
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setPostConfidence(n)}
                              className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                                postConfidence === n
                                  ? "bg-slate-900 text-white"
                                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleCompleteActiveTask}
                        disabled={!canFinishTask}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {activeTaskIndex === 0
                          ? "Continue to Task 2"
                          : "Continue to Final Check"}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </section>
                  </div>
                </div>
              ) : (
                /* MUTEMIND MODE */
                <div className="space-y-3">
                  {/* Mobile Pane Switcher */}
                  <div className="sticky top-[57px] z-10 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-xs backdrop-blur lg:hidden">
                    <button
                      type="button"
                      onClick={() => setMobilePane("primary")}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        mobilePane === "primary"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      1. Your Draft ({currentWords}w)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobilePane("secondary")}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                        mobilePane === "secondary"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      2. Flags &amp; Help{" "}
                      {hasScanned ? `(${flags.length})` : "(Locked)"}
                    </button>
                  </div>

                  <div className="grid gap-5 lg:grid-cols-12">
                    {/* Writing & Highlighting Column */}
                    <section
                      className={`space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7 ${
                        mobilePane === "secondary" ? "hidden lg:block" : "block"
                      }`}
                    >
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          Step 1: Write Your Own Draft First
                        </h2>
                        <p className="text-xs text-slate-500">
                          MuteMind never writes for you. Write 2–4 short
                          sentences ({MIN_TASK_WORDS}+ words), pick confidence,
                          then click <strong>Check My Thinking</strong>.
                        </p>
                      </div>

                      <textarea
                        rows={5}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Write your own view here... (at least ${MIN_TASK_WORDS} words)`}
                        className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
                      />

                      {/* Pre-Scan Confidence */}
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 ${
                          currentWords >= MIN_TASK_WORDS &&
                          preConfidence === null
                            ? "border-amber-300 bg-amber-50/70"
                            : "border-slate-200 bg-slate-50"
                        }`}
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-800">
                            Confidence BEFORE checking flags (1–5)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            1 = Guessing · 5 = Very sure ({currentWords} /{" "}
                            {MIN_TASK_WORDS}+ words)
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setPreConfidence(n)}
                              className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                                preConfidence === n
                                  ? "bg-slate-900 text-white"
                                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              {n}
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

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={handleScan}
                          disabled={!canScan}
                          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Eye className="h-4 w-4" />
                          {scanning
                            ? "Scanning your draft..."
                            : hasScanned
                              ? "Re-Check My Thinking"
                              : "Step 2: Check My Thinking"}
                        </button>
                        <p className="text-xs text-slate-500">
                          {wordsRemaining > 0
                            ? `Write ${wordsRemaining} more words to unlock scan.`
                            : preConfidence === null
                              ? "Pick your confidence (1–5) above to unlock scan."
                              : !hasScanned
                                ? "Ready! Click Check My Thinking to inspect your draft."
                                : "Review flags, edit if you'd like, then pick final confidence below."}
                        </p>
                      </div>

                      {hasScanned && (
                        <div className="space-y-3 border-t border-slate-200 pt-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Your Draft With Silent Flags
                            </h3>
                            <div className="flex flex-wrap gap-1 text-[10px]">
                              {(Object.keys(FLAG_META) as FlagType[]).map(
                                (ft) => (
                                  <span
                                    key={ft}
                                    className={`rounded border px-1.5 py-0.5 ${FLAG_META[ft].badge}`}
                                  >
                                    {FLAG_META[ft].symbol} {FLAG_META[ft].label}
                                  </span>
                                )
                              )}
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
                                setMobilePane("secondary");
                              }
                            )}
                          </div>

                          {/* Post-Scan Confidence + Continue */}
                          <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-semibold text-slate-900">
                                  Final confidence AFTER reviewing/editing (1–5)
                                </p>
                                <p className="text-[11px] text-slate-600">
                                  Pick your final confidence to continue
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setPostConfidence(n)}
                                    className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                                      postConfidence === n
                                        ? "bg-emerald-700 text-white"
                                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                    }`}
                                  >
                                    {n}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={handleCompleteActiveTask}
                              disabled={!canFinishTask}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {activeTaskIndex === 0
                                ? "Continue to Task 2"
                                : "Continue to Final Check"}
                              <ArrowRight className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Tabbed Quiet Help Ladder Column */}
                    <aside
                      className={`space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-5 ${
                        mobilePane === "primary" ? "hidden lg:block" : "block"
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <h2 className="text-sm font-semibold text-slate-900">
                            Step 3: Quiet Help Ladder
                          </h2>
                          <p className="text-xs text-slate-500">
                            AI can be wrong — Keep or Dismiss any flag freely.
                          </p>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                          {hasScanned ? `Level ${activeRung} of 3` : "Locked"}
                        </span>
                      </div>

                      {/* Mobile Inline Quick-Edit Box (edit while reading flags) */}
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
                                ? "Hide Draft Editor"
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
                                rows={4}
                                value={draft}
                                onChange={(e) => setDraft(e.target.value)}
                                className="w-full rounded-md border border-slate-300 bg-white p-2 text-xs leading-relaxed focus:border-slate-900 focus:outline-none"
                              />
                              <p className="text-[10px] text-slate-500">
                                {currentWords} words · Tap Re-Check or scroll
                                below to finish this task.
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {!hasScanned ? (
                        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                          Write your paragraph and click{" "}
                          <strong>Check My Thinking</strong> to unlock Level 1
                          silent flags, Level 2 thinking clues, and Level 3
                          verified fact cards.
                        </div>
                      ) : (
                        <div className="space-y-3.5">
                          {/* Segmented L1 / L2 / L3 Tabs */}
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
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              <Compass className="h-3.5 w-3.5" />
                              L2 Clues
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectLadderTab(3)}
                              className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 transition ${
                                activeRung === 3
                                  ? "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              L3 Facts
                            </button>
                          </div>

                          {/* Level 1 Flags */}
                          {activeRung === 1 && (
                            <div className="space-y-2">
                              {flags.length === 0 ? (
                                <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                                  No significant gaps detected on this draft.
                                  You can still check Level 2 clues or finish
                                  this task.
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {flags.map((flag) => {
                                    const meta = FLAG_META[flag.type];
                                    const isSelected =
                                      selectedFlagId === flag.id;
                                    return (
                                      <div
                                        key={flag.id}
                                        onClick={() =>
                                          setSelectedFlagId(flag.id)
                                        }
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
                                                updateFlagStatus(
                                                  flag.id,
                                                  "accepted"
                                                );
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
                                              Why dismiss? (optional)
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
                            </div>
                          )}

                          {/* Level 2 Compass */}
                          {activeRung === 2 && (
                            <div className="space-y-2.5">
                              <div className="grid grid-cols-2 gap-2">
                                {COMPASS_ITEMS.map((item) => (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => openCompass(item.key)}
                                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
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
                                    Open Level 3 Fact Card
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Level 3 Fact Card */}
                          {activeRung === 3 && matchedCard && (
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap gap-1">
                                {COMPASS_ITEMS.map((item) => (
                                  <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => {
                                      setActiveCompass(item.key);
                                      setShowL3Card(true);
                                      setL3Opened(true);
                                      setHighestRungUsed(3);
                                    }}
                                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                                      (activeCompass ??
                                        activeTopic.cards[0]?.compass) ===
                                      item.key
                                        ? "bg-slate-900 text-white"
                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                              <div className="rounded-lg border border-slate-200 bg-white p-3">
                                <h4 className="text-xs font-semibold text-slate-900">
                                  {matchedCard.title}
                                </h4>
                                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                                  {matchedCard.snippet}
                                </p>
                                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                                  <span>
                                    {matchedCard.source} ({matchedCard.year})
                                  </span>
                                  <a
                                    href={matchedCard.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-slate-800 underline"
                                  >
                                    Source
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Mobile Ready-to-Continue Card right inside Help Pane */}
                          <div className="space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 lg:hidden">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">
                                Final confidence (1–5)
                              </p>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => setPostConfidence(n)}
                                    className={`h-7 w-7 rounded-full text-xs font-semibold transition ${
                                      postConfidence === n
                                        ? "bg-emerald-700 text-white"
                                        : "border border-slate-300 bg-white text-slate-700"
                                    }`}
                                  >
                                    {n}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleCompleteActiveTask}
                              disabled={!canFinishTask}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                            >
                              {activeTaskIndex === 0
                                ? "Continue to Task 2"
                                : "Continue to Final Check"}
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </aside>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* STAGE 3: UNAIDED TRANSFER + QUICK REFLECTION */}
        {stage === "transfer" && (
          <section className="mx-auto max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-medium text-white">
                <ShieldCheck className="h-3.5 w-3.5" />
                {TRANSFER_QUESTION.title}
              </span>
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                One last short answer — completely on your own
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                {TRANSFER_QUESTION.prompt}
              </p>
            </div>

            <textarea
              rows={5}
              value={transferAnswer}
              onChange={(e) => setTransferAnswer(e.target.value)}
              placeholder={`Write 2–3 short sentences on your own... (at least ${MIN_TRANSFER_WORDS} words)`}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  How confident are you in this unaided answer? (1–5)
                </p>
                <p className="text-[11px] text-slate-500">
                  {transferWords} / {MIN_TRANSFER_WORDS}+ words written
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTransferConfidence(n)}
                    className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                      transferConfidence === n
                        ? "bg-slate-900 text-white"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Comparison Questions */}
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  1. Which tool made you think more for yourself?
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "mutemind", label: "MuteMind" },
                      { key: "chat", label: "Normal Chat AI" },
                      { key: "same", label: "About the same" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPreferredTool(opt.key)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        preferredTool === opt.key
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-800">
                  2. Which tool made the final answer feel more like YOUR own
                  work?
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "mutemind", label: "MuteMind" },
                      { key: "chat", label: "Normal Chat AI" },
                      { key: "same", label: "About the same" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setOwnershipTool(opt.key)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        ownershipTool === opt.key
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  3. One honest sentence about how MuteMind felt (optional):
                </label>
                <input
                  type="text"
                  value={feedbackQuote}
                  onChange={(e) => setFeedbackQuote(e.target.value)}
                  placeholder="e.g., It was annoying at first, then I noticed I actually fixed my own argument..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSubmitStudy}
              disabled={!canSubmitFinal}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {submitting
                ? "Saving anonymous answers..."
                : "Submit Anonymous Study"}
              <CheckCircle2 className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* STAGE 4: COMPLETE */}
        {stage === "done" && finalPayload && (
          <section className="mx-auto max-w-xl space-y-4 rounded-xl border border-slate-200 bg-white p-7 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold text-slate-900">
              Thank You! Study Complete
            </h2>
            <p className="text-sm text-slate-600">
              Your anonymous ID is{" "}
              <strong className="text-slate-900">
                {finalPayload.participantId}
              </strong>{" "}
              (completed in {finalPayload.totalDurationSec}s).
            </p>

            <div
              className={`rounded-lg border px-4 py-3 text-xs font-medium ${
                savedToSheet
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              }`}
            >
              {submitMessage ||
                "Your anonymous answers were saved automatically. You can safely close this tab now!"}
            </div>

            {!savedToSheet && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => postPayloadToSheet(finalPayload)}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {submitting ? "Retrying..." : "Retry Auto-Save"}
                </button>
                <button
                  type="button"
                  onClick={handleCopyBackup}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedBackup ? "Copied JSON" : "Copy Backup"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download JSON
                </button>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleResetNewSession}
                className="text-[11px] font-medium text-slate-400 underline hover:text-slate-600"
              >
                Start a fresh test session on this device
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
