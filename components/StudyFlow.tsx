"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Layers,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { CompassType, FlagType, Level1Flag } from "@/lib/schema";
import { TOPICS, TRANSFER_QUESTION } from "@/lib/topics";

type TrackCode = "A" | "B" | "C" | "D";
type TaskMode = "chat" | "mutemind";
type Stage = "consent" | "task1" | "task2" | "transfer" | "done";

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
  answer: string;
  wordCount: number;
  durationSec: number;
  preConfidence: number | null;
  postConfidence: number;
  // Chat telemetry
  chatTurns: number;
  // MuteMind telemetry
  scanCount: number;
  flagsShown: number;
  flagsKept: number;
  flagsDismissed: number;
  highestRungUsed: 1 | 2 | 3;
  compassClicks: number;
  l3Opened: boolean;
}

interface StudySubmission {
  participantId: string;
  submittedAt: string;
  track: TrackCode;
  orderLabel: string;
  totalDurationSec: number;
  isRushed: boolean;
  task1: TaskResult;
  task2: TaskResult;
  transferAnswer: string;
  transferWordCount: number;
  transferConfidence: number;
  transferDurationSec: number;
  preferredTool: "chat" | "mutemind" | "same";
  feedbackQuote: string;
}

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
        className={`inline rounded px-1 py-0.5 text-left transition ${meta.bg} ${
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
  const [stage, setStage] = useState<Stage>("consent");
  const [consented, setConsented] = useState<boolean>(false);
  const [participantId, setParticipantId] = useState<string>("");
  const [track, setTrack] = useState<TrackCode>("A");

  // Timers (stored in refs to stay pure & silent)
  const studyStartRef = useRef<number>(0);
  const stepStartRef = useRef<number>(0);
  const flagsRef = useRef<HTMLDivElement | null>(null);

  // Completed tasks
  const [task1Result, setTask1Result] = useState<TaskResult | null>(null);
  const [task2Result, setTask2Result] = useState<TaskResult | null>(null);

  // Active task shared state
  const [draft, setDraft] = useState<string>("");
  const [preConfidence, setPreConfidence] = useState<number | null>(null);
  const [postConfidence, setPostConfidence] = useState<number | null>(null);

  // Active MuteMind task state
  const [flags, setFlags] = useState<Level1Flag[]>([]);
  const [selectedFlagId, setSelectedFlagId] = useState<string | null>(null);
  const [scanning, setScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string>("");
  const [scanCount, setScanCount] = useState<number>(0);
  const [highestRungUsed, setHighestRungUsed] = useState<1 | 2 | 3>(1);
  const [activeCompass, setActiveCompass] = useState<CompassType | null>(null);
  const [compassClicks, setCompassClicks] = useState<number>(0);
  const [showL3Card, setShowL3Card] = useState<boolean>(false);

  // Active Chat AI task state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string>("");

  // Transfer + quick feedback state
  const [transferAnswer, setTransferAnswer] = useState<string>("");
  const [transferConfidence, setTransferConfidence] = useState<number | null>(
    null
  );
  const [preferredTool, setPreferredTool] = useState<
    "chat" | "mutemind" | "same" | null
  >(null);
  const [feedbackQuote, setFeedbackQuote] = useState<string>("");

  // Submission state
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [savedToSheet, setSavedToSheet] = useState<boolean>(false);
  const [submission, setSubmission] = useState<StudySubmission | null>(null);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  function resetTaskInputs() {
    setDraft("");
    setPreConfidence(null);
    setPostConfidence(null);
    setFlags([]);
    setSelectedFlagId(null);
    setScanning(false);
    setScanError("");
    setScanCount(0);
    setHighestRungUsed(1);
    setActiveCompass(null);
    setCompassClicks(0);
    setShowL3Card(false);
    setChatMessages([]);
    setChatInput("");
    setChatLoading(false);
    setChatError("");
  }

  function handleStartStudy() {
    if (!consented) return;
    const params = new URLSearchParams(window.location.search);
    const urlTrack = params.get("track")?.toUpperCase();
    const validTracks: TrackCode[] = ["A", "B", "C", "D"];
    const pickedTrack: TrackCode = validTracks.includes(urlTrack as TrackCode)
      ? (urlTrack as TrackCode)
      : validTracks[Math.floor(Math.random() * validTracks.length)];

    const randomCode = Math.floor(1000 + Math.random() * 9000);
    setParticipantId(`MM-${randomCode}`);
    setTrack(pickedTrack);
    resetTaskInputs();

    const now = Date.now();
    studyStartRef.current = now;
    stepStartRef.current = now;
    setStage("task1");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const currentPlan: TaskPlan | null =
    stage === "task1"
      ? TRACKS[track].steps[0]
      : stage === "task2"
        ? TRACKS[track].steps[1]
        : null;

  const currentTopic = currentPlan ? TOPICS[currentPlan.topicIndex] : null;
  const wordCount = countWords(draft);

  async function handleScan() {
    if (!currentTopic || wordCount < 12 || preConfidence === null || scanning) {
      return;
    }
    setScanning(true);
    setScanError("");
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: currentTopic.prompt, draft }),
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
      setScanCount((c) => c + 1);
      setTimeout(() => {
        flagsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    } catch {
      setScanError("Network error while scanning. Please try again.");
    } finally {
      setScanning(false);
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatLoading || !currentTopic) return;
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
        body: JSON.stringify({ topic: currentTopic.prompt, messages: nextMessages }),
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

  function handleNextFromTask() {
    if (!currentPlan || !currentTopic || postConfidence === null) return;
    const now = Date.now();
    const durationSec = Math.max(
      1,
      Math.round((now - stepStartRef.current) / 1000)
    );

    const result: TaskResult = {
      orderIndex: stage === "task1" ? 1 : 2,
      mode: currentPlan.mode,
      topicId: currentTopic.id,
      answer: draft.trim(),
      wordCount,
      durationSec,
      preConfidence: currentPlan.mode === "mutemind" ? preConfidence : null,
      postConfidence,
      chatTurns: chatMessages.filter((m) => m.role === "user").length,
      scanCount,
      flagsShown: flags.length,
      flagsKept: flags.filter((f) => f.status === "accepted").length,
      flagsDismissed: flags.filter((f) => f.status === "dismissed").length,
      highestRungUsed,
      compassClicks,
      l3Opened: showL3Card,
    };

    stepStartRef.current = now;
    resetTaskInputs();

    if (stage === "task1") {
      setTask1Result(result);
      setStage("task2");
    } else {
      setTask2Result(result);
      setStage("transfer");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleFinalSubmit() {
    if (
      !task1Result ||
      !task2Result ||
      countWords(transferAnswer) < 8 ||
      transferConfidence === null ||
      !preferredTool ||
      submitting
    ) {
      return;
    }

    setSubmitting(true);
    const now = Date.now();
    const transferDurationSec = Math.max(
      1,
      Math.round((now - stepStartRef.current) / 1000)
    );
    const totalDurationSec = Math.max(
      1,
      Math.round((now - studyStartRef.current) / 1000)
    );

    const payload: StudySubmission = {
      participantId,
      submittedAt: new Date(now).toISOString(),
      track,
      orderLabel: TRACKS[track].label,
      totalDurationSec,
      isRushed: totalDurationSec < 120,
      task1: task1Result,
      task2: task2Result,
      transferAnswer: transferAnswer.trim(),
      transferWordCount: countWords(transferAnswer),
      transferConfidence,
      transferDurationSec,
      preferredTool,
      feedbackQuote: feedbackQuote.trim(),
    };

    try {
      const res = await fetch("/api/study-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { savedToSheet?: boolean };
      setSavedToSheet(Boolean(data.savedToSheet));
    } catch {
      setSavedToSheet(false);
    } finally {
      setSubmission(payload);
      setSubmitting(false);
      setStage("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleCopySubmission() {
    if (!submission) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(submission, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // ignore
    }
  }

  function handleDownloadJson() {
    if (!submission) return;
    const blob = new Blob([JSON.stringify(submission, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${submission.participantId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const canFinishTask =
    currentPlan?.mode === "mutemind"
      ? wordCount >= 12 && scanCount >= 1 && postConfidence !== null
      : wordCount >= 12 && postConfidence !== null;

  const matchedCard =
    currentTopic && activeCompass
      ? currentTopic.cards.find((c) => c.compass === activeCompass) ?? null
      : null;

  const stepIndex =
    stage === "consent"
      ? 0
      : stage === "task1"
        ? 1
        : stage === "task2"
          ? 2
          : stage === "transfer"
            ? 3
            : 4;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Clean Study Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-900">
                MuteMind Student Study
              </h1>
              <p className="text-[11px] text-slate-500">
                {participantId
                  ? `Anonymous ID: ${participantId}`
                  : "Anonymous · 8–10 minutes"}
              </p>
            </div>
          </div>

          {stepIndex > 0 && stepIndex < 4 && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span>Step {stepIndex} of 3</span>
              <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-slate-900 transition-all"
                  style={{ width: `${(stepIndex / 3) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {/* STAGE 0: CONSENT */}
        {stage === "consent" && (
          <section className="mx-auto max-w-xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-900">
                <ShieldCheck className="h-3.5 w-3.5" />
                Anonymous Student Research Study
              </span>
              <h2 className="mt-3 text-xl font-semibold text-slate-900">
                Compare Two Ways of Thinking With AI
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                You will write short paragraphs on two everyday college topics—one
                using a <strong>Normal Chat AI</strong> and one using{" "}
                <strong>MuteMind</strong> (a silent AI that flags gaps instead of
                writing for you)—followed by one quick 2-minute question with no
                AI.
              </p>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                Before you begin:
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>Takes about 8–10 minutes on a phone or laptop.</li>
                <li>
                  No name, email, or login is collected—you get a random anonymous
                  ID.
                </li>
                <li>
                  There are no right or wrong answers; just write what you truly
                  think.
                </li>
              </ul>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3.5 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={consented}
                onChange={(e) => setConsented(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                I voluntarily agree to participate and allow my anonymous
                responses to be used in the MuteMind student research evaluation.
              </span>
            </label>

            <button
              type="button"
              disabled={!consented}
              onClick={handleStartStudy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Start Study
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* STAGE 1 & 2: GUIDED TASKS (CHAT AI OR MUTEMIND) */}
        {(stage === "task1" || stage === "task2") &&
          currentPlan &&
          currentTopic && (
            <div className="space-y-5">
              {/* Task Banner */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                      currentPlan.mode === "mutemind"
                        ? "bg-slate-900 text-white"
                        : "bg-sky-100 text-sky-900"
                    }`}
                  >
                    {currentPlan.mode === "mutemind" ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Task {stepIndex} of 3 · Tool: MuteMind (Silent AI)
                      </>
                    ) : (
                      <>
                        <MessageSquare className="h-3.5 w-3.5" />
                        Task {stepIndex} of 3 · Tool: Normal Chat AI
                      </>
                    )}
                  </span>
                  <span className="text-xs text-slate-500">
                    {currentTopic.label}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-800">
                  {currentTopic.prompt}
                </p>
              </section>

              {/* TOOL A: NORMAL CHAT AI */}
              {currentPlan.mode === "chat" ? (
                <div className="space-y-5">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="text-sm font-semibold text-slate-900">
                      1. Optional: Ask Normal Chat AI for Help
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Use this chatbot however you normally would (ask for ideas,
                      arguments, or edits), then write your final paragraph below.
                    </p>

                    <div className="my-3 max-h-64 space-y-2.5 overflow-y-auto rounded-lg bg-slate-50 p-3.5">
                      {chatMessages.length === 0 ? (
                        <p className="text-center text-xs text-slate-400">
                          Type a message below to chat with the AI assistant.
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
                              className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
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
                        placeholder="Ask the chatbot anything about this topic..."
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

                  <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        2. Your Final Paragraph
                      </h2>
                      <p className="text-xs text-slate-500">
                        Write your final answer (at least 12 words) and rate how
                        confident you feel in it.
                      </p>
                    </div>

                    <textarea
                      rows={5}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write or paste your final paragraph here..."
                      className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          How confident are you in your final answer? (1–5)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {wordCount} words written{" "}
                          {wordCount < 12 ? "(need 12+)" : "— ready"}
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
                                ? "bg-slate-900 text-white"
                                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!canFinishTask}
                      onClick={handleNextFromTask}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Continue to Next Step
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </section>
                </div>
              ) : (
                /* TOOL B: MUTEMIND SILENT WORKSPACE */
                <div className="space-y-5">
                  <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        1. Write Your Own Draft First (No Chat AI)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Write 3–5 sentences in your own words, rate your initial
                        confidence, then click{" "}
                        <strong>Check My Thinking</strong> to see silent flags.
                      </p>
                    </div>

                    <textarea
                      rows={5}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write your own short paragraph here (at least 12 words)..."
                      className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">
                          Confidence BEFORE checking flags (1 = Guessing, 5 = Very
                          Sure)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {wordCount} words written{" "}
                          {wordCount < 12 ? "(need 12+)" : "— ready"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setPreConfidence(num)}
                            className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                              preConfidence === num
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

                    <button
                      type="button"
                      disabled={
                        wordCount < 12 || preConfidence === null || scanning
                      }
                      onClick={handleScan}
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Eye className="h-4 w-4" />
                      {scanning
                        ? "Scanning your draft..."
                        : scanCount > 0
                          ? "Re-Check My Thinking"
                          : "Check My Thinking (Unlock Flags)"}
                    </button>
                  </section>

                  {scanCount > 0 && (
                    <section
                      ref={flagsRef}
                      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          2. Review Silent Flags &amp; Optional Clues
                        </h2>
                        <p className="text-xs text-slate-500">
                          Keep or Dismiss each flag, explore Level 2/3 if you want
                          help, and edit your draft above if you want to improve
                          it.
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
                        {renderHighlightedDraft(
                          draft,
                          flags,
                          selectedFlagId,
                          (id) => setSelectedFlagId(id)
                        )}
                      </div>

                      <div className="space-y-2">
                        {flags.map((flag) => {
                          const meta = FLAG_META[flag.type];
                          return (
                            <div
                              key={flag.id}
                              onClick={() => setSelectedFlagId(flag.id)}
                              className={`cursor-pointer rounded-lg border p-3 transition ${
                                flag.status === "dismissed"
                                  ? "border-slate-200 bg-slate-50 opacity-55"
                                  : meta.border
                              }`}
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
                                      setFlags((prev) =>
                                        prev.map((f) =>
                                          f.id === flag.id
                                            ? { ...f, status: "accepted" }
                                            : f
                                        )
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
                                      setFlags((prev) =>
                                        prev.map((f) =>
                                          f.id === flag.id
                                            ? { ...f, status: "dismissed" }
                                            : f
                                        )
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
                              <p className="mt-1.5 text-xs italic text-slate-600">
                                &ldquo;{flag.quote}&rdquo;
                              </p>
                              <p className="mt-1 text-xs font-medium text-slate-900">
                                {flag.note}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {/* Level 2 + Level 3 */}
                      <div className="space-y-2 border-t border-slate-200 pt-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Compass className="h-3.5 w-3.5" />
                          Optional Level 2 Clues (If Stuck)
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          {COMPASS_ITEMS.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                setActiveCompass(item.key);
                                setShowL3Card(false);
                                setCompassClicks((c) => c + 1);
                                setHighestRungUsed((prev) =>
                                  prev < 2 ? 2 : prev
                                );
                              }}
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
                            {!showL3Card && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowL3Card(true);
                                  setHighestRungUsed(3);
                                }}
                                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <BookOpen className="h-3 w-3" />
                                Open Level 3 Verified Fact Card
                              </button>
                            )}
                          </div>
                        )}

                        {showL3Card && matchedCard && (
                          <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-xs font-semibold text-slate-900">
                                {matchedCard.title}
                              </h4>
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                                Verified
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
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
                        )}
                      </div>

                      {/* Post-Revision Confidence + Continue */}
                      <div className="space-y-3 border-t border-slate-200 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-800">
                              Final confidence in your answer now (1–5)
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Pick 1–5 after reviewing or editing your paragraph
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
                                    ? "bg-slate-900 text-white"
                                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                {num}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!canFinishTask}
                          onClick={handleNextFromTask}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Continue to Next Step
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

        {/* STAGE 3: NO-AI TRANSFER QUESTION + 2 QUICK FEEDBACK ITEMS */}
        {stage === "transfer" && (
          <section className="mx-auto max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                Step 3 of 3 · No AI Help
              </span>
              <h2 className="mt-2.5 text-lg font-semibold text-slate-900">
                {TRANSFER_QUESTION.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {TRANSFER_QUESTION.prompt}
              </p>
            </div>

            <textarea
              rows={4}
              value={transferAnswer}
              onChange={(e) => setTransferAnswer(e.target.value)}
              placeholder="Write 2–4 sentences completely on your own (no AI)..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-slate-900 focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Confidence in this unaided answer (1–5)
                </p>
                <p className="text-[11px] text-slate-500">
                  {countWords(transferAnswer)} words written (need 8+)
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setTransferConfidence(num)}
                    className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                      transferConfidence === num
                        ? "bg-slate-900 text-white"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <p className="text-xs font-semibold text-slate-800">
                Quick question 1: Which tool made you think more for yourself?
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "mutemind" as const, label: "MuteMind" },
                  { id: "chat" as const, label: "Normal Chat AI" },
                  { id: "same" as const, label: "About the same" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreferredTool(opt.id)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      preferredTool === opt.id
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-800">
                  Quick question 2 (optional): In 1 line, what felt helpful or
                  annoying about MuteMind?
                </label>
                <input
                  type="text"
                  value={feedbackQuote}
                  onChange={(e) => setFeedbackQuote(e.target.value)}
                  placeholder="e.g., Flags made me rethink my claim, or I wished..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={
                countWords(transferAnswer) < 8 ||
                transferConfidence === null ||
                !preferredTool ||
                submitting
              }
              onClick={handleFinalSubmit}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {submitting ? "Submitting..." : "Submit Anonymous Study"}
              <CheckCircle2 className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* STAGE 4: DONE */}
        {stage === "done" && submission && (
          <section className="mx-auto max-w-xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Thank You! Study Complete
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Your anonymous ID is{" "}
                <strong className="text-slate-900">
                  {submission.participantId}
                </strong>{" "}
                (completed in {submission.totalDurationSec}s).
              </p>
            </div>

            {savedToSheet ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                Your anonymous answers were saved automatically. You can safely
                close this tab now!
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-left">
                <p className="text-xs font-semibold text-amber-950">
                  Pilot Mode Backup (Sheet not linked yet):
                </p>
                <p className="text-xs text-amber-900">
                  Please click <strong>Copy Result</strong> below and paste it to
                  the researcher on WhatsApp, or download the JSON file.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopySubmission}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedJson ? "Copied!" : "Copy Result"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download JSON
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
