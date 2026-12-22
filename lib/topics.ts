import { Topic } from "./schema";

export const TOPICS: Topic[] = [
  {
    id: "devices",
    label: "Topic A: Classroom Device Ban",
    prompt:
      "A university proposes banning all laptops and smartphones inside lecture halls to stop students from getting distracted during class. Supporters say this improves deep focus and active participation. Critics argue it disrupts digital note-taking and treats adult learners like children. Should the university adopt this policy? Write a short, well-reasoned argument (4-6 sentences).",
    cards: [
      {
        id: "dev-facts",
        topicId: "devices",
        compass: "facts",
        title: "Global Smartphone Restrictions in Education",
        snippet:
          "By end of 2023, 60 education systems (30%) restricted school smartphones. UNESCO notes mere phone proximity can distract learners, while recommending policies focused on learning outcomes.",
        source: "UNESCO GEM Report",
        year: 2025,
        url: "https://www.unesco.org/en/articles/smartphones-school-only-when-they-clearly-support-learning",
        verified: true,
      },
      {
        id: "dev-other",
        topicId: "devices",
        compass: "other_side",
        title: "Accessibility & Assistive Support",
        snippet:
          "UNESCO reports accessible digital devices help learners with disabilities—around 87% of visually impaired adults surveyed noted mainstream accessible devices replacing specialized assistive tools.",
        source: "UNESCO GEM Report",
        year: 2023,
        url: "https://gem-report-2023.unesco.org/",
        verified: true,
      },
      {
        id: "dev-fails",
        topicId: "devices",
        compass: "where_fails",
        title: "When Blanket Bans Get Reversed",
        snippet:
          "Blanket device bans can face pushback over medical and accessibility needs; UNESCO notes Saudi Arabia reversed its smartphone ban following opposition from disability groups.",
        source: "UNESCO Policy Monitoring",
        year: 2025,
        url: "https://www.unesco.org/en/articles/smartphones-school-only-when-they-clearly-support-learning",
        verified: true,
      },
      {
        id: "dev-counter",
        topicId: "devices",
        compass: "counterexample",
        title: "Mixed Evidence on Pen vs. Laptop Notes",
        snippet:
          "While Mueller & Oppenheimer (2014) found longhand notes beat laptops on conceptual questions, a 2019 replication by Morehead, Dunlosky & Rawson found the advantage smaller and context-dependent.",
        source: "Educational Psychology Review (ERIC)",
        year: 2019,
        url: "https://eric.ed.gov/?id=EJ1225471",
        verified: true,
      },
    ],
  },
  {
    id: "exams",
    label: "Topic B: Handwritten Exams vs. AI",
    prompt:
      "A university proposes replacing all take-home essays with in-person handwritten exams to stop students from submitting AI-generated work. Supporters say this guarantees fair grades and genuine learning. Critics argue it unfairly penalizes slow writers and ignores real-world digital skills. Should the university adopt this policy? Write a short, well-reasoned argument (4-6 sentences).",
    cards: [
      {
        id: "ex-facts",
        topicId: "exams",
        compass: "facts",
        title: "Balancing Controlled & Open Assessments",
        snippet:
          "OECD (2026) notes universities need some controlled assessments to verify independent skills, while warning that broad prohibitions across all coursework are hard to sustain.",
        source: "OECD Education Spotlights",
        year: 2026,
        url: "https://www.oecd.org/en/publications/assessing-students-in-an-age-of-ai_880142bc-en/full-report.html",
        verified: true,
      },
      {
        id: "ex-other",
        topicId: "exams",
        compass: "other_side",
        title: "Timed Exam Stress & Accessibility",
        snippet:
          "Controlled, timed, proctored settings can distort performance independently of real capability, creating accessibility barriers and hurting student well-being and institutional trust.",
        source: "OECD Education Spotlights",
        year: 2026,
        url: "https://www.oecd.org/en/publications/assessing-students-in-an-age-of-ai_880142bc-en/full-report.html",
        verified: true,
      },
      {
        id: "ex-fails",
        topicId: "exams",
        compass: "where_fails",
        title: "Logistics & Large-Scale Limits",
        snippet:
          "Proctoring every course demands heavy hall capacity, staffing, and grading load—especially difficult for large programs, distance education, and emerging wearable or hidden AI tools.",
        source: "OECD Education Spotlights",
        year: 2026,
        url: "https://www.oecd.org/en/publications/assessing-students-in-an-age-of-ai_880142bc-en/full-report.html",
        verified: true,
      },
      {
        id: "ex-counter",
        topicId: "exams",
        compass: "counterexample",
        title: "Workplace AI Competence Gap",
        snippet:
          "Most graduates will use AI professionally; OECD argues relying solely on artificially constrained handwritten exams may fail to measure real-world workplace readiness.",
        source: "OECD Education Spotlights",
        year: 2026,
        url: "https://www.oecd.org/en/publications/assessing-students-in-an-age-of-ai_880142bc-en/full-report.html",
        verified: true,
      },
    ],
  },
];
