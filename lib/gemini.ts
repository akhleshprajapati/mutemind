export const GEMINI_MODEL_CHAIN = [
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
] as const;

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

export interface GeminiCallOptions {
  apiKey: string;
  systemPrompt: string;
  contents: GeminiContent[];
  temperature?: number;
  responseMimeType?: "application/json" | "text/plain";
}

export interface GeminiCallResult {
  text: string;
  modelUsed: string;
}

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchModelOnce(
  model: string,
  options: GeminiCallOptions,
  timeoutMs = 12000
): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const generationConfig: Record<string, unknown> = {
      temperature: options.temperature ?? 0.4,
    };
    if (options.responseMimeType) {
      generationConfig.responseMimeType = options.responseMimeType;
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": options.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: options.systemPrompt }],
          },
          contents: options.contents,
          generationConfig,
        }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return { ok: false, status: res.status, detail: errText.slice(0, 200) };
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: GeminiPart[] } }[];
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const answerPart = [...parts]
      .reverse()
      .find((p) => !p.thought && typeof p.text === "string" && p.text.trim().length > 0);

    if (!answerPart?.text) {
      return { ok: false, status: 502, detail: "Empty response from model" };
    }

    return { ok: true, text: answerPart.text.trim() };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    return { ok: false, status: 503, detail: msg };
  } finally {
    clearTimeout(timer);
  }
}

export async function callGeminiWithFallback(
  options: GeminiCallOptions
): Promise<GeminiCallResult> {
  const errors: string[] = [];

  for (let i = 0; i < GEMINI_MODEL_CHAIN.length; i++) {
    const model = GEMINI_MODEL_CHAIN[i];
    // Retry the primary model once on transient 503/429 before stepping down
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const result = await fetchModelOnce(model, options);
      if (result.ok) {
        return { text: result.text, modelUsed: model };
      }

      errors.push(`${model}[${result.status}]`);

      if (result.status === 401 || result.status === 403) {
        throw new Error("API key permission error. Please verify GEMINI_API_KEY.");
      }

      if (attempt < maxAttempts && RETRYABLE_STATUSES.has(result.status)) {
        await sleep(850);
        continue;
      }
      break;
    }
  }

  console.error("All Gemini fallback models failed:", errors.join(", "));
  throw new Error(
    "AI servers are briefly busy right now. Your text is safely saved — please tap again in a few seconds."
  );
}
