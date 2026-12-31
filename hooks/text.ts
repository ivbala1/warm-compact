// Settings from the manifest's userConfig, resolved once per load, and every
// text the mod shows or hands to the summarizer, in the configured language.
import type { ModelUsage, PluginOptions } from 'claude-code';

export type Config = {
  lang: 'en' | 'ru';
  idleMs: number;
  cutoffMs: number;
  minTokens: number;
  hint: string;
  // From these context sizes a finished turn suggests compacting, the second time louder.
  suggestTokens: number;
  urgeTokens: number;
};

const DEFAULT_IDLE = 52;
const DEFAULT_CUTOFF = 57;
const DEFAULT_MIN_TOKENS = 125_000;
const DEFAULT_SUGGEST_TOKENS = 400_000;
const DEFAULT_URGE_TOKENS = 600_000;
const MAX_IDLE = 58;
const MAX_CUTOFF = 59;

function number(raw: unknown): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function settings(options: PluginOptions = {}): Config {
  // The cache lives an hour: both times stay under it, the cutoff after the idle time.
  let idle = number(options.idleMinutes) ?? DEFAULT_IDLE;
  if (idle > MAX_IDLE) idle = DEFAULT_IDLE;
  let cutoff = number(options.cutoffMinutes) ?? DEFAULT_CUTOFF;
  if (cutoff <= idle || cutoff > MAX_CUTOFF) cutoff = Math.min(Math.max(DEFAULT_CUTOFF, idle + 1), MAX_CUTOFF);
  return {
    lang: options.language === 'ru' ? 'ru' : 'en',
    idleMs: idle * 60_000,
    cutoffMs: cutoff * 60_000,
    minTokens: number(options.minTokens) ?? DEFAULT_MIN_TOKENS,
    hint: String(options.noteHint ?? '').trim(),
    suggestTokens: number(options.suggestTokens) ?? DEFAULT_SUGGEST_TOKENS,
    urgeTokens: number(options.urgeTokens) ?? DEFAULT_URGE_TOKENS,
  };
}

