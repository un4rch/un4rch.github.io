// Single source for the website and the CV: `npm run build` renders both, PDFs included.
export type Lang = "en" | "es";
export type L10n = Record<Lang, string>;

const same = (text: string): L10n => ({ en: text, es: text });

export const contact = {
  name: "Unai Elorriaga Aramburu",
  email: "uelorriaga001@gmail.com",
  linkedin: "https://linkedin.com/in/uelorriaga001",
  github: "https://github.com/un4rch",
  site: "https://un4rch.github.io",
};

export const cvPath = (lang: Lang): string => `/cv/unai-elorriaga-cv-${lang}.pdf`;

export const headline: L10n = { en: "Quantitative Finance", es: "Finanzas cuantitativas" };

export const summary: L10n = {
  en: "Computer engineer in the Public Markets Front Office at LABORAL Kutxa. Before that, I took financial AI models into production at the same bank and researched AI security at Ikerlan.",
  es: "Ingeniero informático en el Front Office de Mercados Públicos de LABORAL Kutxa. Antes llevé modelos de IA financiera a producción en la misma entidad e investigué seguridad de la IA en Ikerlan.",
};

/**
 * Who I am, for the website; the jobs are in `experience`. Each paragraph lights up with the scroll
 * along with its stream of the stage, and the last one as the three meet (`about` in the beats of
 * journey.ts). The text between asterisks keeps the colour of its `tone`.
 */
export const bio: { tone: "engineering" | "ai" | "markets" | "quant"; text: L10n }[] = [
  {
    tone: "engineering",
    text: {
      en: "I’m a *computer engineer*: I break problems down, automate what repeats and build systems that hold up in production.",
      es: "Soy *ingeniero informático*: descompongo problemas, automatizo lo que se repite y construyo sistemas que aguantan en producción.",
    },
  },
  {
    tone: "ai",
    text: {
      en: "My passion is *AI and data analysis*: finding the signal in the noise, and understanding when and why a model fails.",
      es: "Me apasionan *la IA y el análisis de datos*: encontrar la señal entre el ruido y entender cuándo y por qué falla un modelo.",
    },
  },
  {
    tone: "markets",
    text: {
      en: "And I’m drawn to *the markets*, where data is plentiful, certainty is scarce and every decision carries a risk to measure.",
      es: "Y me atraen *los mercados*, donde sobran los datos, faltan las certezas y cada decisión tiene un riesgo que medir.",
    },
  },
  {
    tone: "quant",
    text: {
      en: "It all converges in *quantitative finance*: turning an investment idea into a strategy that can be put to the test.",
      es: "Todo converge en las *finanzas cuantitativas*: convertir una idea de inversión en una estrategia que se pueda poner a prueba.",
    },
  },
];

/** Where the streams meet. */
export const convergence: L10n = { en: "Quantitative Finance", es: "Finanzas Cuantitativas" };

/** Same order as the streams in journey.ts. */
export const streams: { year: number; label: L10n }[] = [
  { year: 2019, label: { en: "Engineering", es: "Ingeniería" } },
  { year: 2024, label: { en: "AI", es: "IA" } },
  { year: 2025, label: { en: "Markets", es: "Mercados" } },
];

interface Org {
  name: L10n;
  logo?: { src: string; className: string };
  /** The logo already spells the name, so the text is only its alternative. */
  wordmark?: boolean;
}

export interface Entry {
  dates: L10n;
  title: L10n;
  orgs: Org[];
  desc?: L10n;
  state?: "now" | "soon";
  /** Colour of its bar in Path: cold for technology, warm for markets. */
  tone: "tech" | "both" | "markets";
}

const kutxa: Org = {
  name: same("LABORAL Kutxa"),
  logo: { src: "/icons/laboral-kutxa.png", className: "org-kutxa" },
  wordmark: true,
};
const morganStanley: Org = {
  name: same("Morgan Stanley"),
  logo: { src: "/icons/morgan-stanley.svg", className: "org-ms" },
  wordmark: true,
};
const afi: Org = {
  name: same("Afi"),
  logo: { src: "/icons/afi.svg", className: "org-afi" },
  wordmark: true,
};
const ikerlan: Org = {
  name: same("Ikerlan"),
  logo: { src: "/icons/ikerlan-wordmark.png", className: "org-ikerlan" },
  wordmark: true,
};

