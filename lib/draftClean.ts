const UI_CHROME_LINE =
  /^(step\s+\d+\s+of\s+\d+|standard\s+chat\s+ai|mutemind\s*\(marks\s*only\)|quick\s+solo\s+check|dilemma\s*\d+:|your\s+(final\s+|solo\s+)?(answer|draft)|ask\s+standard\s+chat\s+ai|3\s+quick\s+checks|before\s+starting|confidence\s+in\s+your|final\s+comparison)/i;

const AI_BOILERPLATE_PATTERNS: RegExp[] = [
  /\*\*[^*\n]{2,50}:\*\*/,
  /^#{1,4}\s+/m,
  /^\s*[-*•]\s+\*\*[^*\n]+\*\*/m,
  /\b(as an ai|here are (?:some|two|three|a few|the) (?:pros|cons|points|arguments|key)|certainly!\s+here|sure,\s+here(?:'s| is))\b/i,
  /\b(standard\s+chat\s+ai|mutemind\s*\(marks\s*only\)|step\s+[123]\s+of\s+3)\b/i,
];

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function getShingles(tokens: string[], size: number): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i <= tokens.length - size; i++) {
    out.add(tokens.slice(i, i + size).join(" "));
  }
  return out;
}

export function cleanUserDraft(raw: string, topicPrompt?: string): string {
  if (!raw) return "";

  const promptSentences = (topicPrompt ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 25);

  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (UI_CHROME_LINE.test(l)) return false;
      const lower = l.toLowerCase();
      if (topicPrompt && lower === topicPrompt.trim().toLowerCase()) return false;
      if (promptSentences.some((ps) => lower === ps)) return false;
      return true;
    });

  let cleaned = lines.join("\n").trim();

  for (const ps of promptSentences) {
    const idx = cleaned.toLowerCase().indexOf(ps);
    if (idx !== -1) {
      cleaned = (cleaned.slice(0, idx) + " " + cleaned.slice(idx + ps.length))
        .replace(/[ \t]{2,}/g, " ")
        .trim();
    }
  }

  return cleaned;
}

export function detectDraftLeak(
  rawDraft: string,
  topicPrompt: string,
  assistantReplies: string[] = []
): string | null {
  const trimmed = rawDraft.trim();
  if (!trimmed) return null;

  for (const re of AI_BOILERPLATE_PATTERNS) {
    if (re.test(trimmed)) {
      return "Looks like AI-formatted or UI text was pasted — please write your own 3–5 sentences in plain words.";
    }
  }

  const draftTokens = tokenize(trimmed);
  if (draftTokens.length < 8) return null;

  // Check verbatim prompt copy-paste (5-word shingles)
  const promptTokens = tokenize(topicPrompt);
  const draft5 = getShingles(draftTokens, 5);
  if (draft5.size > 0 && promptTokens.length >= 5) {
    const prompt5 = getShingles(promptTokens, 5);
    let hits = 0;
    for (const sh of draft5) {
      if (prompt5.has(sh)) hits++;
    }
    if (hits >= 3 && hits / draft5.size >= 0.35) {
      return "Looks like the dilemma prompt was pasted — please write your own 3–5 sentences.";
    }
  }

  // Check verbatim Chat AI copy-paste (5-word shingle overlap or 10-word exact run)
  if (assistantReplies.length > 0 && draft5.size > 0) {
    const ai5 = new Set<string>();
    const ai10 = new Set<string>();
    for (const reply of assistantReplies) {
      const rt = tokenize(reply);
      for (const s of getShingles(rt, 5)) ai5.add(s);
      for (const s of getShingles(rt, 10)) ai10.add(s);
    }

    const draft10 = getShingles(draftTokens, 10);
    for (const sh of draft10) {
      if (ai10.has(sh)) {
        return "Looks like text from Chat AI was pasted — please write your final answer in your own words.";
      }
    }

    let aiHits = 0;
    for (const sh of draft5) {
      if (ai5.has(sh)) aiHits++;
    }
    if (aiHits >= 3 && aiHits / draft5.size >= 0.3) {
      return "Looks like text from Chat AI was pasted — please write your final answer in your own words.";
    }
  }

  return null;
}

export function wordDiffCount(first: string, final: string): number {
  const counts = new Map<string, number>();
  for (const w of tokenize(first)) counts.set(w, (counts.get(w) ?? 0) + 1);
  for (const w of tokenize(final)) counts.set(w, (counts.get(w) ?? 0) - 1);
  let diff = 0;
  for (const v of counts.values()) diff += Math.abs(v);
  return diff;
}

export function hasMeaningfulEdit(first: string, final: string): boolean {
  const a = first.trim();
  const b = final.trim();
  if (!a || !b || a === b) return false;
  return wordDiffCount(a, b) >= 4 || Math.abs(b.length - a.length) >= 15;
}