const MESSAGES = {
  en: {
    commandDescription: 'Compact this session when it idles before the prompt cache expires: status, now, off, on',
    commands: 'Commands: /warm-compact status, /warm-compact now, /warm-compact off, /warm-compact on.',
    status: 'warm-compact {version}: {state} in this session. Compacts {idle} min after the last model request when the context is at least {min} tokens; a timer later than {cutoff} min skips. {armed}',
    on: 'on',
    off: 'off',
    armedAt: 'Armed: compacts at {time} ({tokens} tokens now).',
    working: 'A turn is running: the timer is armed when it ends.',
    compactingNow: 'Compacting now.',
    notArmed: 'Not armed: {why}.',
    noRequest: 'no model request since the mod loaded or the last compaction attempt',
    notShown: 'the session has not been shown anywhere yet',
    pauseOver: 'nothing more to do in this pause, the end of the next turn arms it again',
    small: 'the context is {tokens} tokens, under {min}',
    offHere: 'off in this session',
    recent: 'Recent in this session:',
    none: 'Nothing compacted or skipped in this session yet.',
    turnedOff: 'warm-compact is off in this session.',
    turnedOn: 'warm-compact is on in this session.',
    busy: 'A turn is running. Run /warm-compact now when it ends.',
    nowScheduled: 'Compacting in a moment.',
    compacted: 'warm-compact: compacted at {time} after {idle} min idle, {before} tokens → {after}{cache}.',
    cacheShare: ', {pct}% of the summary input read from cache',
    summarySaved: ' Summary saved: {file}',
    skipLate: 'warm-compact: not compacted, the timer fired {idle} min after the last request (the computer slept?): the cache is cold already.',
    skipSmall: 'warm-compact: not compacted, the context is {tokens} tokens, under {min}.',
    skipAgents: 'warm-compact: not compacted, {n} agent(s) still running.',
    skipLimited: 'warm-compact: not compacted, the {kind} usage limit is used up and has not reset yet.',
    skipTurn: 'warm-compact: not compacted, another turn started first.',
    skipTurnRearm: ' The timer starts again when it ends.',
    skipTurnQuestion: ' The model may not ask the removed question again: a message answers it.',
    vetoed: 'warm-compact: compaction skipped: {reason}.',
    failed: 'warm-compact: compaction failed: {reason}.',
    suggest: 'warm-compact: the context is {tokens} tokens, and every request reads all of it again. At a pause in the work, consider /compact.',
    urge: 'warm-compact: the context is {tokens} tokens: each request costs a lot and details get lost. Compact at the next convenient point: /compact or /warm-compact now.',
    outcomeCompacted: 'compacted',
    outcomeSkipped: 'skipped',
    outcomeFailed: 'failed',
    outcomeNoted: 'noted',
    label: 'warm-compact: automatic at {time}, {idle} min without a model request',
    labelManual: 'warm-compact: by hand at {time}',
    instructions: 'This compaction ran automatically at {time}, after {idle} minutes without a model request, before the one-hour prompt cache expired. Open the summary by saying so. Write it as a note for continuing the work: the goal; what is done; what is left and the next step; files touched; decisions and permissions the user gave, with their reasons; rejected options, briefly, and why they were rejected; the exact paths, file names, commands, commits, identifiers and numbers needed to continue and verify the work, not rounded or paraphrased, leaving out intermediate and repeated ones; background processes, agents and waits still open; what was not verified; dates and deadlines.',
    instructionsManual: 'This compaction was started by hand with /warm-compact now at {time}. Open the summary by saying so. Write it as a note for continuing the work: the goal; what is done; what is left and the next step; files touched; decisions and permissions the user gave, with their reasons; rejected options, briefly, and why they were rejected; the exact paths, file names, commands, commits, identifiers and numbers needed to continue and verify the work, not rounded or paraphrased, leaving out intermediate and repeated ones; background processes, agents and waits still open; what was not verified; dates and deadlines.',
    openQuestion: 'The last turn ended on a question to the user, or several, never answered: the cards were removed for this compaction. Quote each word for word as an open question, with its header, every option with its description, and whether several answers are allowed; the user\'s next message may answer it: {question}',
    oneAnswer: 'one answer',
    manyAnswers: 'several answers allowed',
    optionsWord: 'options',
    cardNotice: 'warm-compact: a question card waits for an answer; if it is not answered by {time}, it is removed and the session compacted while the cache is warm.',
    cardRemoved: 'warm-compact: the question waited {idle} min without an answer; the card was removed to compact the session while the cache is warm. If the compaction succeeds, the card comes back; a message answers it too: {question}',
    askAgain: 'This mod removed the question card to compact the session: nobody answered it in that time, and nobody declined it. If the question in the summary is still open, ask it again now with AskUserQuestion and the same options. Start no other work until it is answered.',
    cardPending: 'Waiting on a question card: removed at {time} if unanswered, then compacted.',
  },
  ru: {
    commandDescription: 'Сжимать сессию в простое до протухания кэша: status, now, off, on',
    commands: 'Команды: /warm-compact status, /warm-compact now, /warm-compact off, /warm-compact on.',
    status: 'warm-compact {version}: в этой сессии {state}. Сжимает через {idle} мин после последнего запроса к модели, если контекст не меньше {min} токенов; таймер позже {cutoff} мин пропускает. {armed}',
    on: 'включён',
    off: 'выключен',
    armedAt: 'Взведён: сожмёт в {time} (сейчас {tokens} токенов).',
    working: 'Идёт ход: таймер взведётся по его окончании.',
    compactingNow: 'Идёт сжатие.',
    notArmed: 'Не взведён: {why}.',
    noRequest: 'с загрузки мода или последней попытки сжатия не было запросов к модели',
    notShown: 'сессию ещё нигде не открывали',
    pauseOver: 'в этой паузе мод своё сделал, взведётся в конце следующего хода',
    small: 'контекст {tokens} токенов, меньше {min}',
    offHere: 'выключен в этой сессии',
    recent: 'Последнее в этой сессии:',
    none: 'В этой сессии ещё ничего не сжималось и не пропускалось.',
    turnedOff: 'warm-compact выключен в этой сессии.',
    turnedOn: 'warm-compact включён в этой сессии.',
    busy: 'Идёт ход. Запустите /warm-compact now, когда он закончится.',
    nowScheduled: 'Сжатие через мгновение.',
    compacted: 'warm-compact: сжато в {time} после {idle} мин тишины, {before} токенов → {after}{cache}.',
    cacheShare: ', {pct}% входа резюме прочитано из кэша',
    summarySaved: ' Сводка сохранена: {file}',
    skipLate: 'warm-compact: не сжато, таймер сработал через {idle} мин после последнего запроса (компьютер спал?): кэш уже остыл.',
    skipSmall: 'warm-compact: не сжато, контекст {tokens} токенов, меньше {min}.',
    skipAgents: 'warm-compact: не сжато, ещё работают агенты: {n}.',
    skipLimited: 'warm-compact: не сжато, лимит {kind} исчерпан и ещё не сброшен.',
    skipTurn: 'warm-compact: не сжато, раньше начался новый ход.',
    skipTurnRearm: ' Таймер взведётся по его окончании.',
    skipTurnQuestion: ' Снятый вопрос может не вернуться сам: ответить можно сообщением.',
    vetoed: 'warm-compact: сжатие пропущено: {reason}.',
    failed: 'warm-compact: сжатие не удалось: {reason}.',
    suggest: 'warm-compact: контекст {tokens} токенов, и каждый запрос перечитывает его целиком. На паузе в работе стоит подумать о /compact.',
    urge: 'warm-compact: контекст {tokens} токенов: каждый запрос дорог, детали теряются. Сожмите в ближайшем удобном месте: /compact или /warm-compact now.',
    outcomeCompacted: 'сжато',
    outcomeSkipped: 'пропущено',
    outcomeFailed: 'не удалось',
    outcomeNoted: 'отмечено',
    label: 'warm-compact: автоматически в {time}, {idle} мин без запросов к модели',
    labelManual: 'warm-compact: вручную в {time}',
    instructions: 'Это сжатие запущено автоматически в {time}, после {idle} минут без запросов к модели, до протухания часового промт-кэша. Начни резюме с этого. Пиши её как записку для продолжения работы: цель; что сделано; что осталось и следующий шаг; тронутые файлы; решения и разрешения пользователя с причинами; отвергнутые варианты, коротко, и почему от них отказались; точные пути, имена файлов, команды, коммиты, идентификаторы и числа, нужные для продолжения и проверки, без округления и пересказа, а промежуточные и повторы опускай; незавершённые фоновые процессы, агенты и ожидания; что не проверено; даты и сроки.',
    instructionsManual: 'Это сжатие запущено вручную командой /warm-compact now в {time}. Начни резюме с этого. Пиши её как записку для продолжения работы: цель; что сделано; что осталось и следующий шаг; тронутые файлы; решения и разрешения пользователя с причинами; отвергнутые варианты, коротко, и почему от них отказались; точные пути, имена файлов, команды, коммиты, идентификаторы и числа, нужные для продолжения и проверки, без округления и пересказа, а промежуточные и повторы опускай; незавершённые фоновые процессы, агенты и ожидания; что не проверено; даты и сроки.',
    openQuestion: 'Последний ход закончился вопросом пользователю (или несколькими), на который так и не ответили: карточки сняли ради этого сжатия. Приведи каждый дословно как открытый вопрос, с заголовком, всеми вариантами и их описаниями и пометкой, можно ли выбрать несколько; следующее сообщение пользователя может быть ответом на него: {question}',
    oneAnswer: 'один ответ',
    manyAnswers: 'можно несколько ответов',
    optionsWord: 'варианты',
    cardNotice: 'warm-compact: карточка с вопросом ждёт ответа; если не ответить до {time}, она будет снята, а сессия сжата, пока кэш тёплый.',
    cardRemoved: 'warm-compact: вопрос ждал ответа {idle} мин; карточка снята, чтобы сжать сессию, пока кэш тёплый. Если сжатие удастся, карточка вернётся; ответить можно и сообщением: {question}',
    askAgain: 'Карточку с вопросом снял этот мод, чтобы сжать сессию: за это время на неё не ответили, отказа не было. Если вопрос из сводки ещё открыт, задай его сейчас снова карточкой AskUserQuestion с теми же вариантами. Другой работы до ответа не начинай.',
    cardPending: 'Ждёт ответа на карточку с вопросом: без ответа она будет снята в {time}, затем сессия сжата.',
  },
} as const;

