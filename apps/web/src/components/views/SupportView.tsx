import { useId, useMemo, useState, type FormEvent } from "react";
import { submitProductSurvey } from "../../lib/api";
import { Icon } from "../ui/Icon";
import { LiquidGlass } from "../ui/LiquidGlass";
import { Toast } from "../ui/Toast";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq-1",
    question: "Как создать папку в рабочей области?",
    answer:
      "На главной рабочей области нажмите «Папка», укажите название и при желании выберите обложку. Новая папка сразу появится в сетке.",
  },
  {
    id: "faq-2",
    question: "Можно ли создать папку перетаскиванием файла?",
    answer:
      "Да. На главной рабочей области зажмите один файл и перетащите его на другой файл. ЛОГБУК создаст новую папку и перенесёт внутрь оба файла.",
  },
  {
    id: "faq-3",
    question: "Чем общая папка отличается от папки компании?",
    answer:
      "Общие папки живут в личной рабочей области: вы сами приглашаете участников. Папки компании доступны по роли в корпоративном пространстве и находятся в разделе «Компания».",
  },
  {
    id: "faq-4",
    question: "Как поделиться папкой с коллегой?",
    answer:
      "Откройте папку и нажмите «Поделиться» в тулбаре или в контекстном меню. Укажите логин или email — папка появится у человека с меткой «Участник».",
  },
  {
    id: "faq-5",
    question: "Как переименовать файл?",
    answer:
      "Откройте файл и нажмите на карандаш рядом с его названием в верхней панели. Введите новое имя и подтвердите изменение.",
  },
  {
    id: "faq-6",
    question: "Что будет, если выйти из редактирования без сохранения?",
    answer:
      "Если в отчёте есть несохранённые изменения, ЛОГБУК покажет модальное окно: можно сохранить правки, выйти без сохранения или отменить действие.",
  },
  {
    id: "faq-7",
    question: "Где изменить данные аккаунта и тариф?",
    answer:
      "Настройки перенесены в профиль: откройте аватар внизу меню, затем вкладки «Информация», «Безопасность и вход» или «Тарифы».",
  },
  {
    id: "faq-8",
    question: "Сколько хранится история действий?",
    answer:
      "История доступна в разделе «История» в боковом меню. Срок хранения зависит от тарифа; на Pro события сохраняются дольше.",
  },
  {
    id: "faq-9",
    question: "Можно ли закреплять важные файлы и папки?",
    answer:
      "Да. Наведите на карточку файла или папки и нажмите иконку закрепления. Закреплённые элементы поднимаются выше в списке.",
  },
  {
    id: "faq-10",
    question: "Можно ли добавлять файлы сразу на главную компании?",
    answer:
      "Да. В разделе «Компания» нажмите «Файл» и выберите «Главная компании», если не хотите помещать его в конкретную папку.",
  },
];

type TicketCategory = "access" | "billing" | "bug" | "other";

const CATEGORIES: { id: TicketCategory; label: string }[] = [
  { id: "access", label: "Доступ и папки" },
  { id: "billing", label: "Оплата и тариф" },
  { id: "bug", label: "Ошибка в приложении" },
  { id: "other", label: "Другое" },
];

type QuizStep =
  | {
      id: string;
      kind: "single";
      question: string;
      options: string[];
    }
  | {
      id: string;
      kind: "multi";
      question: string;
      options: string[];
    }
  | {
      id: string;
      kind: "scale";
      question: string;
      leftLabel: string;
      rightLabel: string;
    }
  | {
      id: string;
      kind: "text";
      question: string;
      placeholder: string;
    };

