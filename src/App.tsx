import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type ReactNode
} from "react";

import questionsFile from "./data/questions.generated.json";
import studyFile from "./data/study.generated.json";
import { FORMULA_SHEETS, type FormulaSheetId } from "./data/formula-sheets";
import { createBackup, parseBackup, type WrongEntry } from "./lib/backup";
import type {
  ContentBlock,
  FillItem,
  PptReference,
  QuestionBank,
  ShortItem,
  StudyContent
} from "./lib/content";
import { gradeAnswer, type Question, type QuestionType } from "./lib/grading";
import { takeQuestions } from "./lib/random";
import type { ActiveSession, QuizRepository } from "./lib/storage";

const DEFAULT_BANK = questionsFile as unknown as QuestionBank;
const DEFAULT_STUDY = studyFile as unknown as StudyContent;

interface AppProps {
  repository: QuizRepository;
  questionBank?: Question[];
  studyContent?: StudyContent;
  seedFactory?: () => number;
}

type ViewName = "home" | "objective" | "practice" | "results" | "wrongbook" | "fills" | "shorts" | "formulas" | "bank";

interface Feedback {
  selected: string[];
  correct: boolean;
  nextSession: ActiveSession;
}

interface RoundResult {
  total: number;
  correct: number;
  wrongIds: string[];
  sourceId: string;
}

const TYPE_LABELS: Record<QuestionType, string> = {
  single: "单选题",
  multiple: "多选题",
  judgment: "判断题"
};