export const experience: Entry[] = [
  {
    tone: "markets",
    dates: { en: "04/2026 – present", es: "04/2026 – actualidad" },
    title: { en: "Public Markets Front Office", es: "Front Office de Mercados Públicos" },
    orgs: [kutxa],
    desc: {
      en: "Discretionary portfolio management, asset allocation, and quantitative research for strategy development and market analysis.",
      es: "Gestión discrecional de carteras, asset allocation y quantitative research para desarrollar estrategias y analizar el mercado.",
    },
    state: "now",
  },
  {
    tone: "both",
    dates: same("09/2025 – 03/2026"),
    title: { en: "MLOps Engineer for financial AI models", es: "MLOps Engineer para modelos de IA financiera" },
    orgs: [kutxa],
    desc: {
      en: "Internship and master’s thesis. Corporate bond and asset allocation models in production.",
      es: "Prácticas y TFM. Modelos de renta fija privada y asset allocation en producción.",
    },
  },
  {
    tone: "tech",
    dates: same("10/2024 – 07/2025"),
    title: { en: "Prompt injections against LLMs", es: "Prompt injections contra LLM" },
    orgs: [ikerlan],
    desc: {
      en: "Research internship on language model security.",
      es: "Prácticas de investigación en seguridad de modelos de lenguaje.",
    },
  },
  {
    tone: "tech",
    dates: same("02/2024 – 07/2024"),
    title: {
      en: "Adversarial examples against Openpilot in CARLA",
      es: "Ejemplos adversarios contra Openpilot en CARLA",
    },
    orgs: [ikerlan],
    desc: {
      en: "Internship and bachelor’s thesis on autonomous driving security.",
      es: "Prácticas de grado y TFG sobre seguridad en conducción autónoma.",
    },
  },
];

export const education: Entry[] = [
  {
    tone: "markets",
    dates: { en: "Coming soon", es: "Próximamente" },
    title: { en: "CFA® Program", es: "Programa CFA®" },
    orgs: [
      {
        name: same("CFA Institute"),
        logo: { src: "/icons/cfa.svg", className: "org-cfa" },
        wordmark: true,
      },
    ],
    state: "soon",
  },
  {
    tone: "markets",
    dates: same("12/2026"),
    title: { en: "MiFID II training", es: "Formación MiFID II" },
    orgs: [kutxa, morganStanley],
  },
  {
    tone: "markets",
    dates: same("10/2026"),
    title: { en: "Asset Allocation training", es: "Formación en Asset Allocation" },
    orgs: [morganStanley, afi],
  },
  {
    tone: "markets",
    dates: same("05/2026 – 07/2026"),
    title: { en: "Bank accounting training (42\u00a0h)", es: "Formación en contabilidad bancaria (42\u00a0h)" },
    orgs: [kutxa],
  },
  {
    tone: "tech",
    dates: same("09/2024 – 03/2026"),
    title: {
      en: "Master in Data Analysis, Cybersecurity and Cloud Computing",
      es: "Máster en Análisis de Datos, Ciberseguridad y Computación en la Nube",
    },
    orgs: [
      {
        name: same("Mondragon Unibertsitatea"),
        logo: { src: "/icons/mondragon.png", className: "org-mu" },
        wordmark: true,
      },
    ],
  },
  {
    tone: "tech",
    dates: same("09/2019 – 06/2024"),
    title: {
      en: "BSc in Computer Engineering, Management and Information Systems",
      es: "Grado en Ingeniería Informática de Gestión y Sistemas de Información",
    },
    orgs: [
      {
        name: { en: "University of the Basque Country", es: "Universidad del País Vasco" },
        logo: { src: "/icons/upv-ehu.svg", className: "org-ehu" },
      },
    ],
  },
];

/** `cefr`: steps filled on the A1–C2 scale (C1.1 is halfway through C1). */
export const languages: { name: L10n; level: L10n; cefr: number }[] = [
  { name: { en: "Basque", es: "Euskera" }, level: { en: "native", es: "nativo" }, cefr: 6 },
  { name: { en: "Spanish", es: "Castellano" }, level: { en: "native", es: "nativo" }, cefr: 6 },
  { name: { en: "English", es: "Inglés" }, level: same("C1.1"), cefr: 4.5 },
];

export interface Project {
  tag: L10n;
  /** Short form, for the signs of the tools. */
  short: L10n;
  stack: string[];
  href: string;
  link: L10n;
  title: L10n;
  problem: L10n;
  method: L10n;
  result: L10n;
}