const QUIZ_STEPS: QuizStep[] = [
  {
    id: "q1",
    kind: "single",
    question: "Что для вас главное в ЛОГБУК?",
    options: [
      "Быстро находить документы",
      "Делиться папками с командой",
      "Вести протоколы встреч",
      "Порядок в рабочей области",
    ],
  },
  {
    id: "q2",
    kind: "multi",
    question: "Что уже нравится? Можно выбрать несколько.",
    options: [
      "Карточки папок и обложки",
      "Общие папки и приглашения",
      "Раздел «Компания»",
      "Календарь справа",
      "Профиль и настройки",
    ],
  },
  {
    id: "q3",
    kind: "multi",
    question: "Что мешает или бесит больше всего?",
    options: [
      "Сложно понять, где личное, а где компания",
      "Не хватает поиска по папкам",
      "Мало подсказок при первом запуске",
      "Неудобно делиться доступом",
      "Пока ничего критичного",
    ],
  },
  {
    id: "q4",
    kind: "scale",
    question: "Насколько удобно работать с папками каждый день?",
    leftLabel: "Сложно",
    rightLabel: "Отлично",
  },
  {
    id: "q5",
    kind: "single",
    question: "Что улучшить в первую очередь?",
    options: [
      "Совместную работу",
      "Скорость и простоту",
      "Мобильную версию",
      "Интеграции и экспорт",
    ],
  },
  {
    id: "q6",
    kind: "text",
    question: "Одна мысль своими словами: что добавить или убрать?",
    placeholder: "Например: хочу закреплять папки или видеть, кто сейчас в общей…",
  },
];

type QuizAnswers = Record<string, string | string[] | number>;

