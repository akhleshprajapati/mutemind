export type FlagType = "backed" | "needs_proof" | "conflict" | "repeated";

export type DismissReason =
  | "valid_point"
  | "ai_misread"
  | "not_relevant";

export interface Level1Flag {
  id: string;
  quote: string;          // Exact substring from the user's own draft
  type: FlagType;
  note: string;           // Max 16 words, diagnostic question/cue (zero prose)
  status: "pending" | "accepted" | "dismissed";
  dismissReason?: DismissReason;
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
  flags: Omit<Level1Flag, "status" | "dismissReason">[];
  modelUsed?: string;
}
