import { NextResponse } from "next/server";
import { FlagType } from "@/lib/schema";

interface RawFlag {
  quote?: unknown;
  type?: unknown;
  note?: unknown;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

const VALID_TYPES: FlagType[] = ["backed", "needs_proof", "conflict", "repeated"];

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is missing in environment variables." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as { topic?: string; draft?: string };
    const topic = (body.topic ?? "").trim();
    const draft = (body.draft ?? "").trim();

    if (draft.split(/\s+/).filter(Boolean).length < 12) {
      return NextResponse.json(
        { error: "Write at least 2 short sentences (12+ words) before scanning." },
        { status: 400 }
      );
    }

    const systemPrompt = [
      "You are MuteMind's silent structural analyzer. You NEVER chat, greet, praise, lecture, or write arguments.",
      "Inspect the user's draft and return ONLY a JSON object with a 'flags' array (1 to 4 items).",
      "Each item MUST have:",
      "- quote: an EXACT short substring copied verbatim from the user's draft (3 to 18 words).",
      "- type: strictly one of 'backed', 'needs_proof', 'conflict', or 'repeated'.",
      "- note: a tentative, neutral structural cue or short question of AT MOST 12 words (never rewrite the user's sentence).",
      "Quotes MUST NOT overlap with each other.",
      "Prefer surfacing at least 1 'backed' (if they gave a reason) and 1-3 gentle improvement flags.",
    ].join("\n");

    const geminiRes = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [
            {
              role: "user",
              parts: [{ text: `Topic: ${topic}\n\nUser Draft:\n${draft}` }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        { error: `Gemini API error (${geminiRes.status})`, details: errText },
        { status: geminiRes.status }
      );
    }

    const data = (await geminiRes.json()) as {
      candidates?: { content?: { parts?: GeminiPart[] } }[];
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const answerPart = [...parts]
      .reverse()
      .find((p) => !p.thought && typeof p.text === "string");
    const rawText = (answerPart?.text ?? "{}")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const parsed = JSON.parse(rawText) as { flags?: RawFlag[] };
    const rawFlags = Array.isArray(parsed.flags) ? parsed.flags : [];

    const lowerDraft = draft.toLowerCase();
    const seenRanges: { start: number; end: number }[] = [];
    const cleaned = rawFlags
      .filter((f) => typeof f.quote === "string" && typeof f.note === "string")
      .map((f, idx) => {
        const quote = (f.quote as string).trim().replace(/^["']|["']$/g, "");
        const type = VALID_TYPES.includes(f.type as FlagType)
          ? (f.type as FlagType)
          : "needs_proof";
        const noteWords = (f.note as string).trim().split(/\s+/).slice(0, 14);
        return {
          id: `flag-${idx + 1}`,
          quote,
          type,
          note: noteWords.join(" "),
        };
      })
      .filter((f) => {
        if (f.quote.length < 4) return false;
        const start = lowerDraft.indexOf(f.quote.toLowerCase());
        if (start === -1) return false;
        const end = start + f.quote.length;
        const overlaps = seenRanges.some((r) => start < r.end && end > r.start);
        if (overlaps) return false;
        seenRanges.push({ start, end });
        return true;
      })
      .slice(0, 4);

    return NextResponse.json({ flags: cleaned });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