function ProductQuiz({
  onCompleted,
}: {
  onCompleted: (answers: QuizAnswers) => void | Promise<void>;
}) {
  const [started, setStarted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [finished, setFinished] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const textId = useId();

  const step = QUIZ_STEPS[stepIndex];
  const progress = useMemo(
    () => Math.round(((finished ? QUIZ_STEPS.length : stepIndex) / QUIZ_STEPS.length) * 100),
    [finished, stepIndex],
  );

  const currentValue = step ? answers[step.id] : undefined;

  const canContinue = (() => {
    if (!step) return false;
    if (step.kind === "multi") {
      return Array.isArray(currentValue) && currentValue.length > 0;
    }
    if (step.kind === "text") {
      return typeof currentValue === "string" && currentValue.trim().length > 0;
    }
    if (step.kind === "scale") {
      return typeof currentValue === "number";
    }
    return typeof currentValue === "string" && currentValue.length > 0;
  })();

  const setSingle = (value: string) => {
    if (!step) return;
    setAnswers((prev) => ({ ...prev, [step.id]: value }));
  };

  const toggleMulti = (value: string) => {
    if (!step) return;
    setAnswers((prev) => {
      const current = Array.isArray(prev[step.id]) ? (prev[step.id] as string[]) : [];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...prev, [step.id]: next };
    });
  };

  const goNext = () => {
    if (!canContinue || submitting) return;
    if (stepIndex >= QUIZ_STEPS.length - 1) {
      setSubmitting(true);
      void Promise.resolve(onCompleted(answers))
        .then(() => {
          setFinished(true);
        })
        .finally(() => {
          setSubmitting(false);
        });
      return;
    }
    setStepIndex((index) => index + 1);
  };

  const goBack = () => {
    setStepIndex((index) => Math.max(0, index - 1));
  };

  const restart = () => {
    setStarted(false);
    setStepIndex(0);
    setAnswers({});
    setFinished(false);
  };

  if (!started) {
    return (
      <LiquidGlass innerClassName="px-4 py-4 min-[1920px]:px-5 min-[1920px]:py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#2563eb] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
              <Icon name="quiz" className="text-[12px]" />
              2 минуты
            </div>
            <h3 className="text-[16px] font-bold leading-tight text-on-surface min-[1920px]:text-[18px]">
              Пройдите короткий опрос
            </h3>
            <p className="mt-1.5 max-w-md text-[12px] leading-relaxed text-on-surface-variant">
              Расскажите, что в ЛОГБУК удобно, а что бесит. Это поможет понять приоритеты
              и улучшить продукт быстрее, чем тикет в поддержку.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="shrink-0 rounded-full bg-[#2563eb] px-4 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
          >
            Начать опрос
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {["Что нравится", "Что мешает", "Что улучшить"].map((label) => (
            <span
              key={label}
              className="rounded-full border border-[#2563eb]/25 bg-white/85 px-2.5 py-1 text-[10px] font-bold text-[#2563eb] backdrop-blur-sm"
            >
              {label}
            </span>
          ))}
        </div>
      </LiquidGlass>
    );
  }

  if (finished) {
    return (
      <LiquidGlass innerClassName="px-4 py-5 text-center min-[1920px]:px-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#2563eb] text-white">
          <Icon name="check_circle" className="text-[22px]" />
        </div>
        <h3 className="mt-3 text-[16px] font-bold text-on-surface">Спасибо за ответы</h3>
        <p className="mx-auto mt-1.5 max-w-sm text-[12px] text-on-surface-variant">
          Мы учтём, что вам заходит и что раздражает. Можно пройти опрос снова или оставить
          тикет ниже, если нужна личная помощь.
        </p>
        <button
          type="button"
          onClick={restart}
          className="mt-4 rounded-full border border-[#2563eb]/30 bg-white/90 px-4 py-2 text-[12px] font-bold text-[#2563eb] backdrop-blur-sm transition-colors hover:bg-[#eff6ff]"
        >
          Пройти ещё раз
        </button>
      </LiquidGlass>
    );
  }

  if (!step) return null;

  return (
    <LiquidGlass innerClassName="px-4 py-4 min-[1920px]:px-5 min-[1920px]:py-5">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2563eb]">
            <Icon name="quiz" className="text-[13px]" />
            Опрос продукта
          </div>
          <span className="text-[11px] font-bold text-on-surface-variant opacity-70">
            {stepIndex + 1} / {QUIZ_STEPS.length}
          </span>
        </div>

        <div className="h-1.5 overflow-hidden rounded-full bg-[#2563eb]/15">
          <div
            className="h-full rounded-full bg-[#2563eb] transition-all duration-300"
            style={{ width: `${Math.max(progress, 8)}%` }}
          />
        </div>

        <h3 className="text-[15px] font-bold leading-snug text-on-surface">
          {step.question}
        </h3>

        {step.kind === "single" && (
          <div className="space-y-2">
            {step.options.map((option) => {
              const selected = currentValue === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSingle(option)}
                  className={`flex w-full items-center rounded-xl border px-3.5 py-2.5 text-left text-[12px] font-bold transition-colors ${
                    selected
                      ? "border-[#2563eb] bg-white/95 text-[#2563eb]"
                      : "border-white/70 bg-white/75 text-on-surface backdrop-blur-sm hover:border-[#2563eb]/35"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        )}

        {step.kind === "multi" && (
          <div className="space-y-2">
            {step.options.map((option) => {
              const selected =
                Array.isArray(currentValue) && currentValue.includes(option);
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => toggleMulti(option)}
                  className={`flex w-full items-center gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12px] font-bold transition-colors ${
                    selected
                      ? "border-[#2563eb] bg-white/95 text-[#2563eb]"
                      : "border-white/70 bg-white/75 text-on-surface backdrop-blur-sm hover:border-[#2563eb]/35"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                      selected
                        ? "border-[#2563eb] bg-[#2563eb] text-white"
                        : "border-black/20 bg-white"
                    }`}
                  >
                    {selected ? "✓" : ""}
                  </span>
                  {option}
                </button>
              );
            })}
          </div>
        )}

        {step.kind === "scale" && (
          <div className="space-y-3">
            <div className="flex justify-between text-[10px] font-bold text-on-surface-variant opacity-70">
              <span>{step.leftLabel}</span>
              <span>{step.rightLabel}</span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((value) => {
                const selected = currentValue === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({ ...prev, [step.id]: value }))
                    }
                    className={`flex h-12 items-center justify-center rounded-xl border text-[14px] font-bold transition-colors ${
                      selected
                        ? "border-[#2563eb] bg-[#2563eb] text-white"
                        : "border-white/70 bg-white/75 text-on-surface backdrop-blur-sm hover:border-[#2563eb]/35"
                    }`}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step.kind === "text" && (
          <textarea
            id={textId}
            value={typeof currentValue === "string" ? currentValue : ""}
            onChange={(event) =>
              setAnswers((prev) => ({ ...prev, [step.id]: event.target.value }))
            }
            placeholder={step.placeholder}
            rows={4}
            className="w-full resize-none rounded-xl border border-white/70 bg-white/85 px-3 py-2.5 text-[13px] outline-none backdrop-blur-sm focus:border-[#2563eb]/40 focus:ring-2 focus:ring-[#2563eb]/15"
          />
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={goBack}
            disabled={stepIndex === 0}
            className="rounded-full px-3.5 py-2 text-[11px] font-bold text-on-surface-variant transition-colors hover:bg-white/70 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Назад
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={!canContinue || submitting}
            className="rounded-full bg-[#2563eb] px-4 py-2.5 text-[12px] font-bold text-white transition-colors hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {stepIndex >= QUIZ_STEPS.length - 1
              ? submitting
                ? "Отправка…"
                : "Отправить ответы"
              : "Далее"}
          </button>
        </div>
      </div>
    </LiquidGlass>
  );
}

export function SupportView() {
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);
  const [category, setCategory] = useState<TicketCategory>("access");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const subjectId = useId();
  const messageId = useId();
  const categoryId = useId();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();
    if (!trimmedSubject || !trimmedMessage) return;

    setSubject("");
    setMessage("");
    setCategory("access");
    setToastMessage("Тикет отправлен. Мы ответим на почту аккаунта.");
  };

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-border-muted pt-[5px] pr-[5px] pb-4 pl-4">
      <div className="mb-4">
        <h2 className="text-[18px] font-bold text-on-surface min-[1920px]:text-[20px]">
          Поддержка
        </h2>
        <p className="mt-1 text-[12px] text-on-surface-variant opacity-60">
          Ответы на частые вопросы, опрос продукта и обращение в поддержку
        </p>
      </div>

      <div
        data-workspace-scroll
        className="min-h-0 flex-1 space-y-6 overflow-y-auto pr-1"
      >
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Icon name="help" className="text-[15px] text-on-surface-variant" />
            <h3 className="text-[13px] font-bold text-on-surface">Частые вопросы</h3>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border-muted bg-white/70">
            {FAQ_ITEMS.map((item, index) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className={index < FAQ_ITEMS.length - 1 ? "border-b border-border-muted" : ""}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFaqId((current) => (current === item.id ? null : item.id))
                    }
                    aria-expanded={isOpen}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-panel/70"
                  >
                    <span className="min-w-0 flex-1 text-[13px] font-bold text-on-surface">
                      {item.question}
                    </span>
                    <Icon
                      name={isOpen ? "expand_less" : "expand_more"}
                      className="shrink-0 text-[14px] text-on-surface-variant opacity-60"
                    />
                  </button>
                  {isOpen && (
                    <p className="px-3.5 pb-3.5 text-[12px] leading-relaxed text-on-surface-variant opacity-75">
                      {item.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <ProductQuiz
          onCompleted={async (answers) => {
            try {
              await submitProductSurvey({
                survey_key: "product_v1",
                answers,
              });
              setToastMessage("Ответы на опрос сохранены. Спасибо!");
            } catch (err) {
              const detail =
                err instanceof Error ? err.message : "Не удалось сохранить опрос";
              setToastMessage(detail);
              throw err;
            }
          }}
        />

        <section className="space-y-2.5 pb-2">
          <div className="flex items-center gap-2">
            <Icon name="support" className="text-[15px] text-on-surface-variant" />
            <h3 className="text-[13px] font-bold text-on-surface">Обращение в поддержку</h3>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-3.5 rounded-2xl border border-border-muted bg-white/70 p-4"
          >
            <div className="space-y-1.5">
              <label
                htmlFor={categoryId}
                className="block text-[11px] font-bold text-on-surface-variant"
              >
                Тема
              </label>
              <select
                id={categoryId}
                value={category}
                onChange={(event) => setCategory(event.target.value as TicketCategory)}
                className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-primary/30 focus:ring-2 focus:ring-primary/15"
              >
                {CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={subjectId}
                className="block text-[11px] font-bold text-on-surface-variant"
              >
                Заголовок
              </label>
              <input
                id={subjectId}
                type="text"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Кратко опишите проблему"
                className="w-full rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-primary/30 focus:ring-2 focus:ring-primary/15"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={messageId}
                className="block text-[11px] font-bold text-on-surface-variant"
              >
                Сообщение
              </label>
              <textarea
                id={messageId}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Что произошло, что ожидали увидеть, шаги для воспроизведения…"
                rows={5}
                className="w-full resize-none rounded-xl border border-border-muted bg-white px-3 py-2.5 text-[13px] outline-none focus:border-primary/30 focus:ring-2 focus:ring-primary/15"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={!subject.trim() || !message.trim()}
                className="rounded-full bg-primary px-4 py-2.5 text-[12px] font-bold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Отправить тикет
              </button>
            </div>
          </form>
        </section>
      </div>

      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}