export type MessageKey = keyof typeof MESSAGES.en;

export function t(cfg: Config, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return MESSAGES[cfg.lang][key].replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
}

export function clockTime(ms: number): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms);
}

export function tokens(n: number | undefined): string {
  if (n === undefined) return '?';
  return n < 1000 ? String(n) : `${Math.round(n / 1000)}k`;
}

/** Share of the summary request's input served by the prompt cache, 0 to 100. */
export function cachePercent(usage: ModelUsage | undefined): number | undefined {
  if (!usage) return undefined;
  const input = usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens;
  return input ? Math.floor((usage.cache_read_input_tokens * 100) / input) : undefined;
}

/** What /compact shows in the session in place of the note. */
export function label(cfg: Config, time: string, idleMinutes: number, manual: boolean): string {
  return t(cfg, manual ? 'labelManual' : 'label', { time, idle: idleMinutes });
}

/** The note to the summarizer; `question`: the questions of the cards removed for it, never answered. */
export function instructions(cfg: Config, time: string, idleMinutes: number, manual: boolean, question?: string): string {
  const parts = [t(cfg, manual ? 'instructionsManual' : 'instructions', { time, idle: idleMinutes })];
  if (question !== undefined) parts.push(t(cfg, 'openQuestion', { question }));
  if (cfg.hint) parts.push(cfg.hint);
  return parts.join(' ');
}

