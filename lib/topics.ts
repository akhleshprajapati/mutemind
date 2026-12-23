import { Topic } from "./schema";

export const TRANSFER_QUESTION = {
  id: "transfer_internships",
  title: "Final Check (No AI Help)",
  prompt:
    "Should colleges use AI software to automatically reject internship applications before a human ever reads them? Take a clear side and name one risk.",
};

export const STRESS_TEST_PROMPTS: Record<string, string> = {
  attendance:
    "Pushback: If a first-year student skips 60% of live classes relying on AI summaries and falls behind before midterms, why shouldn't colleges keep minimum attendance?",
  ai_projects:
    "Pushback: If one teammate pastes AI work nobody in the group actually understands, how would your rule keep grading fair without banning useful skills?",
  custom:
    "Pushback: What is the single strongest objection a skeptical professor or reviewer would raise against your conclusion?",
};

export const TOPICS: Topic[] = [
  {
    id: "attendance",
    label: "Dilemma 1: AI Note-Takers & Attendance",
    prompt:
      "If an AI app can record and summarize every lecture accurately, should colleges stop making attendance mandatory? On one hand, students save commute time, can learn at their own pace, and don't miss anything if they get sick. On the other hand, skipping class makes it easy to fall behind, stops real discussions, and weakens friendships with classmates and professors. Take a clear side in a short paragraph. Mention one good point from the other side and explain where you would draw the line.",
    cards: [
      {
        id: "att-facts",
        topicId: "attendance",
        compass: "facts",
        title: "Attendance & College Grades Meta-Analysis",
        snippet:
          "A meta-analysis of 69 samples (21,195 students) by Credé, Roch & Kieszczynka found class attendance strongly predicts both course grades (ρ = .44) and overall college GPA (ρ = .41).",
        source: "Review of Educational Research",
        year: 2010,
        url: "https://doi.org/10.3102/0034654310362998",
        verified: true,
      },
      {
        id: "att-other",
        topicId: "attendance",
        compass: "other_side",
        title: "Recordings Support Dyslexic & SpLD Students",
        snippet:
          "Nightingale et al. found supplementary lecture recordings effectively support students with dyslexia and specific learning difficulties by easing live note-taking load and reducing anxiety.",
        source: "Computers & Education",
        year: 2019,
        url: "https://doi.org/10.1016/j.compedu.2018.11.006",
        verified: true,
      },
      {
        id: "att-fails",
        topicId: "attendance",
        compass: "where_fails",
        title: "Recordings Fail to Offset Low Attendance",
        snippet:
          "In a matched cohort study (N = 321), Edwards & Clinton found introducing lecture capture lowered attendance, and watching recordings failed to compensate for missed classes, lowering attainment.",
        source: "Higher Education (Springer)",
        year: 2019,
        url: "https://doi.org/10.1007/s10734-018-0275-9",
        verified: true,
      },
      {
        id: "att-counter",
        topicId: "attendance",
        compass: "counterexample",
        title: "Supplement vs. Replacement by Study Level",
        snippet:
          "Across four study years, Nordmann et al. found attendance and recording use both predicted first-year grades; recordings helped weaker students as a supplement, while only stronger students offset low attendance.",
        source: "Higher Education (Springer)",
        year: 2019,
        url: "https://doi.org/10.1007/s10734-018-0320-8",
        verified: true,
      },
    ],
  },
  {
    id: "ai_projects",
    label: "Dilemma 2: AI in Group Projects",
    prompt:
      "Should colleges ban students from using AI tools on group projects and take-home assignments? On one hand, banning AI makes sure everyone actually learns the basics and keeps grading fair for students who do the work themselves. On the other hand, real jobs expect you to know how to use AI well, and bans are hard to enforce fairly anyway. Take a clear side in a short paragraph. Mention one good point from the other side and explain where you would draw the line.",
    cards: [
      {
        id: "proj-facts",
        topicId: "ai_projects",
        compass: "facts",
        title: "Unchecked AI Practice Can Harm Exam Scores",
        snippet:
          "In a field study of nearly 1,000 students, Bastani et al. found GPT-4 boosted practice scores by 48%, but unassisted exam scores dropped 17% once AI was removed.",
        source: "Wharton / Stanford SCALE",
        year: 2024,
        url: "https://scale.stanford.edu/publications/generative-ai-can-harm-learning",
        verified: true,
      },
      {
        id: "proj-other",
        topicId: "ai_projects",
        compass: "other_side",
        title: "Employers Increasingly Expect AI Skills",
        snippet:
          "The 2024 Microsoft & LinkedIn Work Trend Index reports 66% of leaders would not hire someone without AI skills, and 71% prefer a less experienced candidate who has them.",
        source: "Microsoft & LinkedIn Work Trend Index",
        year: 2024,
        url: "https://www.microsoft.com/en-us/worklab/work-trend-index/ai-at-work-is-here-now-comes-the-hard-part",
        verified: true,
      },
      {
        id: "proj-fails",
        topicId: "ai_projects",
        compass: "where_fails",
        title: "AI Detectors Misclassify Non-Native Writers",
        snippet:
          "A Stanford study by Liang et al. found seven widely used GPT detectors falsely flagged 97.8% of human-written TOEFL essays as AI by at least one detector, making bans unfair.",
        source: "Patterns / Stanford (arXiv)",
        year: 2023,
        url: "https://arxiv.org/abs/2304.02819",
        verified: true,
      },
      {
        id: "proj-counter",
        topicId: "ai_projects",
        compass: "counterexample",
        title: "Guardrailed AI vs. Blanket Bans",
        snippet:
          "In the same Wharton experiment, students using a safeguarded AI tutor—instead of an open chatbot—avoided the 17% unassisted exam drop while still receiving guided help.",
        source: "Wharton / Stanford SCALE",
        year: 2024,
        url: "https://scale.stanford.edu/publications/generative-ai-can-harm-learning",
        verified: true,
      },
    ],
  },
];