export const projects: Project[] = [
  {
    tag: { en: "Master’s thesis", es: "TFM" },
    short: { en: "MSc thesis", es: "TFM" },
    stack: ["Python", "Azure ML", "MLflow", "Teradata"],
    href: "https://presentacion-tfm.vercel.app/",
    link: { en: "View presentation", es: "Ver presentación" },
    title: { en: "MLOps for financial AI models", es: "MLOps para modelos de IA financiera" },
    problem: {
      en: "Financial models ran ad hoc, with little reuse or traceability",
      es: "Los modelos se ejecutaban ad hoc, con poca reutilización y trazabilidad",
    },
    method: {
      en: "Reusable MLOps template, validated on two models at LABORAL Kutxa",
      es: "Plantilla MLOps reutilizable, validada con dos modelos en LABORAL Kutxa",
    },
    result: {
      en: "Both in production. The first took 4 months, the second 3 weeks",
      es: "Ambos en producción. El primero costó 4 meses y el segundo, 3 semanas",
    },
  },
  {
    tag: { en: "Bachelor’s thesis", es: "TFG" },
    short: { en: "BSc thesis", es: "TFG" },
    stack: ["Python", "PyTorch", "ONNX", "CARLA"],
    href: "https://github.com/un4rch/openpilot_AdvExamples",
    link: { en: "View code", es: "Ver código" },
    title: { en: "Adversarial attacks on Openpilot", es: "Ataques adversarios contra Openpilot" },
    problem: {
      en: "Can a patch on the back of a truck hide it from a driving assistant?",
      es: "¿Puede un parche en la trasera de un camión ocultarlo a un asistente de conducción?",
    },
    method: {
      en: "White-box and black-box attacks, with the CARLA simulator",
      es: "Ataques de caja blanca y caja negra, con el simulador CARLA",
    },
    result: {
      en: "Open methodology and code for two versions of its driving model",
      es: "Metodología y código abiertos para dos versiones de su modelo",
    },
  },
];

/** Same order as PEAKS in stage/terrain.ts. */
export const skills: {
  id: string;
  area: L10n;
  text: L10n;
  /** Jobs and projects of this page where it was put to use; `project` opens that one in Projects. */
  where: { title: L10n; href: string; project?: number }[];
}[] = [
  {
    id: "finance",
    where: [{ title: experience[0].title, href: "#path" }],
    area: { en: "Finance", es: "Finanzas" },
    text: {
      en: "Discretionary portfolio management, asset allocation, quantitative research, stock picking, technical, fundamental and macro analysis, risk management",
      es: "Gestión discrecional de carteras, asset allocation, quantitative research, stock picking, análisis técnico, fundamental y macroeconómico, gestión del riesgo",
    },
  },
  {
    id: "ai",
    where: [
      { title: projects[0].title, href: "#projects", project: 0 },
      { title: projects[1].title, href: "#projects", project: 1 },
      { title: experience[2].title, href: "#path" },
    ],
    area: { en: "Artificial Intelligence", es: "Inteligencia Artificial" },
    text: {
      en: "Agentic coding, machine learning and deep learning models, MLOps, LLM security, adversarial attacks",
      es: "Agentic coding, modelos de machine learning y deep learning, MLOps, seguridad de LLM, ataques adversarios",
    },
  },
  {
    id: "engineering",
    where: [{ title: projects[0].title, href: "#projects", project: 0 }],
    area: { en: "Engineering", es: "Ingeniería" },
    text: {
      en: "Programming, software architecture, data pipelines, CI/CD, cloud, model governance",
      es: "Programación, arquitectura de software, pipelines de datos, CI/CD, cloud, gobernanza de modelos",
    },
  },
  {
    id: "maths",
    where: [],
    area: { en: "Mathematics", es: "Matemáticas" },
    text: {
      en: "Probability, statistics, regression and time series, optimisation",
      es: "Probabilidad, estadística, regresión y series temporales, optimización",
    },
  },
];

/** `area`: id of the skill it belongs to. */
export const stack: { name: string; icon: string; area: string }[] = [
  { name: "Bloomberg", icon: "bloomberg", area: "finance" },
  { name: "Python", icon: "python", area: "engineering" },
  { name: "SQL", icon: "database", area: "engineering" },
  { name: "PyTorch", icon: "pytorch", area: "ai" },
  { name: "scikit-learn", icon: "scikit-learn", area: "ai" },
  { name: "XGBoost", icon: "xgboost", area: "ai" },
  { name: "ONNX", icon: "onnx", area: "ai" },
  { name: "Azure ML", icon: "azure-ml", area: "ai" },
  { name: "Azure DevOps", icon: "azure-devops", area: "engineering" },
  { name: "MLflow", icon: "mlflow", area: "ai" },
  { name: "Teradata", icon: "teradata", area: "engineering" },
  { name: "Git", icon: "git", area: "engineering" },
];
