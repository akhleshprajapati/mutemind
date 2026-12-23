import { NextResponse } from "next/server";
import { callGeminiWithFallback } from "@/lib/gemini";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is missing in environment variables." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as {
      topic?: string;
      messages?: ChatMessage[];
    };
    const topic = (body.topic ?? "").trim();
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (messages.length === 0) {
      return NextResponse.json({ error: "No message provided." }, { status: 400 });
    }

    const geminiContents = messages.map((m) => ({
      role: (m.role === "assistant" ? "model" : "user") as "user" | "model",
      parts: [{ text: m.content }],
    }));

    const { text, modelUsed } = await callGeminiWithFallback({
      apiKey,
      systemPrompt: `You are a standard helpful conversational AI assistant. The user is working on this topic: "${topic}". Answer directly and helpfully as a typical AI chatbot would (keep responses concise, around 100-150 words).`,
      contents: geminiContents,
      temperature: 0.7,
    });

    return NextResponse.json({ reply: text, modelUsed });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "AI servers are briefly busy. Please try again in a few seconds.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
