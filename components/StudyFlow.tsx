"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Download,
  Layers,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import { TOPICS, TRANSFER_QUESTION } from "@/lib/topics";
import { cleanUserDraft, detectChatAiPaste, detectDraftLeak, detectPromptLeakOnly, hasMeaningfulEdit } from "@/lib/draftClean";
import MuteMindWorkspace, { MuteMindSnapshot } from "./MuteMindWorkspace";
import ThinkingTraceCard from "./ThinkingTraceCard";

type TrackCode = "A" | "B" | "C" | "D";
type ToolMode = "chat" | "mutemind";
type StudyStage = "welcome" | "task1" | "task2" | "transfer" | "done";

interface TrackConfig {
  code: TrackCode;
  orderLabel: string;
  task1Mode: ToolMode;
  task1TopicId: string;
  task2Mode: ToolMode;
  task2TopicId: string;
}

const TRACKS: Record<TrackCode, TrackConfig> = {
  A: {
    code: "A",
    orderLabel: "Chat(D1) -> MuteMind(D2)",
    task1Mode: "chat",
    task1TopicId: "attendance",
    task2Mode: "mutemind",
    task2TopicId: "ai_projects",
  },
  B: {
    code: "B",
    orderLabel: "Chat(D2) -> MuteMind(D1)",
    task1Mode: "chat",
    task1TopicId: "ai_projects",
    task2Mode: "mutemind",
    task2TopicId: "attendance",
  },
  C: {
    code: "C",
    orderLabel: "MuteMind(D1) -> Chat(D2)",
    task1Mode: "mutemind",
    task1TopicId: "attendance",
    task2Mode: "chat",
    task2TopicId: "ai_projects",
  },
  D: {
    code: "D",
    orderLabel: "MuteMind(D2) -> Chat(D1)",
    task1Mode: "mutemind",
    task1TopicId: "ai_projects",
    task2Mode: "chat",
    task2TopicId: "attendance",
  },
};

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

interface Ratings {
  confBefore: number | null;
  confAfter: number | null;
  autonomy: number | null;
  effort: number | null;
}

const EMPTY_RATINGS: Ratings = {
  confBefore: null,
  confAfter: null,
  autonomy: null,
  effort: null,
};

const EMPTY_MM_SNAP: MuteMindSnapshot = {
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

const STORAGE_KEY = "mutemind_study_v2_state";

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function generateParticipantId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `MM-${num}`;
}

function pickRandomTrack(): TrackCode {
  const keys: TrackCode[] = ["A", "B", "C", "D"];
  return keys[Math.floor(Math.random() * keys.length)];
}

