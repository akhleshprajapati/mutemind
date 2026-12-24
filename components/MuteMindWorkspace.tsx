"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  HelpCircle,
  Loader2,
  Lock,
  MessageSquareWarning,
  RotateCcw,
  Scale,
  Sparkles,
} from "lucide-react";
import { FlagType, Level1Flag, Level3Card, Topic } from "@/lib/schema";
import { cleanUserDraft, detectDraftLeak, wordDiffCount } from "@/lib/draftClean";

export interface MuteMindSnapshot {
  firstDraft: string;
  finalDraft: string;
  revised: boolean;
  scans: number;
  flags: Level1Flag[];
  marksTotal: number;
  marksFixed: number;
  marksDisagreed: number;
  marksOpen: number;
  flagActions: string;
  disagreeReasons: string[];
  disagreeReasonsText: string;
  helpLevel: "none" | "marks_only" | "marks_plus_study";
  l3Opened: boolean;
  l3Faded: boolean;
  modelsUsed: string[];
}

interface MuteMindWorkspaceProps {
  topic: Topic;
  fadeL3?: boolean;
  storageKey?: string;
  onSnapshotChange?: (snapshot: MuteMindSnapshot) => void;
}

const MARK_META: Record<
  FlagType,
  {
    label: string;
    shortTag: string;
    underlineClass: string;
    chipClass: string;
    pillClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  missing_evidence: {
    label: "Missing Evidence",
    shortTag: "Evidence",
    underlineClass:
      "decoration-red-500 bg-red-50/70 hover:bg-red-100/80 text-slate-900",
    chipClass: "bg-red-100 text-red-700 border-red-200",
    pillClass: "bg-red-50 text-red-700 border-red-200",
    icon: AlertCircle,
  },
  hidden_assumption: {
    label: "Hidden Assumption",
    shortTag: "Assumption",
    underlineClass:
      "decoration-amber-500 bg-amber-50/80 hover:bg-amber-100/80 text-slate-900",
    chipClass: "bg-amber-100 text-amber-800 border-amber-200",
    pillClass: "bg-amber-50 text-amber-800 border-amber-200",
    icon: HelpCircle,
  },
  other_side_ignored: {
    label: "Other Side Ignored",
    shortTag: "Other side",
    underlineClass:
      "decoration-blue-500 bg-blue-50/70 hover:bg-blue-100/80 text-slate-900",
    chipClass: "bg-blue-100 text-blue-700 border-blue-200",
    pillClass: "bg-blue-50 text-blue-700 border-blue-200",
    icon: Scale,
  },
};

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function countSentences(text: string): number {
  return text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3).length;
}

interface DraftSegment {
  text: string;
  flag?: Level1Flag;
}

function buildDraftSegments(
  draft: string,
  flags: Level1Flag[]
): { segments: DraftSegment[]; unmatched: Level1Flag[] } {
  const lower = draft.toLowerCase();
  const matches: { start: number; end: number; flag: Level1Flag }[] = [];
  const unmatched: Level1Flag[] = [];

  for (const flag of flags) {
    if (!flag.quote.trim()) {
      unmatched.push(flag);
      continue;
    }
    const idx = lower.indexOf(flag.quote.toLowerCase());
    if (idx === -1) {
      unmatched.push(flag);
      continue;
    }
    const end = idx + flag.quote.length;
    const overlaps = matches.some((m) => idx < m.end && end > m.start);
    if (overlaps) {
      unmatched.push(flag);
      continue;
    }
    matches.push({ start: idx, end, flag });
  }

  matches.sort((a, b) => a.start - b.start);

  const segments: DraftSegment[] = [];
  let cursor = 0;

  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ text: draft.slice(cursor, m.start) });
    }
    segments.push({ text: draft.slice(m.start, m.end), flag: m.flag });
    cursor = m.end;
  }

  if (cursor < draft.length) {
    segments.push({ text: draft.slice(cursor) });
  }

  return { segments, unmatched };
}

function pickRelevantCards(topic: Topic, type: FlagType): Level3Card[] {
  if (topic.cards.length === 0) return [];
  if (type === "other_side_ignored") {
    const preferred = topic.cards.filter(
      (c) => c.compass === "other_side" || c.compass === "counterexample"
    );
    return preferred.length > 0 ? preferred : topic.cards.slice(0, 2);
  }
  const preferred = topic.cards.filter(
    (c) => c.compass === "facts" || c.compass === "where_fails"
  );
  return preferred.length > 0 ? preferred : topic.cards.slice(0, 2);
}

