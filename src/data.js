// Single source of truth for lucasachaval.com content.
// Edit copy, career blocks, Shield steps, or interests here and run `npm run build`.

export const SITE = {
  name: "Lucas Achaval",
  role: "Tech lead and software engineer, Buenos Aires",
  title: "Lucas Achaval · Tech lead and software engineer",
  description:
    "Tech lead at Shield, building dollar and stablecoin payment systems. Shield has processed $700M+ for global trade businesses. Based in Buenos Aires.",
  url: "https://lucasachaval.com/",
  email: "achaval.lucas@gmail.com",
  github: "https://github.com/LucasACH",
  linkedin: "https://www.linkedin.com/in/lucas-achaval",
  shieldUrl: "https://shieldfinancial.com/",
  ogImage: "https://lucasachaval.com/og.png",
  ogAlt: "Lucas Achaval, software engineer. I build payment systems for dollars and stablecoins. Tech lead at Shield, where our platform has processed $700M+.",
};

// Oldest first, because each block's hash covers its parent's. The page shows them newest first.
// Build precomputes real keccak-256 hashes and pre-renders every block into HTML.
// `when` is printed instead of the date. The hash always covers `date`.
export const CHAIN = [
  {
    date: "2019-01",
    title: "3D design &\u00a0carbon fiber",
    tag: "genesis",
    txs: [
      "Out of a trilingual school: Spanish, English, German",
      "Designed hydrofoils and surfboards in Fusion 360",
      "The full cycle: custom CAD, molds, carbon-fiber layup, sales",
    ],
  },
  {
    date: "2020",
    when: "2020 to 2021",
    title: "First lines of code",
    txs: [
      "A Python course. I could code all day, and knew this was it",
      "A Dart app so my mom could listen to German radio",
      "While studying CS at UBA, a home server on a Raspberry Pi",
    ],
  },
  {
    date: "2022-10",
    when: "Oct 2022 to May 2024",
    title: "Blockchain developer",
    txs: [
      "Freelance: on-chain automation and scripts, in production",
      "DeFi from the contract side: swaps, bridges, liquidity, gas",
      "An algorithmic trading system, from scratch",
    ],
  },
  {
    date: "2023-08",
    when: "Since Aug 2023",
    title: "Data Science, UNSAM",
    txs: [
      "Statistics, machine learning and software",
      "Studying alongside full-time work",
      "Bachelor’s expected 2027",
    ],
  },
  {
    date: "now",
    when: "Joined Jun 2024",
    title: "Tech lead at Shield",
    tag: "head",
    txs: [
      "Lead engineering for fiat and stablecoin payments",
      "Work with the founders on technical direction",
      "Built internal tools that support compliance reviews",
    ],
  },
];

// Now · Shield. One panel per stop; the stage shows the same step.
// `big` is the one number on the site set at poster size. `h` stays the full heading for screen readers.
// `cv` replaces heading and prose in the printed CV, where they sit on one line.
export const SHIELD = [
  {
    step: "$150M+",
    num: '00 <span class="d">Starting out</span>',
    h: "$150M+ in 2025.",
    p: "With its banking partners, Shield gives importers, exporters and wholesalers US&nbsp;business accounts and international payments. I joined in 2024 and, working with the founders, led the engineering of its stablecoin payments system.",
    cv: "Working with the founders, led the engineering of the stablecoin payments system. Shield processed $150M+ in 2025, its first full year.",
  },
  {
    step: "$700M+",
    num: '01 <span class="d">Scaling up</span>',
    h: "$700M+ processed.",
    big: "$700M+",
    p: "Processed across 120+&nbsp;countries. Together with our engineers, I led the work to scale the platform.",
    cv: "Led the technical work to scale the platform as it grew to $700M+ processed across 120+ countries.",
  },
  {
    step: "AI agents",
    num: '02 <span class="d">Now</span>',
    h: "We build with AI agents.",
    p: "I set up how our engineers work with them. Each task runs in its own environment, changes are tested, and an engineer reviews them before they ship.",
    cv: "Set up how our engineers work with AI agents. Each task runs in its own environment, changes are tested, and an engineer reviews them before they ship.",
  },
];

// Mempool interests: [title, description, gas]
export const POOL = [
  ["Stablecoin payments", "Dollars that can move across borders at any hour.", 21000],
  ["Ethereum & Layer 2s", "Where most of my on-chain work has lived.", 46000],
  ["DeFi protocols", "Swaps, bridges and liquidity: what I automated as a freelancer.", 88000],
  ["Agentic development", "Shipping software with Claude\u00a0Code and Codex.", 64000],
  ["Data science", "The degree I’m finishing at UNSAM.", 38000],
  ["Tech, in general", "I try new tools early and keep the ones that last.", 52000],
];

export const MARQUEE = [
  "TypeScript",
  "Stablecoins",
  "Python",
  "AI agents",
  "Solidity",
  "Payments",
  "PostgreSQL",
  "Data science",
  "Node.js",
  "DeFi",
  "React",
  "Docker",
  "Ethereum",
  "Next.js",
];
