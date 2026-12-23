import { ImageResponse } from "next/og";

export const alt = "MuteMind — AI that challenges your thinking without replacing it.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0f172a",
          backgroundImage:
            "radial-gradient(circle at 85% 15%, rgba(56, 189, 248, 0.22), transparent 45%), radial-gradient(circle at 15% 85%, rgba(16, 185, 129, 0.18), transparent 45%)",
          padding: "64px 72px",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top brand row */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              backgroundColor: "#f8fafc",
              color: "#0f172a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 800,
            }}
          >
            M
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "28px", fontWeight: 700, letterSpacing: "-0.02em" }}>
              MuteMind
            </span>
            <span style={{ fontSize: "16px", color: "#94a3b8" }}>
              mutemind.vercel.app
            </span>
          </div>
        </div>

        {/* Center headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            AI that challenges your thinking without replacing it.
          </div>
          <div style={{ fontSize: "25px", lineHeight: 1.4, color: "#cbd5e1" }}>
            Write your own argument first. Spot hidden gaps with silent flags,
            thinking clues, and verified fact cards — zero AI essays.
          </div>
        </div>

        {/* Bottom feature pills */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "12px" }}>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: "999px",
                backgroundColor: "rgba(16, 185, 129, 0.16)",
                border: "1px solid rgba(52, 211, 153, 0.4)",
                color: "#6ee7b7",
                fontSize: "18px",
                fontWeight: 600,
              }}
            >
              Silent Flags
            </div>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: "999px",
                backgroundColor: "rgba(245, 158, 11, 0.16)",
                border: "1px solid rgba(251, 191, 36, 0.4)",
                color: "#fcd34d",
                fontSize: "18px",
                fontWeight: 600,
              }}
            >
              Thinking Clues
            </div>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: "999px",
                backgroundColor: "rgba(56, 189, 248, 0.16)",
                border: "1px solid rgba(56, 189, 248, 0.4)",
                color: "#7dd3fc",
                fontSize: "18px",
                fontWeight: 600,
              }}
            >
              Verified Fact Cards
            </div>
          </div>
          <span style={{ fontSize: "18px", color: "#94a3b8", fontWeight: 500 }}>
            No Login · 100% Your Words
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