function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    back: <path d="M19 12H5m5 5-5-5 5-5" />,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    book: <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Zm0 0V19M8 7h8M8 11h6" />,
    sigma: <path d="M18 5H5l7 7-7 7h13M16 5v3m0 8v3" />,
    quiz: <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h4" />,
    pen: <path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Zm10-12 3 3" />,
    medal: <path d="M8 3h8l-2 6h-4L8 3Zm4 6a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Zm0 2.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3 1-2Z" />,
    upload: <path d="M12 16V4m0 0L7 9m5-5 5 5M5 20h14" />,
    download: <path d="M12 4v12m0 0 5-5m-5 5-5-5M5 20h14" />,
    trash: <path d="M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5" />
  };
  return (
    <svg
      aria-hidden="true"
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function PptEvidence({ refs }: { refs?: PptReference[] }) {
  if (!refs || refs.length === 0) return null;
  return (
    <section className="ppt-evidence" aria-label="PPT依据">
      <h3>
        <Icon name="book" size={18} /> PPT依据
      </h3>
      <div className="ppt-refs">
        {refs.map((ref) => (
          <details key={`${ref.chapterId}-${ref.page}`} className="ppt-ref">
            <summary>
              <strong>{ref.chapterTitle} 第{ref.page}页</strong>
              <span>
                {ref.section} · {ref.slideTitle}
              </span>
            </summary>
            <p>
              {ref.visual ? "图示核对：" : "关键证据："}
              {ref.evidence}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

function SourceFilters({
  value,
  onChange,
  sources
}: {
  value: string;
  onChange: (value: string) => void;
  sources: { id: string; shortTitle: string }[];
}) {
  return (
    <div className="filter-row" aria-label="来源筛选">
      <button
        type="button"
        className={`filter-chip ${value === "all" ? "active" : ""}`}
        aria-pressed={value === "all"}
        onClick={() => onChange("all")}
      >
        全部来源
      </button>
      {sources.map((source) => (
        <button
          type="button"
          key={source.id}
          className={`filter-chip ${value === source.id ? "active" : ""}`}
          aria-pressed={value === source.id}
          onClick={() => onChange(source.id)}
        >
          {source.shortTitle}
        </button>
      ))}
    </div>
  );
}

function ContentBlockView({ block }: { block: ContentBlock }) {
  if (block.type === "formula") {
    return <div className="formula" dangerouslySetInnerHTML={{ __html: block.html }} />;
  }
  if (block.type === "table") {
    return (
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {block.headers.map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={`${rowIndex}-${row.join("-")}`}>
                {row.map((cell, cellIndex) => (
                  <td key={`${rowIndex}-${cellIndex}`}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="reference-paragraph">
      {"label" in block && block.label ? <strong className="block-label">{block.label}</strong> : null}
      <mark>{block.text}</mark>
    </div>
  );
}

function ObjectiveBankReader({
  questions,
  sources,
  onBack
}: {
  questions: Question[];
  sources: StudyContent["sources"];
  onBack: () => void;
}) {
  const [query, setQuery] = useState("");
  const [sourceId, setSourceId] = useState("all");
  const [type, setType] = useState<"all" | QuestionType>("all");
  const keyword = query.trim().toLowerCase();
  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const visible = questions.filter((question) => {
    if (sourceId !== "all" && question.sourceId !== sourceId) return false;
    if (type !== "all" && question.type !== type) return false;
    if (!keyword) return true;
    const searchable = [
      question.stem,
      question.analysis,
      question.location,
      ...question.options.map((option) => option.text)
    ]
      .join(" ")
      .toLowerCase();
    return searchable.includes(keyword);
  });

  return (
    <div className="app-shell study-shell theme-bank">
      <header className="topbar">
        <button type="button" className="text-button" onClick={onBack}>
          <Icon name="back" /> 返回
        </button>
        <span className="topbar-title">客观题答案对照</span>
        <button type="button" className="brand-mini button-plain" onClick={onBack}>
          <span className="brand-mark small">继</span>
          <span className="desktop-only">继电保护刷题</span>
        </button>
      </header>
      <main className="page">
        <section className="page-intro">
          <p className="eyebrow">只读题库 · 不记分 · 不写入错题本</p>
          <h1>客观题答案对照</h1>
          <p>直接查看全部客观题的正确答案、解析与课堂PPT依据。需要检测掌握程度时，请返回客观题闯关。</p>
        </section>
        <div className="reader-tools bank-tools">
          <label className="search-box">
            <span className="sr-only">搜索客观题</span>
            <input
              type="search"
              aria-label="搜索客观题"
              placeholder="搜索题干、选项或解析"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <SourceFilters
            value={sourceId}
            onChange={setSourceId}
            sources={sources.filter((source) => questionBankCount(questions, source.id) > 0)}
          />
          <div className="type-filter" aria-label="题型筛选">
            {(
              [
                ["all", "全部题型"],
                ["single", "单选题"],
                ["multiple", "多选题"],
                ["judgment", "判断题"]
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={`filter-chip ${type === value ? "active" : ""}`}
                aria-pressed={type === value}
                onClick={() => setType(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="result-count">{`显示 ${visible.length} / ${questions.length} 题`}</p>
        </div>
        <section className="reader-list" aria-label="客观题答案列表">
          {visible.map((question) => {
            const source = sourceMap.get(question.sourceId)!;
            const correctText = question.correctKeys
              .map((key) => `${key} ${question.options.find((option) => option.key === key)?.text ?? ""}`)
              .join("；");
            return (
              <article
                key={question.id}
                className="study-card bank-card"
                aria-label={`${source.title} 第 ${question.originalNo} 题`}
              >
                <header className="card-meta">
                  <span className="type-badge">{TYPE_LABELS[question.type]}</span>
                  <span>{source.title}</span>
                  <span>第 {question.originalNo} 题</span>
                </header>
                <h2 className="study-prompt">{question.stem}</h2>
                <div className="bank-options">
                  {question.options.map((option) => {
                    const correct = question.correctKeys.includes(option.key);
                    return (
                      <div key={option.key} className={`bank-option ${correct ? "correct" : ""}`}>
                        <span className="option-key">{option.key}</span>
                        <span>{option.text}</span>
                        {correct ? <span className="bank-correct-mark">✓ 正确选项</span> : null}
                      </div>
                    );
                  })}
                </div>
                <div className="correct-answer bank-answer">
                  <span>正确答案</span>
                  <strong>{correctText}</strong>
                </div>
                <div className="analysis-box bank-analysis">
                  <span>答案解析</span>
                  <p>{question.analysis}</p>
                  <small>考点：{question.location}</small>
                </div>
                <PptEvidence refs={question.pptRefs} />
              </article>
            );
          })}
          {visible.length === 0 ? (
            <div className="empty-state">
              <Icon name="book" size={34} />
              <h2>没有找到相关题目</h2>
              <p>换一个关键词，或调整来源与题型筛选。</p>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function questionBankCount(questions: Question[], sourceId: string): number {
  return questions.filter((question) => question.sourceId === sourceId).length;
}

function FormulaCheatsheet({ onBack }: { onBack: () => void }) {
  const [filter, setFilter] = useState<"all" | FormulaSheetId>("all");
  const visible = FORMULA_SHEETS.filter((sheet) => filter === "all" || sheet.id === filter);
  const filters: { id: "all" | FormulaSheetId; label: string }[] = [
    { id: "all", label: "全部公式" },
    { id: "q20", label: "第20题 电流保护" },
    { id: "q21", label: "第21题 距离保护" }
  ];

  return (
    <div className="app-shell study-shell theme-formula">
      <header className="topbar">
        <button type="button" className="text-button" onClick={onBack}>
          <Icon name="back" /> 返回首页
        </button>
        <span className="topbar-title">公式速记</span>
        <div className="brand-mini">
          <span className="brand-mark small">继</span>
          <span>继电保护刷题</span>
        </div>
      </header>
      <main className="page">
        <section className="page-intro">
          <p className="eyebrow">速记模式 · 第20题与第21题分开看</p>
          <h1>公式速记</h1>
          <p>先背公式，再看适用条件、本题代入和易错点。两组可同时浏览，也可单独记忆其中一题。</p>
        </section>

        <div className="formula-toolbar">
          <div className="formula-filter-row" role="group" aria-label="公式分组">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`filter-chip ${filter === item.id ? "active" : ""}`}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="formula-count" aria-live="polite">
            显示 {visible.length} / {FORMULA_SHEETS.length} 组公式
          </p>
        </div>

        <section className="formula-sheets" aria-label="公式速记列表">
          {visible.map((sheet) => (
            <article
              key={sheet.id}
              className={`formula-sheet tone-${sheet.tone}`}
              aria-labelledby={`formula-sheet-${sheet.id}`}
            >
              <header className="formula-sheet-header">
                <div className="formula-sheet-title">
                  <span className="type-badge">{sheet.badge}</span>
                  <h2 id={`formula-sheet-${sheet.id}`}>{sheet.title}</h2>
                </div>
                <p className="formula-sheet-subtitle">{sheet.subtitle}</p>
                <div className="formula-sheet-meta">
                  <span className="formula-mnemonic">口诀　{sheet.mnemonic}</span>
                  <span className="formula-ppt">{sheet.pptPages}</span>
                </div>
              </header>

              {sheet.sections.map((section, sectionIndex) => (
                <section
                  key={section.id}
                  className="formula-section"
                  aria-labelledby={`formula-section-${section.id}`}
                >
                  <div className="formula-section-heading">
                    <span>{String(sectionIndex + 1).padStart(2, "0")}</span>
                    <h3 id={`formula-section-${section.id}`}>{section.title}</h3>
                  </div>
                  <div className="formula-grid">
                    {section.items.map((item, itemIndex) => (
                      <div key={item.id} className="formula-item">
                        <header className="formula-item-header">
                          <span className="formula-item-index">
                            {sectionIndex + 1}.{itemIndex + 1}
                          </span>
                          <h4>{item.label}</h4>
                          {item.tag ? <span className="formula-tag">{item.tag}</span> : null}
                        </header>
                        <div
                          className="formula-expression"
                          dangerouslySetInnerHTML={{ __html: item.expression }}
                        />
                        <p className="formula-note">{item.note}</p>
                        {item.example ? (
                          <p className="formula-example">
                            <strong>本题</strong>
                            <span dangerouslySetInnerHTML={{ __html: item.example }} />
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ))}

              <footer className="formula-exam-tip">
                <strong>考场提示</strong>
                <span>{sheet.examTip}</span>
              </footer>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}

function StudyReader({
  mode,
  items,
  sources,
  onBack
}: {
  mode: "fill" | "short";
  items: (FillItem | ShortItem)[];
  sources: StudyContent["sources"];
  onBack: () => void;
}) {
  const [query, setQuery] = useState("");
  const [sourceId, setSourceId] = useState("all");
  const isFill = mode === "fill";
  const heading = isFill ? "填空题识记" : "简答题背诵";
  const searchLabel = isFill ? "搜索填空题" : "搜索简答题";
  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const keyword = query.trim().toLowerCase();
  const visible = items.filter((item) => {
    if (sourceId !== "all" && item.sourceId !== sourceId) return false;
    if (!keyword) return true;
    const answerText =
      item.module === "fill"
        ? item.answers.join(" ") + " " + item.analysis
        : item.answerBlocks
            .map((block) => ("text" in block ? block.text : block.type === "table" ? block.rows.flat().join(" ") : ""))
            .join(" ");
    return (item.prompt + " " + answerText).toLowerCase().includes(keyword);
  });

  return (
    <div className={`app-shell study-shell ${isFill ? "theme-amber" : "theme-violet"}`}>
      <header className="topbar">
        <button type="button" className="text-button" onClick={onBack}>
          <Icon name="back" /> 返回首页
        </button>
        <div className="brand-mini">
          <span className="brand-mark small">继</span>
          <span>继电保护刷题</span>
        </div>
      </header>
      <main className="page">
        <section className="page-intro">
          <p className="eyebrow">{isFill ? "识记模式 · 答案直接可见" : "背诵模式 · 参考答案直接可见"}</p>
          <h1>{heading}</h1>
          <p>
            {isFill
              ? "答案已放回原题空位并用暖黄色高亮。先读完整句子，再按需展开解析。"
              : "先阅读题干并口头组织答案，再对照高亮的标准答案。"}
          </p>
        </section>

        <div className="reader-tools">
          <label className="search-box">
            <span className="sr-only">{searchLabel}</span>
            <input
              type="search"
              aria-label={searchLabel}
              placeholder={isFill ? "搜索题干、答案或解析" : "搜索题干或参考答案"}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <SourceFilters
            value={sourceId}
            onChange={setSourceId}
            sources={sources.filter((source) => (isFill ? source.counts.fill : source.counts.short) > 0)}
          />
          <p className="result-count" aria-live="polite">
            显示 {visible.length} / {items.length} 题
          </p>
        </div>

        <section className="reader-list" aria-label={heading + "列表"}>
          {visible.map((item) => {
            const source = sourceMap.get(item.sourceId)!;
            return (
              <article
                key={item.id}
                className="study-card"
                aria-label={`${source.title} 第 ${item.originalNo} 题`}
              >
                <header className="card-meta">
                  <span className="type-badge">{isFill ? "填空" : "简答"}</span>
                  <span>{source.title}</span>
                  <span>第 {item.originalNo} 题</span>
                </header>
                <h2 className="study-prompt">{item.prompt}</h2>
                {item.module === "fill" ? (
                  <>
                    <p className="fill-answer">
                      {item.promptParts.map((part, index) => (
                        <span key={`${item.id}-${index}`}>
                          {part}
                          {index < item.answers.length ? <mark>{item.answers[index]}</mark> : null}
                        </span>
                      ))}
                    </p>
                    <details className="analysis-details">
                      <summary>
                        <span>查看解析</span>
                        <span className="chevron">⌄</span>
                      </summary>
                      <div className="details-body">
                        <p>{item.analysis}</p>
                        <p className="location">考点：{item.location}</p>
                        <PptEvidence refs={item.pptRefs} />
                      </div>
                    </details>
                  </>
                ) : (
                  <>
                    <div className="reference-answer" aria-label="参考答案">
                      {item.answerBlocks.map((block, index) => (
                        <ContentBlockView key={`${item.id}-answer-${index}`} block={block} />
                      ))}
                    </div>
                    <PptEvidence refs={item.pptRefs} />
                    {item.detailBlocks.length > 0 ? (
                      <details className="analysis-details">
                        <summary>
                          <span>失分提醒与补充</span>
                          <span className="chevron">⌄</span>
                        </summary>
                        <div className="details-body">
                          {item.detailBlocks.map((block, index) =>
                            block.type === "paragraph" ? (
                              <p key={`${item.id}-detail-${index}`}>{block.text}</p>
                            ) : (
                              <ContentBlockView key={`${item.id}-detail-${index}`} block={block} />
                            )
                          )}
                        </div>
                      </details>
                    ) : null}
                  </>
                )}
              </article>
            );
          })}
          {visible.length === 0 ? (
            <div className="empty-state">
              <Icon name="book" size={34} />
              <h2>没有找到相关内容</h2>
              <p>换一个关键词或选择“全部来源”。</p>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

export default function App({
  repository,
  questionBank = DEFAULT_BANK.questions,
  studyContent = DEFAULT_STUDY,
  seedFactory = () => Math.floor(Math.random() * 0x7fffffff)
}: AppProps) {
  const sources = DEFAULT_BANK.sources;
  const [view, setView] = useState<ViewName>("home");
  const [loaded, setLoaded] = useState(false);
  const [wrongEntries, setWrongEntries] = useState<WrongEntry[]>([]);
  const [savedSession, setSavedSession] = useState<ActiveSession>();
  const [runtimeSession, setRuntimeSession] = useState<ActiveSession>();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [locked, setLocked] = useState(false);
  const [roundResult, setRoundResult] = useState<RoundResult>();
  const [toast, setToast] = useState("");
  const [wrongSort, setWrongSort] = useState<"count" | "recent">("count");
  const [wrongFilter, setWrongFilter] = useState<"pending" | "mastered" | "all">("pending");
  const importRef = useRef<HTMLInputElement>(null);

  const questionById = useMemo(() => new Map(questionBank.map((question) => [question.id, question])), [questionBank]);

  const refreshWrong = useCallback(async () => {
    setWrongEntries(await repository.getAllWrong());
  }, [repository]);

  useEffect(() => {
    let active = true;
    Promise.all([repository.getAllWrong(), repository.getActiveSession()]).then(([entries, session]) => {
      if (!active) return;
      setWrongEntries(entries);
      setSavedSession(session);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [repository]);

  const pendingWrong = wrongEntries.filter((entry) => !entry.mastered);
  const totalMistakes = wrongEntries.reduce((sum, entry) => sum + entry.wrongCount, 0);
  const counts = useMemo(
    () => ({
      single: questionBank.filter((question) => question.type === "single").length,
      multiple: questionBank.filter((question) => question.type === "multiple").length,
      judgment: questionBank.filter((question) => question.type === "judgment").length
    }),
    [questionBank]
  );

  const goForward = useCallback(
    (nextSession: ActiveSession) => {
      if (nextSession.currentIndex >= nextSession.questionIds.length) {
        setRoundResult({
          total: nextSession.questionIds.length,
          correct: nextSession.correctCount,
          wrongIds: nextSession.wrongIds,
          sourceId: nextSession.sourceId
        });
        setRuntimeSession(undefined);
        setFeedback(null);
        setSelectedKeys([]);
        setView("results");
        return;
      }
      setRuntimeSession(nextSession);
      setFeedback(null);
      setSelectedKeys([]);
    },
    []
  );

  const persistSession = async (nextSession: ActiveSession, final: boolean) => {
    await repository.saveActiveSession(final ? null : nextSession);
    setSavedSession(final ? undefined : nextSession);
  };

  const startSession = async (sourceId: string, requested: number) => {
    const pool = sourceId === "all" ? questionBank : questionBank.filter((question) => question.sourceId === sourceId);
    const seed = seedFactory();
    const ordered = takeQuestions(pool, requested, seed);
    if (ordered.length === 0) return;
    const session: ActiveSession = {
      id: crypto.randomUUID?.() ?? `session-${Date.now()}`,
      sourceId,
      seed,
      questionIds: ordered.map((question) => question.id),
      currentIndex: 0,
      correctCount: 0,
      wrongIds: [],
      startedAt: new Date().toISOString()
    };
    await repository.saveActiveSession(session);
    setSavedSession(session);
    setRuntimeSession(session);
    setFeedback(null);
    setSelectedKeys([]);
    setView("practice");
  };

  const startWrongReview = async (ids?: string[]) => {
    const questionIds = ids ?? pendingWrong
      .slice()
      .sort((a, b) => b.wrongCount - a.wrongCount || b.lastWrongAt.localeCompare(a.lastWrongAt))
      .map((entry) => entry.questionId)
      .filter((id) => questionById.has(id));
    if (questionIds.length === 0) return;
    const session: ActiveSession = {
      id: crypto.randomUUID?.() ?? `review-${Date.now()}`,
      sourceId: ids ? "round-review" : "wrongbook",
      seed: 0,
      questionIds,
      currentIndex: 0,
      correctCount: 0,
      wrongIds: [],
      startedAt: new Date().toISOString()
    };
    await repository.saveActiveSession(session);
    setSavedSession(session);
    setRuntimeSession(session);
    setFeedback(null);
    setSelectedKeys([]);
    setView("practice");
  };

  const continuePractice = () => {
    if (!savedSession) return;
    setRuntimeSession(savedSession);
    setFeedback(null);
    setSelectedKeys([]);
    setView("practice");
  };

  const submitAnswer = async (keys: string[]) => {
    if (!runtimeSession || feedback || locked) return;
    const currentQuestion = questionById.get(runtimeSession.questionIds[runtimeSession.currentIndex]);
    if (!currentQuestion || keys.length === 0) return;

    setLocked(true);
    try {
      const result = gradeAnswer(currentQuestion, keys);
      const nextIndex = runtimeSession.currentIndex + 1;
      const updated: ActiveSession = {
        ...runtimeSession,
        currentIndex: nextIndex,
        correctCount: runtimeSession.correctCount + (result.correct ? 1 : 0),
        wrongIds:
          !result.correct && !runtimeSession.wrongIds.includes(currentQuestion.id)
            ? [...runtimeSession.wrongIds, currentQuestion.id]
            : runtimeSession.wrongIds
      };
      if (!result.correct) {
        await repository.recordWrong(currentQuestion.id, result.normalizedSelected);
        await refreshWrong();
      }
      const final = nextIndex >= updated.questionIds.length;
      await persistSession(updated, final);
      setFeedback({ selected: result.normalizedSelected, correct: result.correct, nextSession: updated });
    } catch {
      setToast("学习记录暂时无法保存，请检查浏览器存储权限后重试。");
    } finally {
      setLocked(false);
    }
  };

  const selectOption = (key: string) => {
    if (feedback || locked) return;
    if (!runtimeSession) return;
    const current = questionById.get(runtimeSession.questionIds[runtimeSession.currentIndex]);
    if (!current) return;
    if (current.type === "multiple") {
      setSelectedKeys((currentSelection) =>
        currentSelection.includes(key)
          ? currentSelection.filter((item) => item !== key)
          : [...currentSelection, key].sort()
      );
    } else {
      void submitAnswer([key]);
    }
  };

  const closeToastLater = () => window.setTimeout(() => setToast(""), 4500);

  const removeWrong = async (questionId: string) => {
    if (!window.confirm("移除后该题的累计做错次数也会删除，确定移除吗？")) return;
    await repository.removeWrong(questionId);
    await refreshWrong();
  };

  const exportBackup = () => {
    const content = JSON.stringify(createBackup(wrongEntries), null, 2);
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `继电保护错题备份-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const backup = parseBackup(await file.text(), new Set(questionByKey(questionBank)));
      if (
        !window.confirm(
          `备份包含 ${backup.wrongEntries.length} 道错题，累计做错 ${backup.wrongEntries.reduce((sum, item) => sum + item.wrongCount, 0)} 次。将替换当前设备的错题记录，是否继续？`
        )
      ) {
        return;
      }
      await repository.replaceWrong(backup.wrongEntries);
      await refreshWrong();
      setToast("备份已恢复。");
      closeToastLater();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "备份文件无法读取。");
      closeToastLater();
    }
  };

  const navigate = (next: ViewName) => {
    setToast("");
    setView(next);
  };

  if (!loaded) {
    return (
      <div className="loading-screen">
        <span className="brand-mark">继</span>
        <p>正在加载学习记录…</p>
      </div>
    );
  }

  const header = (title: string, onBack: () => void = () => navigate("home")) => (
    <header className="topbar">
      <button type="button" className="text-button" onClick={onBack}>
        <Icon name="back" /> 返回
      </button>
      <span className="topbar-title">{title}</span>
      <button type="button" className="brand-mini button-plain" onClick={() => navigate("home")}>
        <span className="brand-mark small">继</span>
        <span className="desktop-only">继电保护刷题</span>
      </button>
    </header>
  );

  if (view === "fills") {
    return <StudyReader mode="fill" items={studyContent.fills} sources={studyContent.sources} onBack={() => navigate("home")} />;
  }
  if (view === "shorts") {
    return <StudyReader mode="short" items={studyContent.shorts} sources={studyContent.sources} onBack={() => navigate("home")} />;
  }
  if (view === "formulas") {
    return <FormulaCheatsheet onBack={() => navigate("home")} />;
  }
  if (view === "bank") {
    return <ObjectiveBankReader questions={questionBank} sources={sources} onBack={() => navigate("objective")} />;
  }

  if (view === "home") {
    return (
      <div className="app-shell theme-home">
        <header className="hero">
          <div className="hero-inner">
            <div className="brand">
              <span className="brand-mark">继</span>
              <div>
                <p className="eyebrow">离线学习 · 本机保存</p>
                <h1>继电保护刷题</h1>
              </div>
            </div>
            <p className="hero-subtitle">把易混判据练成直觉，把整定公式背成反应。</p>
          </div>
        </header>
        <main className="page home-page">
          {toast ? <div className="toast" role="status">{toast}</div> : null}
          {savedSession ? (
            <section className="continue-card" aria-label="未完成练习">
              <div>
                <span className="pill">上次练到一半</span>
                <h2>继续上次练习</h2>
                <p>
                  已答 {savedSession.currentIndex} / {savedSession.questionIds.length} 题 · 已完成部分已保存
                </p>
              </div>
              <button type="button" className="primary-button" onClick={continuePractice}>
                继续上次练习 <Icon name="arrow" />
              </button>
            </section>
          ) : null}

          <section className="module-grid" aria-label="学习模块">
            <button
              type="button"
              className="module-card objective-card"
              aria-label="进入客观题闯关"
              onClick={() => navigate("objective")}
            >
              <span className="module-icon"><Icon name="quiz" size={28} /></span>
              <span className="module-number">{questionBank.length}</span>
              <strong>客观题闯关</strong>
              <span className="module-meta">
                {counts.single} 单选 · {counts.multiple} 多选 · {counts.judgment} 判断
              </span>
              <span className="module-description">即时判题、答错精讲、累计错题次数</span>
              <span className="module-link">
                {pendingWrong.length > 0 ? `${pendingWrong.length} 道待巩固` : "开始练习"} <Icon name="arrow" size={18} />
              </span>
            </button>

            <button
              type="button"
              className="module-card fill-card"
              aria-label="进入填空题识记"
              onClick={() => navigate("fills")}
            >
              <span className="module-icon"><Icon name="pen" size={28} /></span>
              <span className="module-number">{studyContent.fills.length}</span>
              <strong>填空题识记</strong>
              <span className="module-meta">{studyContent.fills.reduce((sum, item) => sum + item.answers.length, 0)} 个空 · 答案原位高亮</span>
              <span className="module-description">直接阅读完整句子，按需展开解析</span>
              <span className="module-link">开始识记 <Icon name="arrow" size={18} /></span>
            </button>

            <button
              type="button"
              className="module-card short-card"
              aria-label="进入简答题背诵"
              onClick={() => navigate("shorts")}
            >
              <span className="module-icon"><Icon name="book" size={28} /></span>
              <span className="module-number">{studyContent.shorts.length}</span>
              <strong>简答题背诵</strong>
              <span className="module-meta">老师标准答案直接可见 · 核心答案高亮</span>
              <span className="module-description">先看题干尝试复述，再对照标准答案</span>
              <span className="module-link">开始背诵 <Icon name="arrow" size={18} /></span>
            </button>

            <button
              type="button"
              className="module-card formula-card"
              aria-label="进入公式速记"
              onClick={() => navigate("formulas")}
            >
              <span className="module-icon"><Icon name="sigma" size={28} /></span>
              <span className="module-number">{FORMULA_SHEETS.length}</span>
              <strong>公式速记</strong>
              <span className="module-meta">第20题 · 第21题分开背诵</span>
              <span className="module-description">电流保护与距离保护，整定、校验一步查</span>
              <span className="module-link">开始速记 <Icon name="arrow" size={18} /></span>
            </button>
          </section>

          {wrongEntries.length > 0 ? (
            <section className="home-stats" aria-label="错题概况">
              <div>
                <span>待巩固错题</span>
                <strong>{pendingWrong.length}</strong>
              </div>
              <div>
                <span>累计做错次数</span>
                <strong>{totalMistakes}</strong>
              </div>
              <button type="button" className="secondary-button" onClick={() => navigate("wrongbook")}>
                查看错题本 <Icon name="arrow" size={18} />
              </button>
            </section>
          ) : null}

          <footer className="home-footer">
            <span>题库与公式按期中第20、21题标准答案整理</span>
            <span>首次打开后可离线使用 · 记录只保存在本机</span>
          </footer>
        </main>
      </div>
    );
  }

  if (view === "objective") {
    const groups = [
      {
        id: "all",
        title: "全部题库",
        description: "五个来源随机混合",
        count: questionBank.length
      },
      ...sources
        .map((source) => ({
          id: source.id,
          title: source.title,
          description: source.description,
          count: questionBank.filter((question) => question.sourceId === source.id).length
        }))
        .filter((group) => group.count > 0)
    ];
    return (
      <div className="app-shell theme-objective">
        {header("客观题闯关")}
        <main className="page objective-page">
          {toast ? <div className="toast" role="status">{toast}</div> : null}
          <section className="page-intro split-intro">
            <div>
              <p className="eyebrow">即时反馈 · 手动继续</p>
              <h1>客观题闯关</h1>
              <p>每轮题目随机且不重复，选项保持原顺序。对错都会展示完整解析，阅读后由你点击进入下一题。</p>
            </div>
            <div className="objective-actions">
              <button type="button" className="bank-entry-button" onClick={() => navigate("bank")}>
                <Icon name="book" />
                <span>
                  <strong>答案对照</strong>
                  <small>直接查看全部189题的答案与解析</small>
                </span>
                <Icon name="arrow" size={18} />
              </button>
              <button type="button" className="wrongbook-button" onClick={() => navigate("wrongbook")}>
                <Icon name="medal" />
                <span>
                  <strong>错题本</strong>
                  <small>{pendingWrong.length} 道待巩固 · 累计做错 {totalMistakes} 次</small>
                </span>
                <Icon name="arrow" size={18} />
              </button>
            </div>
          </section>
          <section className="source-grid" aria-label="练习分组">
            {groups.map((group) => {
              const sizes =
                group.count >= 20
                  ? [10, 20, group.count]
                  : group.count >= 10
                    ? [10, group.count]
                    : [group.count];
              return (
                <article className="source-card" key={group.id}>
                  <div className="source-card-top">
                    <span className="source-monogram">{group.id === "all" ? "全" : group.title.slice(-2, -1) || "章"}</span>
                    <div>
                      <h2>{group.title}</h2>
                      <p>{group.description}</p>
                    </div>
                    <span className="source-count">{group.count} 题</span>
                  </div>
                  <div className="session-sizes">
                    {sizes.map((size) => (
                      <button
                        type="button"
                        key={size}
                        className={size === group.count ? "secondary-button" : "primary-button"}
                        aria-label={`${group.title}：${size === group.count ? "全部题目" : `随机${size}题`}`}
                        onClick={() => void startSession(group.id, size)}
                      >
                        {size === group.count ? `全部 ${size} 题` : `随机 ${size} 题`}
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </section>
        </main>
      </div>
    );
  }

  if (view === "practice" && runtimeSession) {
    const currentQuestion = questionById.get(runtimeSession.questionIds[runtimeSession.currentIndex]);
    if (!currentQuestion) {
      return <div className="empty-state"><h1>练习题不存在</h1><button className="primary-button" onClick={() => navigate("home")}>返回首页</button></div>;
    }
    const total = runtimeSession.questionIds.length;
    const currentIndex = runtimeSession.currentIndex;
    const source =
      runtimeSession.sourceId === "all"
        ? "全部题库"
        : runtimeSession.sourceId === "wrongbook"
          ? "错题重练"
          : runtimeSession.sourceId === "round-review"
            ? "本轮错题重练"
            : sources.find((item) => item.id === currentQuestion.sourceId)?.title ?? "专项练习";
    const progress = Math.round(((currentIndex + (feedback ? 1 : 0)) / total) * 100);
    const correctText = currentQuestion.correctKeys
      .map((key) => {
        const option = currentQuestion.options.find((item) => item.key === key);
        return `${key}${option?.text ? ` ${option.text}` : ""}`;
      })
      .join("；");
    const last = currentIndex + 1 === total;

    return (
      <div className={`app-shell theme-practice ${feedback ? (feedback.correct ? "state-correct" : "state-wrong") : ""}`}>
        <header className="practice-topbar">
          <button type="button" className="text-button" onClick={() => navigate("home")} disabled={locked}>
            <Icon name="back" /> 暂存并返回
          </button>
          <span className="topbar-title">{source}</span>
          <span className="practice-score">
            答对 {runtimeSession.correctCount + (feedback?.correct ? 1 : 0)}
          </span>
        </header>
        <div className="progress-track" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <main className="practice-main">
          <section className="question-panel">
            <div className="question-meta">
              <span className="type-badge">{TYPE_LABELS[currentQuestion.type]}</span>
              <span>{source}</span>
              <span className="progress-label">第 {currentIndex + 1} / {total} 题</span>
            </div>
            <h1 className="question-stem">{currentQuestion.stem}</h1>
            {currentQuestion.type === "multiple" ? <p className="multi-hint">本题有多个正确选项，全部选对后提交。</p> : null}
            <div className="options-list" aria-label="选项">
              {currentQuestion.options.map((option) => {
                const selected =
                  feedback?.selected.includes(option.key) ?? selectedKeys.includes(option.key);
                const isCorrect = feedback && currentQuestion.correctKeys.includes(option.key);
                const isWrong = feedback && selected && !currentQuestion.correctKeys.includes(option.key);
                return (
                  <button
                    type="button"
                    key={option.key}
                    className={`option-button ${selected ? "selected" : ""} ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                    aria-label={`${option.key} ${option.text}`}
                    aria-pressed={currentQuestion.type === "multiple" ? selected : undefined}
                    disabled={Boolean(feedback) || locked}
                    onClick={() => selectOption(option.key)}
                  >
                    <span className="option-key">{option.key}</span>
                    <span className="option-text">{option.text}</span>
                    <span className="option-mark" aria-hidden="true">
                      {isCorrect ? <Icon name="check" /> : isWrong ? <Icon name="close" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            {currentQuestion.type === "multiple" && !feedback ? (
              <button
                type="button"
                className="primary-button submit-button"
                disabled={selectedKeys.length === 0 || locked}
                onClick={() => void submitAnswer(selectedKeys)}
              >
                提交答案
              </button>
            ) : null}
          </section>

          {feedback ? (
            <section className={`feedback-panel ${feedback.correct ? "correct" : "wrong"}`} role="status" aria-live="polite">
              <div className="feedback-title">
                <span className="feedback-icon"><Icon name={feedback.correct ? "check" : "close"} size={24} /></span>
                <div>
                  <h2>{feedback.correct ? "回答正确" : "回答错误"}</h2>
                  <p>{feedback.correct ? "判断准确。阅读答案与解析后，再进入下一题。" : "对照正确答案和解析，记住这道题的关键判据。"}</p>
                </div>
              </div>
              <div className="correct-answer">
                <span>正确答案</span>
                <strong>{correctText}</strong>
              </div>
              <div className="analysis-box">
                <span>答案解析</span>
                <p>{currentQuestion.analysis}</p>
                <small>考点：{currentQuestion.location}</small>
              </div>
              <PptEvidence refs={currentQuestion.pptRefs} />
              <button type="button" className="primary-button next-button" onClick={() => goForward(feedback.nextSession)}>
                {last ? "查看结果" : "下一题"} <Icon name="arrow" />
              </button>
            </section>
          ) : null}
        </main>
      </div>
    );
  }

  if (view === "results" && roundResult) {
    const accuracy = roundResult.total === 0 ? 0 : Math.round((roundResult.correct / roundResult.total) * 100);
    const roundWrong = roundResult.wrongIds
      .map((id) => ({ question: questionById.get(id), entry: wrongEntries.find((item) => item.questionId === id) }))
      .filter((item): item is { question: Question; entry: WrongEntry } => Boolean(item.question && item.entry));
    return (
      <div className="app-shell theme-results">
        {header("本轮结果")}
        <main className="page results-page">
          <section className="result-hero">
            <div className="result-ring" style={{ "--accuracy": `${accuracy * 3.6}deg` } as CSSProperties}>
              <div>
                <strong>{accuracy}%</strong>
                <span>正确率</span>
              </div>
            </div>
            <div>
              <p className="eyebrow">练习完成</p>
              <h1>本轮完成</h1>
              <div className="result-stats">
                <span className="stat-correct">答对 {roundResult.correct} 题</span>
                <span className="stat-wrong">答错 {roundResult.total - roundResult.correct} 题</span>
              </div>
            </div>
          </section>

          <section className="round-wrongbook">
            <div className="section-heading">
              <div>
                <p className="eyebrow">每次练习结束自动归档</p>
                <h2>本轮错题本</h2>
              </div>
              <span>{roundWrong.length} 道</span>
            </div>
            {roundWrong.length === 0 ? (
              <div className="empty-state compact">
                <span className="success-seal"><Icon name="check" size={28} /></span>
                <h3>本轮没有错题</h3>
                <p>全部回答正确。继续保持，也可以返回首页挑战其他章节。</p>
              </div>
            ) : (
              <div className="result-wrong-list">
                {roundWrong.map(({ question, entry }, index) => (
                  <article key={question.id} className="wrong-summary">
                    <span className="wrong-order">{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{question.stem}</h3>
                      <p className="wrong-meta">
                        {TYPE_LABELS[question.type]} · {question.location} · {entry.wrongCount === 1 ? "首次答错" : "再次答错"}
                      </p>
                      <p className="analysis-text">{question.analysis}</p>
                      <PptEvidence refs={question.pptRefs} />
                    </div>
                    <strong className="wrong-count">累计做错 {entry.wrongCount} 次</strong>
                  </article>
                ))}
              </div>
            )}
          </section>
          <div className="result-actions">
            {roundResult.wrongIds.length > 0 ? (
              <button type="button" className="primary-button" onClick={() => void startWrongReview(roundResult.wrongIds)}>
                重练本轮错题
              </button>
            ) : null}
            <button type="button" className="secondary-button" onClick={() => navigate("wrongbook")}>
              查看全部错题
            </button>
            <button type="button" className="text-button" onClick={() => navigate("home")}>
              返回首页
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (view === "wrongbook") {
    const visible = wrongEntries
      .filter((entry) => questionById.has(entry.questionId))
      .filter((entry) =>
        wrongFilter === "all" ? true : wrongFilter === "mastered" ? entry.mastered : !entry.mastered
      )
      .slice()
      .sort((a, b) =>
        wrongSort === "count"
          ? b.wrongCount - a.wrongCount || b.lastWrongAt.localeCompare(a.lastWrongAt)
          : b.lastWrongAt.localeCompare(a.lastWrongAt)
      );
    return (
      <div className="app-shell theme-wrongbook">
        {header("错题本")}
        <main className="page wrongbook-page">
          {toast ? <div className="toast" role="status">{toast}</div> : null}
          <section className="page-intro wrongbook-intro">
            <div>
              <p className="eyebrow">只记录客观题 · 答对不会自动清除</p>
              <h1>错题本</h1>
              <p>每次答错都会累计一次；标记已掌握后再次答错，会自动回到待巩固。</p>
            </div>
            <div className="backup-actions">
              <button type="button" className="secondary-button" onClick={exportBackup} disabled={wrongEntries.length === 0}>
                <Icon name="download" size={18} /> 导出备份
              </button>
              <button type="button" className="secondary-button" onClick={() => importRef.current?.click()}>
                <Icon name="upload" size={18} /> 导入备份
              </button>
              <input ref={importRef} className="sr-only" type="file" accept="application/json,.json" onChange={(event) => void importBackup(event)} />
            </div>
          </section>

          <section className="wrongbook-toolbar">
            <div className="segmented" aria-label="错题状态筛选">
              {(["pending", "mastered", "all"] as const).map((filter) => (
                <button
                  type="button"
                  key={filter}
                  className={wrongFilter === filter ? "active" : ""}
                  aria-pressed={wrongFilter === filter}
                  onClick={() => setWrongFilter(filter)}
                >
                  {filter === "pending" ? "待巩固" : filter === "mastered" ? "已掌握" : "全部"}
                </button>
              ))}
            </div>
            <label className="sort-select">
              <span>排序</span>
              <select value={wrongSort} onChange={(event) => setWrongSort(event.target.value as "count" | "recent")}>
                <option value="count">做错次数优先</option>
                <option value="recent">最近答错优先</option>
              </select>
            </label>
            <button
              type="button"
              className="primary-button"
              disabled={pendingWrong.length === 0}
              onClick={() => void startWrongReview()}
            >
              重练全部待巩固（{pendingWrong.length}）
            </button>
          </section>

          {visible.length === 0 ? (
            <div className="empty-state">
              <Icon name="medal" size={38} />
              <h2>{wrongEntries.length === 0 ? "错题本还是空的" : "这个分类暂时没有题目"}</h2>
              <p>{wrongEntries.length === 0 ? "完成一轮客观题练习，答错的题会自动出现在这里。" : "可以切换筛选条件查看其它记录。"}</p>
            </div>
          ) : (
            <section className="wrongbook-list" aria-label="错题列表">
              {visible.map((entry) => {
                const question = questionById.get(entry.questionId)!;
                return (
                  <article key={entry.questionId} className={`wrongbook-card ${entry.mastered ? "mastered" : ""}`}>
                    <header className="card-meta">
                      <span className="type-badge">{TYPE_LABELS[question.type]}</span>
                      <span>{sources.find((source) => source.id === question.sourceId)?.title}</span>
                      <span>原第 {question.originalNo} 题</span>
                      {entry.mastered ? <span className="mastered-badge">已掌握</span> : null}
                    </header>
                    <h2>{question.stem}</h2>
                    <ol className="wrongbook-options" aria-label="题目选项">
                      {question.options.map((option) => (
                        <li key={option.key} className="wrongbook-option">
                          <span className="option-key">{option.key}</span>
                          <span>{option.text}</span>
                        </li>
                      ))}
                    </ol>
                    <div className="wrongbook-meta">
                      <strong className="wrong-count">累计做错 {entry.wrongCount} 次</strong>
                      <span>首次答错：{formatTime(entry.firstWrongAt)}</span>
                      <span>最近答错：{formatTime(entry.lastWrongAt)}</span>
                    </div>
                    <details className="analysis-details">
                      <summary>
                        <span>查看正确答案与解析</span>
                        <span className="chevron">⌄</span>
                      </summary>
                      <div className="details-body">
                        <p className="correct-line">
                          正确答案：
                          {question.correctKeys
                            .map((key) => `${key} ${question.options.find((option) => option.key === key)?.text ?? ""}`)
                            .join("；")}
                        </p>
                        <p>{question.analysis}</p>
                        <p className="location">考点：{question.location}</p>
                        <PptEvidence refs={question.pptRefs} />
                      </div>
                    </details>
                    <footer className="wrongbook-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={async () => {
                          await repository.setMastered(entry.questionId, !entry.mastered);
                          await refreshWrong();
                        }}
                      >
                        {entry.mastered ? "移回待巩固" : "标记已掌握"}
                      </button>
                      <button type="button" className="danger-button" onClick={() => void removeWrong(entry.questionId)}>
                        <Icon name="trash" size={17} /> 移除
                      </button>
                    </footer>
                  </article>
                );
              })}
            </section>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="loading-screen">
      <p>正在返回首页…</p>
      <button className="primary-button" type="button" onClick={() => navigate("home")}>返回首页</button>
    </div>
  );
}

function questionByKey(questions: Question[]): string[] {
  return questions.map((question) => question.id);
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(iso));
}