// The questions go into a line in the session, short, and into the note in full: a long text is cut.
const LINE_MAX = 1500;
// Four questions of four options each, described at length, stay well under it.
const NOTE_MAX = 10_000;

type Asked = { question?: unknown; header?: unknown; multiSelect?: unknown; options?: unknown };
type Option = { label?: unknown; description?: unknown };

function oneLine(s: unknown): string {
  return typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '';
}

// A question with no text has nothing to quote: left out.
function asked(questions: readonly unknown[]): Asked[] {
  return questions.filter((q): q is Asked => typeof q === 'object' && q !== null && oneLine((q as Asked).question) !== '');
}

function options(q: Asked): Option[] {
  return Array.isArray(q.options) ? q.options.filter((o): o is Option => typeof o === 'object' && o !== null) : [];
}

function cut(text: string, max: number): string {
  // Not cut inside a character outside the BMP (an emoji): half of it would not encode.
  return text.length > max ? `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd()}…` : text;
}

/** The cards' questions for the session line: each with its option labels, `"Which one?" (A / B)`. */
export function questionLine(questions: readonly unknown[]): string {
  const text = asked(questions)
    .map(q => {
      const labels = options(q).map(o => oneLine(o.label)).filter(Boolean);
      return labels.length ? `"${oneLine(q.question)}" (${labels.join(' / ')})` : `"${oneLine(q.question)}"`;
    })
    .join('; ');
  return cut(text, LINE_MAX);
}

/** The cards' questions for the summarizer, whole: header, question, one or several answers, each option with its description. */
export function questionNote(cfg: Config, questions: readonly unknown[]): string {
  const text = asked(questions)
    .map(q => {
      const header = oneLine(q.header);
      const answers = t(cfg, q.multiSelect === true ? 'manyAnswers' : 'oneAnswer');
      const list = options(q).map(o => {
        const description = oneLine(o.description);
        return description ? `"${oneLine(o.label)}" — ${description}` : `"${oneLine(o.label)}"`;
      });
      return `${header ? `${header}: ` : ''}"${oneLine(q.question)}" (${answers}), ${t(cfg, 'optionsWord')}: ${list.join('; ')}.`;
    })
    .join(' ');
  return cut(text, NOTE_MAX);
}
