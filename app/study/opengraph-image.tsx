import { ImageResponse } from "next/og";

export const alt = "MuteMind Anonymous Student Study — Normal Chat AI vs. MuteMind";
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
            "radial-gradient(circle at 85% 20%, rgba(16, 185, 129, 0.24), transparent 45%), radial-gradient(circle at 15% 85%, rgba(56, 189, 248, 0.2), transparent 45%)",
          padding: "64px 72px",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                backgroundColor: "#f8fafc",
                color: "#0f172a",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 800,
              }}
            >
              M
            </div>
            <span style={{ fontSize: "26px", fontWeight: 700 }}>
              MuteMind Student Study
            </span>
          </div>
          <div
            style={{
              padding: "8px 18px",
              borderRadius: "999px",
              backgroundColor: "rgba(16, 185, 129, 0.18)",
              border: "1px solid rgba(52, 211, 153, 0.45)",
              color: "#6ee7b7",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            8–10 Min · 100% Anonymous
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "980px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#ffffff",
            }}
          >
            How does AI shape the way students think?
          </div>
          <div style={{ fontSize: "25px", lineHeight: 1.4, color: "#cbd5e1" }}>
            Compare Normal Chat AI vs. MuteMind on two everyday college dilemmas.
            No login, no grading — just your honest take.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: "20px", color: "#94a3b8", fontWeight: 500 }}>
            mutemind.vercel.app/study
          </span>
          <span style={{ fontSize: "18px", color: "#cbd5e1", fontWeight: 600 }}>
            Mobile Friendly · Auto-Saved
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
