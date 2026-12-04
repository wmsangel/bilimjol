// Модель учебного контента. Общая для веба, API и будущих мобильных приложений.

/** Школьная программа (страна). */
export type Program = "kg" | "kz" | "by";

/** Базовые языки (обязательны в каждом LocalizedText). */
export type BaseLocale = "ru" | "ky";

/** Дополнительные языки — поля опциональны, откат на ru через pick(). */
export type ExtraLocale = "kk" | "be";

export type Locale = BaseLocale | ExtraLocale;

/** Допустимые пары программа → языки. */
export const PROGRAM_LANGS: Record<Program, readonly Locale[]> = {
  kg: ["ru", "ky"],
  kz: ["kk", "ru"],
  by: ["be", "ru"],
} as const;

export const PROGRAMS: readonly Program[] = ["kg", "kz", "by"] as const;

export function isProgram(value: string): value is Program {
  return (PROGRAMS as readonly string[]).includes(value);
}

export function isLocale(value: string): value is Locale {
  return value === "ru" || value === "ky" || value === "kk" || value === "be";
}

/**
 * Строка с обязательными ru/ky и опциональными новыми языками.
 * Добавление kk/be в Locale НЕ требует правки всего контента сразу.
 */
export type LocalizedText = { ru: string; ky: string } & Partial<
  Record<ExtraLocale, string>
>;

export type Subject =
  | "logic"
  | "math"
  | "reading"
  | "world"
  | "geography"
  | "biology"
  | "physics"
  | "chemistry"
  | "history"
  | "olympiad";

/** Уровень сложности: 1 — лёгкий, 2 — средний, 3 — сложный. */
export type Difficulty = 1 | 2 | 3;

/** Класс: 0 — подготовка к школе (садик), далее 1–11. */
export type Grade = number;

// Мини-урок «разобраться в теме»: что это, как думать, короткий пример.
// Показывается ребёнку (особенно после ошибки), можно озвучить.
export interface TopicExplainer {
  what: LocalizedText; // что это за тема — одним понятным предложением
  how: LocalizedText; // как думать / правило
  example: LocalizedText; // короткий конкретный пример
}

interface TaskBase {
  id: string;
  subject: Subject;
  /** Идентификатор темы, к которой относится задание. */
  topic: string;
  grade: Grade;
  difficulty: Difficulty;
  /** Условие задачи. */
  prompt: LocalizedText;
  /** Разбор — показывается после ответа. */
  explanation: LocalizedText;
  /** Доступно ли задание в бесплатной версии. */
  free: boolean;
  /** Необязательная иллюстрация к заданию (в MVP — эмодзи, позже — картинка). */
  illustration?: string;
  /** «Задание со звёздочкой» — челлендж посложнее остальных в теме. */
  star?: boolean;
  /**
   * Программы, для которых задание актуально.
   * По умолчанию (если поля нет) — ["kg"].
   */
  programs?: Program[];
}

/** Выбор одного варианта из нескольких. */
export interface SingleChoiceTask extends TaskBase {
  type: "single_choice";
  options: LocalizedText[];
  correctIndex: number;
}

/** Выбор нескольких верных вариантов («отметь все подходящие»). */
export interface MultiSelectTask extends TaskBase {
  type: "multi_select";
  options: LocalizedText[];
  /** Индексы всех правильных вариантов. */
  correctIndexes: number[];
}

/** Ввод числового ответа. */
export interface NumberInputTask extends TaskBase {
  type: "number_input";
  answer: number;
}

/** Расставить элементы по порядку. `items` заданы в ПРАВИЛЬНОМ порядке. */
export interface OrderingTask extends TaskBase {
  type: "ordering";
  items: LocalizedText[];
}

/** Соединить пары. `right[i]` — правильная пара к `left[i]`. */
export interface MatchPairsTask extends TaskBase {
  type: "match_pairs";
  left: LocalizedText[];
  right: LocalizedText[];
}

export type Task =
  | SingleChoiceTask
  | MultiSelectTask
  | NumberInputTask
  | OrderingTask
  | MatchPairsTask;

export type TaskType = Task["type"];

export const SUBJECTS: readonly Subject[] = [
  "logic",
  "math",
  "reading",
  "world",
  "geography",
  "biology",
  "physics",
  "chemistry",
  "history",
] as const;

export const subjectLabels: Record<Subject, LocalizedText> = {
  logic: { ru: "Логика", ky: "Логика", kk: "Логика", be: "Логіка" },
  math: {
    ru: "Математика",
    ky: "Математика",
    kk: "Математика",
    be: "Матэматыка",
  },
  reading: { ru: "Чтение", ky: "Окуу", kk: "Оқу", be: "Чытанне" },
  world: {
    ru: "Окружающий мир",
    ky: "Айлана-чөйрө",
    kk: "Қоршаған әлем",
    be: "Навакольны свет",
  },
  geography: {
    ru: "География",
    ky: "География",
    kk: "География",
    be: "Геаграфія",
  },
  biology: { ru: "Биология", ky: "Биология", kk: "Биология", be: "Біялогія" },
  physics: { ru: "Физика", ky: "Физика", kk: "Физика", be: "Фізіка" },
  chemistry: { ru: "Химия", ky: "Химия", kk: "Химия", be: "Хімія" },
  history: { ru: "История", ky: "Тарых", kk: "Тарих", be: "Гісторыя" },
  olympiad: {
    ru: "Олимпиада",
    ky: "Олимпиада",
    kk: "Олимпиада",
    be: "Алімпіяда",
  },
};

/**
 * Карта «тема → класс» по программе.
 * Для kz/by заполнять позже (после сверки с МОН); сейчас — только структура.
 */
export type TopicGradeMap = Record<string, number>;

export const topicGradeByProgram: Record<Program, TopicGradeMap> = {
  kg: {},
  kz: {},
  by: {},
};

/** Программы задания (с дефолтом kg). */
export function taskPrograms(task: TaskBase): Program[] {
  return task.programs?.length ? task.programs : ["kg"];
}

/**
 * Проверяет ответ ученика.
 * - single_choice: `response` — индекс выбранного варианта;
 * - number_input: введённое число;
 * - ordering: массив исходных индексов в порядке, выбранном учеником
 *   (верно, если совпадает с [0,1,…,n-1], т.к. items хранятся по порядку);
 * - match_pairs: массив, где по индексу левого элемента — исходный индекс
 *   выбранного правого (верно, если response[i] === i для всех i).
 */
export function checkAnswer(task: Task, response: number | number[]): boolean {
  switch (task.type) {
    case "single_choice":
      return response === task.correctIndex;
    case "multi_select":
      return (
        Array.isArray(response) &&
        response.length === task.correctIndexes.length &&
        task.correctIndexes.every((i) => response.includes(i))
      );
    case "number_input":
      return response === task.answer;
    case "ordering":
      return (
        Array.isArray(response) &&
        response.length === task.items.length &&
        response.every((v, i) => v === i)
      );
    case "match_pairs":
      return (
        Array.isArray(response) &&
        response.length === task.left.length &&
        response.every((v, i) => v === i)
      );
  }
}