export default function MuteMindWorkspace({
  topic,
  fadeL3 = false,
  storageKey,
  onSnapshotChange,
}: MuteMindWorkspaceProps) {
  const [wsReady, setWsReady] = useState(false);
  const [draft, setDraft] = useState("");
  const [firstDraft, setFirstDraft] = useState("");
  const [mode, setMode] = useState<"write" | "marked">("write");
  const [flags, setFlags] = useState<Level1Flag[]>([]);
  const [selectedFlagId, setSelectedFlagId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<"choose" | "fix" | "disagree">(
    "choose"
  );
  const [fixInput, setFixInput] = useState("");
  const [disagreeInput, setDisagreeInput] = useState("");
  const [showStudyPeek, setShowStudyPeek] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scans, setScans] = useState(0);
  const [l3Opened, setL3Opened] = useState(false);
  const [modelsUsed, setModelsUsed] = useState<string[]>([]);

  // Preserve completed interactions across re-checks so counters never drop to 0
  const [priorFixedCount, setPriorFixedCount] = useState(0);
  const [priorDisagreeLogs, setPriorDisagreeLogs] = useState<string[]>([]);

  const callbackRef = useRef(onSnapshotChange);
  useEffect(() => {
    callbackRef.current = onSnapshotChange;
  }, [onSnapshotChange]);

  // Hydrate from localStorage (if storageKey provided) or reset cleanly
  useEffect(() => {
    setWsReady(false);
    if (storageKey) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const saved = JSON.parse(raw);
          setDraft(saved.draft || "");
          setFirstDraft(saved.firstDraft || "");
          setMode(saved.mode === "marked" ? "marked" : "write");
          setFlags(Array.isArray(saved.flags) ? saved.flags : []);
          setSelectedFlagId(
            Array.isArray(saved.flags) && saved.flags[0]?.id
              ? saved.flags[0].id
              : null
          );
          setActionMode("choose");
          setFixInput("");
          setDisagreeInput("");
          setShowStudyPeek(false);
          setError(null);
          setScans(Number(saved.scans) || 0);
          setL3Opened(Boolean(saved.l3Opened));
          setModelsUsed(Array.isArray(saved.modelsUsed) ? saved.modelsUsed : []);
          setPriorFixedCount(Number(saved.priorFixedCount) || 0);
          setPriorDisagreeLogs(
            Array.isArray(saved.priorDisagreeLogs) ? saved.priorDisagreeLogs : []
          );
          setWsReady(true);
          return;
        }
      } catch {
        // Ignore corrupt workspace cache
      }
    }

    setDraft("");
    setFirstDraft("");
    setMode("write");
    setFlags([]);
    setSelectedFlagId(null);
    setActionMode("choose");
    setFixInput("");
    setDisagreeInput("");
    setShowStudyPeek(false);
    setError(null);
    setScans(0);
    setL3Opened(false);
    setModelsUsed([]);
    setPriorFixedCount(0);
    setPriorDisagreeLogs([]);
    setWsReady(true);
  }, [topic.id, storageKey]);

  const wordCount = countWords(draft);
  const sentenceCount = countSentences(draft);

  const currentFixed = flags.filter((f) => f.status === "fixed").length;
  const currentDisagreed = flags.filter((f) => f.status === "disagreed").length;
  const marksOpen = flags.filter((f) => f.status === "open").length;

  const marksFixed = priorFixedCount + currentFixed;
  const currentDisagreeLogs = useMemo(
    () =>
      flags
        .filter((f) => f.status === "disagreed")
        .map(
          (f) =>
            `[${MARK_META[f.type].label}] ${f.disagreeReason?.trim() || "Disagreed"}`
        ),
    [flags]
  );

  const allDisagreeReasons = useMemo(
    () => [...priorDisagreeLogs, ...currentDisagreeLogs],
    [priorDisagreeLogs, currentDisagreeLogs]
  );
  const marksDisagreed = priorDisagreeLogs.length + currentDisagreed;
  const marksTotal = marksFixed + marksDisagreed + marksOpen;

  const helpLevel: MuteMindSnapshot["helpLevel"] = l3Opened
    ? "marks_plus_study"
    : scans > 0
    ? "marks_only"
    : "none";

  // Emit live snapshot to parent & persist against mobile reloads
  useEffect(() => {
    if (!wsReady) return;
    if (storageKey) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            draft,
            firstDraft,
            mode,
            flags,
            scans,
            l3Opened,
            modelsUsed,
            priorFixedCount,
            priorDisagreeLogs,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }

    const baseFirst = firstDraft || draft;
    const revised =
      Boolean(firstDraft) && firstDraft.trim() !== draft.trim();

    callbackRef.current?.({
      firstDraft: baseFirst,
      finalDraft: draft,
      revised,
      scans,
      flags,
      marksTotal,
      marksFixed,
      marksDisagreed,
      marksOpen,
      flagActions: `fixed:${marksFixed} | disagreed:${marksDisagreed} | open:${marksOpen}`,
      disagreeReasons: allDisagreeReasons,
      disagreeReasonsText: allDisagreeReasons.join(" ; "),
      helpLevel,
      l3Opened,
      l3Faded: fadeL3,
      modelsUsed,
    });
  }, [
    wsReady,
    storageKey,
    mode,
    priorFixedCount,
    priorDisagreeLogs,
    firstDraft,
    draft,
    scans,
    flags,
    marksTotal,
    marksFixed,
    marksDisagreed,
    marksOpen,
    allDisagreeReasons,
    helpLevel,
    l3Opened,
    fadeL3,
    modelsUsed,
  ]);

  const selectedFlag = flags.find((f) => f.id === selectedFlagId) ?? null;

  const { segments, unmatched } = useMemo(
    () => buildDraftSegments(draft, flags),
    [draft, flags]
  );

  async function handleScan() {
    setError(null);
    const leakMsg = detectDraftLeak(draft, topic.prompt);
    if (leakMsg) {
      setError(leakMsg);
      return;
    }

    const cleanedDraft = cleanUserDraft(draft, topic.prompt);
    if (countWords(cleanedDraft) < 15) {
      setError("Write 3–5 short sentences (at least 15 words) in your own words first.");
      return;
    }
    if (cleanedDraft !== draft.trim()) {
      setDraft(cleanedDraft);
    }

    // Snapshot firstDraft on the very first scan
    if (!firstDraft) {
      setFirstDraft(cleanedDraft);
    } else if (flags.length > 0) {
      // Carry forward completed actions before replacing current flags
      const fCount = flags.filter((f) => f.status === "fixed").length;
      const dLogs = flags
        .filter((f) => f.status === "disagreed")
        .map(
          (f) =>
            `[${MARK_META[f.type].label}] ${f.disagreeReason?.trim() || "Disagreed"}`
        );
      if (fCount > 0) setPriorFixedCount((prev) => prev + fCount);
      if (dLogs.length > 0) setPriorDisagreeLogs((prev) => [...prev, ...dLogs]);
    }

    setScanning(true);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic.prompt, draft: cleanedDraft }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not check your draft. Please try again.");
        return;
      }

      const incoming: Level1Flag[] = (data.flags ?? []).map(
        (f: Omit<Level1Flag, "status" | "disagreeReason">) => ({
          ...f,
          status: "open",
        })
      );

      setFlags(incoming);
      setScans((s) => s + 1);
      if (data.modelUsed) {
        setModelsUsed((prev) =>
          prev.includes(data.modelUsed) ? prev : [...prev, data.modelUsed]
        );
      }
      setMode("marked");
      setSelectedFlagId(incoming[0]?.id ?? null);
      setActionMode("choose");
      setShowStudyPeek(false);
    } catch {
      setError("Network error while checking your draft. Your text is safe.");
    } finally {
      setScanning(false);
    }
  }

  function handleSelectFlag(flag: Level1Flag) {
    setSelectedFlagId(flag.id);
    setActionMode("choose");
    setFixInput(flag.quote);
    setDisagreeInput(flag.disagreeReason ?? "");
    setShowStudyPeek(false);
  }

  function handleApplyFix() {
    if (!selectedFlag) return;
    const trimmedFix = fixInput.trim();
    if (!trimmedFix) return;
    if (
      wordDiffCount(selectedFlag.quote, trimmedFix) < 2 &&
      Math.abs(trimmedFix.length - selectedFlag.quote.length) < 6
    ) {
      setError("Make a real wording edit (not just a 1-letter tweak) to mark this fixed.");
      return;
    }
    setError(null);

    const lowerDraft = draft.toLowerCase();
    const idx = lowerDraft.indexOf(selectedFlag.quote.toLowerCase());
    if (idx !== -1) {
      const updatedDraft =
        draft.slice(0, idx) +
        trimmedFix +
        draft.slice(idx + selectedFlag.quote.length);
      setDraft(updatedDraft);
    }

    setFlags((prev) =>
      prev.map((f) =>
        f.id === selectedFlag.id
          ? { ...f, quote: trimmedFix, status: "fixed" }
          : f
      )
    );
    setActionMode("choose");
  }

  function handleApplyDisagree() {
    if (!selectedFlag) return;
    const reason = disagreeInput.trim();
    if (reason.length < 10) {
      setError("Write a short real reason (at least 10 characters) for why you disagree.");
      return;
    }
    setError(null);

    setFlags((prev) =>
      prev.map((f) =>
        f.id === selectedFlag.id
          ? { ...f, status: "disagreed", disagreeReason: reason }
          : f
      )
    );
    setActionMode("choose");
  }

  function handleToggleStudyPeek() {
    if (fadeL3) return;
    setShowStudyPeek((prev) => {
      const next = !prev;
      if (next) setL3Opened(true);
      return next;
    });
  }

  const relevantCards = selectedFlag
    ? pickRelevantCards(topic, selectedFlag.type)
    : [];

  return (
    <div className="space-y-4">
      {/* Legend Bar — always visible so symbols are instantly self-explanatory */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="underline decoration-red-500 decoration-wavy decoration-2">
              Missing Evidence
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="underline decoration-amber-500 decoration-wavy decoration-2">
              Hidden Assumption
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="underline decoration-blue-500 decoration-wavy decoration-2">
              Other Side Ignored
            </span>
          </span>
        </div>

        {/* Live Counters */}
        {scans > 0 && (
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">
              {marksFixed} Fixed
            </span>
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-slate-800">
              {marksDisagreed} Disagreed
            </span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">
              {marksOpen} Open
            </span>
          </div>
        )}
      </div>

      {/* SCREEN 1: Write State OR Hero Marked Draft */}
      {mode === "write" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Your Draft (3–5 short sentences)
            </label>
            <span
              className={`text-xs font-medium ${
                wordCount >= 15 ? "text-emerald-700" : "text-slate-400"
              }`}
            >
              {sentenceCount} {sentenceCount === 1 ? "sentence" : "sentences"} ·{" "}
              {wordCount} words
            </span>
          </div>

          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            placeholder="Write your honest take in 3–5 sentences. MuteMind will only underline spots to think about — it will never rewrite for you."
            className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:bg-white focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p
              className={`text-xs ${
                sentenceCount > 5 || wordCount > 95
                  ? "font-medium text-amber-700"
                  : "text-slate-500"
              }`}
            >
              {sentenceCount > 5 || wordCount > 95
                ? "Past 5 sentences — short & sharp (3–5 sentences) is plenty!"
                : "Aim for 3–5 sentences (~40–80 words). Zero AI paragraphs."}
            </p>
            <button
              type="button"
              onClick={handleScan}
              disabled={scanning || wordCount < 15}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {scanning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking your draft...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {scans > 0 ? "Re-check My Draft" : "Check My Draft"}
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Hero Inline Marked Draft */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {flags.length > 0
                  ? "Tap any underlined mark to Fix it or Disagree"
                  : "Clean draft — no weak spots flagged"}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode("write")}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit full text
                </button>
                <button
                  type="button"
                  onClick={handleScan}
                  disabled={scanning}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {scanning ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Checking your draft...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Re-check
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="whitespace-pre-wrap text-[15px] leading-8 text-slate-900">
              {segments.map((seg, idx) => {
                if (!seg.flag) {
                  return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                }

                const flag = seg.flag;
                const meta = MARK_META[flag.type];
                const Icon = meta.icon;
                const isSelected = selectedFlagId === flag.id;

                if (flag.status === "fixed") {
                  return (
                    <button
                      key={flag.id}
                      type="button"
                      onClick={() => handleSelectFlag(flag)}
                      className={`inline rounded px-1 text-left transition ${
                        isSelected ? "ring-2 ring-emerald-500" : ""
                      } bg-emerald-50 text-emerald-950 underline decoration-emerald-500 decoration-2 underline-offset-4`}
                    >
                      {seg.text}
                      <span className="ml-1 inline-flex select-none items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">
                        <Check className="h-2.5 w-2.5" />
                        Fixed
                      </span>
                    </button>
                  );
                }

                if (flag.status === "disagreed") {
                  return (
                    <button
                      key={flag.id}
                      type="button"
                      onClick={() => handleSelectFlag(flag)}
                      className={`inline rounded px-1 text-left transition ${
                        isSelected ? "ring-2 ring-slate-500" : ""
                      } bg-slate-100 text-slate-800 underline decoration-slate-400 decoration-dashed decoration-2 underline-offset-4`}
                    >
                      {seg.text}
                      <span className="ml-1 inline-flex select-none items-center gap-0.5 rounded-full bg-slate-700 px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">
                        Disagreed
                      </span>
                    </button>
                  );
                }

                return (
                  <button
                    key={flag.id}
                    type="button"
                    onClick={() => handleSelectFlag(flag)}
                    className={`inline cursor-pointer rounded px-0.5 text-left underline decoration-wavy decoration-2 underline-offset-4 transition ${
                      meta.underlineClass
                    } ${isSelected ? "ring-2 ring-slate-900" : ""}`}
                  >
                    {seg.text}
                    <span
                      className={`ml-1 inline-flex select-none items-center gap-0.5 rounded-full border px-1.5 py-0.5 align-middle text-[10px] font-bold ${meta.chipClass}`}
                    >
                      <Icon className="h-2.5 w-2.5" />
                      {meta.shortTag}
                    </span>
                  </button>
                );
              })}
            </div>

            {unmatched.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                {unmatched.map((flag) => {
                  const meta = MARK_META[flag.type];
                  return (
                    <button
                      key={flag.id}
                      type="button"
                      onClick={() => handleSelectFlag(flag)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${meta.pillClass}`}
                    >
                      {meta.label} ({flag.status})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* SCREEN 2: Two-Way Pushback Popover Card */}
          {selectedFlag && (
            <div className="rounded-2xl border border-slate-300 bg-slate-50 p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                    MARK_META[selectedFlag.type].pillClass
                  }`}
                >
                  {React.createElement(MARK_META[selectedFlag.type].icon, {
                    className: "h-3.5 w-3.5",
                  })}
                  {MARK_META[selectedFlag.type].label}
                </span>

                {selectedFlag.status === "fixed" && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Sentence updated
                  </span>
                )}
                {selectedFlag.status === "disagreed" && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700">
                    <MessageSquareWarning className="h-4 w-4" />
                    Pushback logged
                  </span>
                )}
              </div>

              <p className="mt-2.5 text-sm font-medium text-slate-900">
                {selectedFlag.note}
              </p>

              {selectedFlag.status === "disagreed" &&
                selectedFlag.disagreeReason && (
                  <p className="mt-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">
                      Your pushback:{" "}
                    </span>
                    {selectedFlag.disagreeReason}
                  </p>
                )}

              {/* Choice Buttons */}
              {actionMode === "choose" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFixInput(selectedFlag.quote);
                      setActionMode("fix");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Fix it
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDisagreeInput(selectedFlag.disagreeReason ?? "");
                      setActionMode("disagree");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5" />
                    I disagree, because...
                  </button>

                  {/* Inline L3 Evidence Peek with real L3 Fading */}
                  {topic.cards.length > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleStudyPeek}
                      disabled={fadeL3}
                      className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        fadeL3
                          ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {fadeL3 ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          Study peek faded this round
                        </>
                      ) : (
                        <>
                          <BookOpen className="h-3.5 w-3.5" />
                          {showStudyPeek
                            ? "Hide study peek"
                            : "Peek at a real study"}
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Inline Fix Editor */}
              {actionMode === "fix" && (
                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                  <label className="text-xs font-semibold text-slate-700">
                    Revise this exact part in your own words:
                  </label>
                  <textarea
                    value={fixInput}
                    onChange={(e) => setFixInput(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyFix}
                      disabled={
                        !fixInput.trim() ||
                        fixInput.trim() === selectedFlag.quote.trim()
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-45"
                    >
                      Save fix
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionMode("choose")}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Disagreement Input */}
              {actionMode === "disagree" && (
                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                  <label className="text-xs font-semibold text-slate-700">
                    I disagree, because...
                  </label>
                  <input
                    type="text"
                    value={disagreeInput}
                    onChange={(e) => setDisagreeInput(e.target.value)}
                    placeholder="Write a short 1-line rebuttal (e.g., My claim is about first-year labs, not all courses)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleApplyDisagree}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Record pushback
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionMode("choose")}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Verified Study Peek Drawer */}
              {showStudyPeek && !fadeL3 && relevantCards.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Verified Research Evidence (decide yourself if it changes your view)
                  </p>
                  {relevantCards.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">
                          {card.title}
                        </p>
                        <a
                          href={card.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                        >
                          Source
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700">
                        {card.snippet}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {card.source} ({card.year})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
    </div>
  );
}