function RatingRow({
  label,
  lowText,
  highText,
  value,
  onChange,
}: {
  label: string;
  lowText: string;
  highText: string;
  value: number | null;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-semibold text-slate-800">{label}</span>
        <span className="text-[11px] text-slate-500">
          1 = {lowText} · 5 = {highText}
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            className={`rounded-xl py-2 text-xs font-bold transition ${
              value === n
                ? "bg-slate-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function StudyFlow() {
  const [hydrated, setHydrated] = useState(false);
  const [participantId, setParticipantId] = useState("MM-0000");
  const [trackCode, setTrackCode] = useState<TrackCode>("A");
  const [stage, setStage] = useState<StudyStage>("welcome");

  const [startedAt, setStartedAt] = useState<number>(0);
  const stageStartRef = useRef<number>(0);

  // Chat task state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatFirstDraft, setChatFirstDraft] = useState("");
  const [chatFinalDraft, setChatFinalDraft] = useState("");
  const [chatSec, setChatSec] = useState(0);
  const [chatRatings, setChatRatings] = useState<Ratings>(EMPTY_RATINGS);
  const [chatModels, setChatModels] = useState<string[]>([]);

  // MuteMind task state
  const [mmSnap, setMmSnap] = useState<MuteMindSnapshot>(EMPTY_MM_SNAP);
  const [mmSec, setMmSec] = useState(0);
  const [mmRatings, setMmRatings] = useState<Ratings>(EMPTY_RATINGS);

  // Transfer + exit state
  const [transferAnswer, setTransferAnswer] = useState("");
  const [transferConf, setTransferConf] = useState<number | null>(null);
  const [preferredTool, setPreferredTool] = useState<string>("");
  const [ownershipTool, setOwnershipTool] = useState<string>("");
  const [feedbackQuote, setFeedbackQuote] = useState("");

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedToSheet, setSavedToSheet] = useState<boolean | null>(null);
  const [finalDurationSec, setFinalDurationSec] = useState(0);
  const [lastPayload, setLastPayload] = useState<Record<string, unknown> | null>(
    null
  );

  // Hydrate or create fresh v2 session
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.participantId && saved.trackCode) {
          setParticipantId(saved.participantId);
          setTrackCode(saved.trackCode);
          setStage(saved.stage || "welcome");
          setStartedAt(saved.startedAt || Date.now());
          setChatMessages(saved.chatMessages || []);
          setChatFirstDraft(saved.chatFirstDraft || "");
          setChatFinalDraft(saved.chatFinalDraft || "");
          setChatSec(saved.chatSec || 0);
          setChatRatings(saved.chatRatings || EMPTY_RATINGS);
          setChatModels(saved.chatModels || []);
          setMmSnap(saved.mmSnap || EMPTY_MM_SNAP);
          setMmSec(saved.mmSec || 0);
          setMmRatings(saved.mmRatings || EMPTY_RATINGS);
          setTransferAnswer(saved.transferAnswer || "");
          setTransferConf(saved.transferConf ?? null);
          setPreferredTool(saved.preferredTool || "");
          setOwnershipTool(saved.ownershipTool || "");
          setFeedbackQuote(saved.feedbackQuote || "");
          setSavedToSheet(saved.savedToSheet ?? null);
          setFinalDurationSec(saved.finalDurationSec || 0);
          setLastPayload(saved.lastPayload || null);
          stageStartRef.current = Date.now();
          setHydrated(true);
          return;
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }

    setParticipantId(generateParticipantId());
    setTrackCode(pickRandomTrack());
    const now = Date.now();
    setStartedAt(now);
    stageStartRef.current = now;
    setHydrated(true);
  }, []);

  // Persist progress so mobile browser reloads don't lose work
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          participantId,
          trackCode,
          stage,
          startedAt,
          chatMessages,
          chatFirstDraft,
          chatFinalDraft,
          chatSec,
          chatRatings,
          chatModels,
          mmSnap,
          mmSec,
          mmRatings,
          transferAnswer,
          transferConf,
          preferredTool,
          ownershipTool,
          feedbackQuote,
          savedToSheet,
          finalDurationSec,
          lastPayload,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    participantId,
    trackCode,
    stage,
    startedAt,
    chatMessages,
    chatFirstDraft,
    chatFinalDraft,
    chatSec,
    chatRatings,
    chatModels,
    mmSnap,
    mmSec,
    mmRatings,
    transferAnswer,
    transferConf,
    preferredTool,
    ownershipTool,
    feedbackQuote,
    savedToSheet,
    finalDurationSec,
    lastPayload,
  ]);

  const track = TRACKS[trackCode];
  const chatTopicId =
    track.task1Mode === "chat" ? track.task1TopicId : track.task2TopicId;
  const mmTopicId =
    track.task1Mode === "mutemind" ? track.task1TopicId : track.task2TopicId;

  const chatTopic = TOPICS.find((t) => t.id === chatTopicId) ?? TOPICS[0];
  const mmTopic = TOPICS.find((t) => t.id === mmTopicId) ?? TOPICS[1];

  const activeTaskMode: ToolMode | null =
    stage === "task1"
      ? track.task1Mode
      : stage === "task2"
      ? track.task2Mode
      : null;

  // Fade L3 Study Peek once the participant has already peeked and triggers a re-check
  const mmFadeL3 = mmSnap.scans >= 2 && mmSnap.l3Opened;

  function startFreshSession() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(`mm_ws_${participantId}_${mmTopic.id}`);
    const now = Date.now();
    setParticipantId(generateParticipantId());
    setTrackCode(pickRandomTrack());
    setStage("welcome");
    setStartedAt(now);
    stageStartRef.current = now;
    setChatMessages([]);
    setChatInput("");
    setChatError(null);
    setChatFirstDraft("");
    setChatFinalDraft("");
    setChatSec(0);
    setChatRatings(EMPTY_RATINGS);
    setChatModels([]);
    setMmSnap(EMPTY_MM_SNAP);
    setMmSec(0);
    setMmRatings(EMPTY_RATINGS);
    setTransferAnswer("");
    setTransferConf(null);
    setPreferredTool("");
    setOwnershipTool("");
    setFeedbackQuote("");
    setSubmitError(null);
    setSavedToSheet(null);
    setFinalDurationSec(0);
    setLastPayload(null);
  }

  function handleStartStudy() {
    const now = Date.now();
    setStartedAt(now);
    stageStartRef.current = now;
    setStage("task1");
    window.scrollTo({ top: 0, behavior: "smooth" });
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
          topic: chatTopic.prompt,
          messages: nextMessages,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || "Chat AI is busy — please try again.");
        return;
      }
      setChatMessages([
        ...nextMessages,
        { role: "assistant", content: data.reply || "" },
      ]);
      if (data.modelUsed) {
        setChatModels((prev) =>
          prev.includes(data.modelUsed) ? prev : [...prev, data.modelUsed]
        );
      }
    } catch {
      setChatError("Network error reaching Chat AI. Try again.");
    } finally {
      setChatLoading(false);
    }
  }

  function handleChatDraftChange(val: string) {
    setChatFinalDraft(val);
  }

  const assistantReplies = chatMessages
    .filter((m) => m.role === "assistant")
    .map((m) => m.content);

  const chatCleanFinal = cleanUserDraft(chatFinalDraft, chatTopic.prompt);
  const mmCleanFirst = cleanUserDraft(
    mmSnap.firstDraft || mmSnap.finalDraft,
    mmTopic.prompt
  );
  const mmCleanFinal = cleanUserDraft(mmSnap.finalDraft, mmTopic.prompt);
  const transferClean = cleanUserDraft(transferAnswer, TRANSFER_QUESTION.prompt);

  function handleChatDraftBlur() {
    const leak = detectPromptLeakOnly(chatFinalDraft, chatTopic.prompt);
    if (!chatFirstDraft && countWords(chatCleanFinal) >= 15 && !leak) {
      setChatFirstDraft(chatCleanFinal);
    }
  }

  const chatTurns = chatMessages.filter((m) => m.role === "user").length;
  const chatWords = countWords(chatCleanFinal);
  const mmWords = countWords(mmCleanFinal);
  const transferWords = countWords(transferClean);

  const chatAiPasted =
    countWords(chatFinalDraft) >= 8
      ? detectChatAiPaste(chatFinalDraft, assistantReplies)
      : false;
  const chatLeak =
    countWords(chatFinalDraft) >= 8
      ? detectPromptLeakOnly(chatFinalDraft, chatTopic.prompt)
      : null;
  const mmLeak =
    countWords(mmSnap.finalDraft) >= 8
      ? detectDraftLeak(mmSnap.finalDraft, mmTopic.prompt)
      : null;
  const transferLeak =
    countWords(transferAnswer) >= 8
      ? detectDraftLeak(transferAnswer, TRANSFER_QUESTION.prompt)
      : null;

  const chatMissing: string[] = [];
  if (!chatRatings.confBefore) chatMissing.push("pre-confidence");
  if (chatTurns < 1) chatMissing.push("at least 1 message to Chat AI");
  if (chatWords < 15) chatMissing.push("3–5 sentence answer (15+ words)");
  if (chatLeak) chatMissing.push("your answer (remove pasted dilemma prompt)");
  if (!chatRatings.confAfter || !chatRatings.autonomy || !chatRatings.effort) {
    chatMissing.push("all 3 quick ratings below");
  }
  const canContinueChat = chatMissing.length === 0;

  const mmMissing: string[] = [];
  if (!mmRatings.confBefore) mmMissing.push("pre-confidence");
  if (mmSnap.scans < 1) mmMissing.push("click Check My Draft");
  if (mmWords < 15) mmMissing.push("3–5 sentence draft (15+ words)");
  if (mmLeak) mmMissing.push("your own wording (remove pasted prompt/AI text)");
  if (!mmRatings.confAfter || !mmRatings.autonomy || !mmRatings.effort) {
    mmMissing.push("all 3 quick ratings below");
  }
  const canContinueMm = mmMissing.length === 0;

  const transferMissing: string[] = [];
  if (transferWords < 10) transferMissing.push("a 2–4 sentence answer (10+ words)");
  if (transferLeak) transferMissing.push("your own wording (remove pasted prompt/AI text)");
  if (!transferConf) transferMissing.push("confidence rating");
  if (!preferredTool) transferMissing.push("which AI helped you think better");
  if (!ownershipTool) transferMissing.push("which answer felt more yours");
  const canSubmit = transferMissing.length === 0;

  function handleCompleteActiveTask() {
    const elapsed = Math.max(
      1,
      Math.round((Date.now() - stageStartRef.current) / 1000)
    );
    if (activeTaskMode === "chat") {
      setChatSec(elapsed);
      if (!chatFirstDraft) setChatFirstDraft(chatCleanFinal);
    } else if (activeTaskMode === "mutemind") {
      setMmSec(elapsed);
    }

    stageStartRef.current = Date.now();
    setStage(stage === "task1" ? "task2" : "transfer");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmitStudy() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const now = Date.now();
    const transferSec = Math.max(
      1,
      Math.round((now - stageStartRef.current) / 1000)
    );
    const totalSec = Math.max(1, Math.round((now - startedAt) / 1000));
    const effectiveChatFirst = cleanUserDraft(
      chatFirstDraft || chatCleanFinal,
      chatTopic.prompt
    );
    const chatRevised = hasMeaningfulEdit(effectiveChatFirst, chatCleanFinal);
    const mmRealRevision = hasMeaningfulEdit(mmCleanFirst, mmCleanFinal);

    const hasSubstantiveDisagree =
      mmSnap.marksDisagreed >= 1 &&
      mmSnap.disagreeReasons.some(
        (r) => r.replace(/^\[[^\]]+\]\s*/, "").trim().length >= 10
      );
    const hasRealMmEffort =
      mmRealRevision ||
      (mmSnap.marksFixed >= 1 && mmSnap.revised) ||
      hasSubstantiveDisagree ||
      (mmSnap.marksTotal === 0 && mmWords >= 35);

    const isValid =
      totalSec >= 180 &&
      chatSec >= 30 &&
      mmSec >= 30 &&
      chatWords >= 20 &&
      mmWords >= 20 &&
      transferWords >= 12 &&
      chatTurns >= 1 &&
      mmSnap.scans >= 1 &&
      hasRealMmEffort &&
      !chatLeak &&
      !mmLeak &&
      !transferLeak;

    const allModels = Array.from(
      new Set([...chatModels, ...mmSnap.modelsUsed])
    ).join(", ");

    const payload: Record<string, unknown> = {
      participant_id: participantId,
      submitted_at: new Date().toISOString(),
      track: track.code,
      order_label: track.orderLabel,
      total_sec: totalSec,
      valid_attempt: isValid ? "YES" : "NO",

      chat_dilemma: chatTopic.id,
      chat_first_draft: effectiveChatFirst,
      chat_final_draft: chatCleanFinal,
      chat_words: chatWords,
      chat_revised: chatRevised ? "YES" : "NO",
      chat_ai_pasted: chatAiPasted ? "YES" : "NO",
      chat_turns: chatTurns,
      chat_sec: chatSec,
      chat_conf_before: chatRatings.confBefore,
      chat_conf_after: chatRatings.confAfter,
      chat_autonomy: chatRatings.autonomy,
      chat_effort: chatRatings.effort,

      mm_dilemma: mmTopic.id,
      mm_first_draft: mmCleanFirst,
      mm_final_draft: mmCleanFinal,
      mm_words: mmWords,
      mm_revised: mmRealRevision ? "YES" : "NO",
      mm_scans: mmSnap.scans,
      mm_sec: mmSec,
      mm_marks_total: mmSnap.marksTotal,
      mm_marks_fixed: mmSnap.marksFixed,
      mm_marks_disagreed: mmSnap.marksDisagreed,
      mm_marks_open: mmSnap.marksOpen,
      mm_flag_actions: mmSnap.flagActions,
      mm_disagree_reasons: mmSnap.disagreeReasonsText,
      mm_help_level: mmSnap.helpLevel,
      mm_l3_faded: mmFadeL3 ? "YES" : "NO",
      mm_conf_before: mmRatings.confBefore,
      mm_conf_after: mmRatings.confAfter,
      mm_autonomy: mmRatings.autonomy,
      mm_effort: mmRatings.effort,

      transfer_answer: transferClean,
      transfer_words: transferWords,
      transfer_sec: transferSec,
      transfer_conf: transferConf,
      preferred_tool: preferredTool,
      ownership_tool: ownershipTool,
      feedback_quote: feedbackQuote.trim(),
      models_used: allModels,
    };

    setFinalDurationSec(totalSec);
    setLastPayload(payload);

    try {
      const res = await fetch("/api/study-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setSavedToSheet(Boolean(res.ok && data.savedToSheet));
    } catch {
      setSavedToSheet(false);
    } finally {
      setSubmitting(false);
      setStage("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleDownloadCsv() {
    if (!lastPayload) return;
    const keys = Object.keys(lastPayload);
    const esc = (v: unknown) =>
      `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = `${keys.join(",")}\n${keys.map((k) => esc(lastPayload[k])).join(",")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${participantId}_mutemind_study.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading study...
      </div>
    );
  }

  const stepNumber =
    stage === "task1" ? 1 : stage === "task2" ? 2 : stage === "transfer" ? 3 : 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Compact Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-slate-900">
                MuteMind Student Study
              </p>
              <p className="text-[11px] text-slate-500">ID: {participantId}</p>
            </div>
          </div>

          {stepNumber > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">
                Step {stepNumber} of 3
              </span>
              <div className="flex gap-1">
                {[1, 2, 3].map((s) => (
                  <span
                    key={s}
                    className={`h-2 w-6 rounded-full ${
                      s <= stepNumber ? "bg-slate-900" : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
        {/* WELCOME SCREEN */}
        {stage === "welcome" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              <Sparkles className="h-3.5 w-3.5" />
              Student Research Study
            </p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              Does AI make you think better, or just think less?
            </h1>
            <p className="mt-2 text-sm font-medium text-slate-700">
              Anonymous, no login, ~8–10 mins, nothing graded.
            </p>

            <div className="mt-5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                  1
                </span>
                <span>
                  Try <strong>Tool A</strong> on one short college dilemma (3–5
                  sentences).
                </span>
              </p>
              <p className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                  2
                </span>
                <span>
                  Try <strong>Tool B</strong> on a second short dilemma (3–5
                  sentences).
                </span>
              </p>
              <p className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                  3
                </span>
                <span>
                  Answer one quick solo question (no AI) and see your Thinking
                  Trace.
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={handleStartStudy}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Start Step 1 of 3
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* TASK 1 OR TASK 2 — STANDARD CHAT AI */}
        {(stage === "task1" || stage === "task2") &&
          activeTaskMode === "chat" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    <Bot className="h-3.5 w-3.5" />
                    Step {stepNumber} of 3 · Standard Chat AI
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {chatTopic.label}
                  </span>
                </div>
                <p className="mt-3 select-none text-sm leading-relaxed text-slate-800">
                  {chatTopic.prompt}
                </p>

                <div className="mt-4 border-t border-slate-100 pt-4">
                  <RatingRow
                    label="Before starting, how confident are you in your view?"
                    lowText="Not sure"
                    highText="Very confident"
                    value={chatRatings.confBefore}
                    onChange={(n) =>
                      setChatRatings((prev) => ({ ...prev, confBefore: n }))
                    }
                  />
                </div>
              </div>

              {/* Chat Box */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Ask Standard Chat AI (send at least 1 message)
                </p>

                <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3">
                  {chatMessages.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Ask the AI anything about this dilemma — pros, cons, or
                      help framing your view.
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
                    placeholder="Ask the AI about this dilemma..."
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45"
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
              </div>

              {/* Final Answer Box */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Your Final Answer (3–5 short sentences)
                  </label>
                  <span
                    className={`text-xs font-medium ${
                      chatWords >= 15 ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {chatWords} words
                  </span>
                </div>
                <textarea
                  value={chatFinalDraft}
                  onChange={(e) => handleChatDraftChange(e.target.value)}
                  onBlur={handleChatDraftBlur}
                  rows={4}
                  placeholder="Write your final 3–5 sentence answer here..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
                {chatLeak && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    {chatLeak}
                  </p>
                )}
              </div>

              {/* Symmetric Post-Task Checks */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  3 Quick Checks
                </p>
                <RatingRow
                  label="Confidence in your final answer now?"
                  lowText="Not sure"
                  highText="Very confident"
                  value={chatRatings.confAfter}
                  onChange={(n) =>
                    setChatRatings((prev) => ({ ...prev, confAfter: n }))
                  }
                />
                <RatingRow
                  label="How much did this answer feel like your own thinking?"
                  lowText="Mostly AI"
                  highText="100% mine"
                  value={chatRatings.autonomy}
                  onChange={(n) =>
                    setChatRatings((prev) => ({ ...prev, autonomy: n }))
                  }
                />
                <RatingRow
                  label="How hard did your brain have to work?"
                  lowText="Effortless"
                  highText="Very hard"
                  value={chatRatings.effort}
                  onChange={(n) =>
                    setChatRatings((prev) => ({ ...prev, effort: n }))
                  }
                />

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleCompleteActiveTask}
                    disabled={!canContinueChat}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Continue to Step {stepNumber + 1} of 3
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  {!canContinueChat && (
                    <p className="mt-2 text-center text-xs text-slate-500">
                      To continue, add: {chatMissing.join(", ")}.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* TASK 1 OR TASK 2 — MUTEMIND */}
        {(stage === "task1" || stage === "task2") &&
          activeTaskMode === "mutemind" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                    <Sparkles className="h-3.5 w-3.5" />
                    Step {stepNumber} of 3 · MuteMind (Marks Only)
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {mmTopic.label}
                  </span>
                </div>
                <p className="mt-3 select-none text-sm leading-relaxed text-slate-800">
                  {mmTopic.prompt}
                </p>

                <div className="mt-4 border-t border-slate-100 pt-4">
                  <RatingRow
                    label="Before starting, how confident are you in your view?"
                    lowText="Not sure"
                    highText="Very confident"
                    value={mmRatings.confBefore}
                    onChange={(n) =>
                      setMmRatings((prev) => ({ ...prev, confBefore: n }))
                    }
                  />
                </div>
              </div>

              <MuteMindWorkspace
                key={`${participantId}_${mmTopic.id}`}
                topic={mmTopic}
                fadeL3={mmFadeL3}
                storageKey={`mm_ws_${participantId}_${mmTopic.id}`}
                onSnapshotChange={setMmSnap}
              />

              {/* Symmetric Post-Task Checks */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  3 Quick Checks
                </p>
                <RatingRow
                  label="Confidence in your final answer now?"
                  lowText="Not sure"
                  highText="Very confident"
                  value={mmRatings.confAfter}
                  onChange={(n) =>
                    setMmRatings((prev) => ({ ...prev, confAfter: n }))
                  }
                />
                <RatingRow
                  label="How much did this answer feel like your own thinking?"
                  lowText="Mostly AI"
                  highText="100% mine"
                  value={mmRatings.autonomy}
                  onChange={(n) =>
                    setMmRatings((prev) => ({ ...prev, autonomy: n }))
                  }
                />
                <RatingRow
                  label="How hard did your brain have to work?"
                  lowText="Effortless"
                  highText="Very hard"
                  value={mmRatings.effort}
                  onChange={(n) =>
                    setMmRatings((prev) => ({ ...prev, effort: n }))
                  }
                />

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleCompleteActiveTask}
                    disabled={!canContinueMm}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Continue to Step {stepNumber + 1} of 3
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  {!canContinueMm && (
                    <p className="mt-2 text-center text-xs text-slate-500">
                      To continue, add: {mmMissing.join(", ")}.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* STEP 3: QUICK SOLO CHECK + EXIT */}
        {stage === "transfer" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                Step 3 of 3 · {TRANSFER_QUESTION.title}
              </span>
              <p className="mt-3 text-sm leading-relaxed text-slate-800">
                {TRANSFER_QUESTION.prompt}
              </p>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Your Solo Answer (2–4 sentences)
                  </label>
                  <span
                    className={`text-xs font-medium ${
                      transferWords >= 10
                        ? "text-emerald-700"
                        : "text-slate-400"
                    }`}
                  >
                    {transferWords} words
                  </span>
                </div>
                <textarea
                  value={transferAnswer}
                  onChange={(e) => setTransferAnswer(e.target.value)}
                  rows={4}
                  placeholder="Write 2–4 sentences taking a clear side and naming one risk..."
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-sm leading-relaxed text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
                {transferLeak && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    {transferLeak}
                  </p>
                )}
              </div>

              <div className="mt-4">
                <RatingRow
                  label="How confident are you in this solo answer?"
                  lowText="Not sure"
                  highText="Very confident"
                  value={transferConf}
                  onChange={setTransferConf}
                />
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Final Comparison (30 seconds)
              </p>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-800">
                  1. Which tool helped you think better?
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "mutemind", label: "MuteMind (Marks)" },
                    { id: "chat", label: "Standard Chat AI" },
                    { id: "same", label: "About the same" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreferredTool(opt.id)}
                      className={`rounded-xl px-2 py-2.5 text-xs font-semibold transition ${
                        preferredTool === opt.id
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-800">
                  2. Which final answer felt more genuinely yours?
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "mutemind", label: "MuteMind (Marks)" },
                    { id: "chat", label: "Standard Chat AI" },
                    { id: "same", label: "About the same" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOwnershipTool(opt.id)}
                      className={`rounded-xl px-2 py-2.5 text-xs font-semibold transition ${
                        ownershipTool === opt.id
                          ? "bg-slate-900 text-white"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-800">
                  3. One honest sentence about the experience (optional):
                </label>
                <input
                  type="text"
                  value={feedbackQuote}
                  onChange={(e) => setFeedbackQuote(e.target.value)}
                  placeholder="What felt helpful, weird, or annoying?"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
              </div>

              {submitError && (
                <p className="text-xs font-medium text-red-600">{submitError}</p>
              )}

              <button
                type="button"
                onClick={handleSubmitStudy}
                disabled={!canSubmit || submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving your study...
                  </>
                ) : (
                  <>
                    Submit & View My Thinking Trace
                    <CheckCircle2 className="h-4 w-4" />
                  </>
                )}
              </button>

              {!canSubmit && (
                <p className="text-center text-xs text-slate-500">
                  To submit, add: {transferMissing.join(", ")}.
                </p>
              )}
            </div>
          </div>
        )}

        {/* DONE SCREEN + SCREEN 3 THINKING TRACE */}
        {stage === "done" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-xl font-bold text-slate-900">
                Thank You! Study Complete
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Anonymous ID: <strong>{participantId}</strong> (completed in{" "}
                {finalDurationSec}s)
              </p>

              {savedToSheet ? (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                  Your anonymous answers were saved automatically. You can
                  safely close this tab!
                </div>
              ) : (
                <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                  <p>
                    Auto-save hit a brief snag. Please click below to download
                    your CSV backup:
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CSV Backup
                  </button>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 underline hover:text-slate-900"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export row as CSV
                </button>
                <button
                  type="button"
                  onClick={startFreshSession}
                  className="font-semibold text-slate-500 underline hover:text-slate-900"
                >
                  Start a fresh test session on this device
                </button>
              </div>
            </div>

            {/* Screen 3: Participant's Own Thinking Trace */}
            <ThinkingTraceCard
              dilemmaLabel={mmTopic.label}
              firstDraft={mmCleanFirst}
              finalDraft={mmCleanFinal}
              marksFixed={mmSnap.marksFixed}
              marksDisagreed={mmSnap.marksDisagreed}
              marksOpen={mmSnap.marksOpen}
              disagreeReasons={mmSnap.disagreeReasons}
              confBefore={mmRatings.confBefore}
              confAfter={mmRatings.confAfter}
              helpLevel={mmSnap.helpLevel}
              l3Faded={mmFadeL3}
            />
          </div>
        )}
      </main>
    </div>
  );
}
