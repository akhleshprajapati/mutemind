export type FlagType =
  | "missing_evidence"
  | "hidden_assumption"
  | "other_side_ignored";

export type FlagStatus = "open" | "fixed" | "disagreed";

export interface Level1Flag {
  id: string;
  quote: string;          // Exact verbatim substring from the student's draft
  type: FlagType;
  note: string;           // Max 12 words, humble diagnostic cue (zero prose)
  status: FlagStatus;
  disagreeReason?: string; // 1-line student pushback when status === "disagreed"
}

export type CompassType =
  | "counterexample"
  | "facts"
  | "other_side"
  | "where_fails";

export interface Level3Card {
  id: string;
  topicId: string;
  compass: CompassType;
  title: string;
  snippet: string;        // Hard cap: <= 35 words (prevents essay leakage)
  source: string;
  year: number;
  url: string;
  verified: boolean;
}

export interface Topic {
  id: string;
  label: string;
  prompt: string;
  cards: Level3Card[];
}

export interface ScanResponse {
  flags: Omit<Level1Flag, "status" | "disagreeReason">[];
  modelUsed?: string;
}
