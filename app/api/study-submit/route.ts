import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const payload = await req.json();
    const webhookUrl = process.env.STUDY_WEBHOOK_URL?.trim();

    if (!webhookUrl) {
      return NextResponse.json({
        savedToSheet: false,
        message: "Webhook not connected yet — backup copy/download enabled.",
      });
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          savedToSheet: false,
          message: `Sheet webhook returned status ${res.status}.`,
        },
        { status: 502 }
      );
    }

    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as { ok?: boolean; error?: string };
      if (parsed.ok === false) {
        return NextResponse.json(
          {
            savedToSheet: false,
            message: parsed.error || "Apps Script returned an error.",
          },
          { status: 502 }
        );
      }
    } catch {
      const lower = text.toLowerCase();
      if (
        lower.includes("<!doctype html>") ||
        lower.includes("script function not found")
      ) {
        return NextResponse.json(
          {
            savedToSheet: false,
            message: "Apps Script returned an HTML page instead of JSON.",
          },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({ savedToSheet: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown submit error";
    return NextResponse.json(
      { savedToSheet: false, message },
      { status: 500 }
    );
  }
}
