import fs from 'node:fs'
import { generateText, type ModelMessage, type ToolSet } from 'ai'
import type { AttachmentFile } from '../shared/attachment'
import type { BotModels, Entry, HarnessEvent, Quote } from '../shared/bridge'
import type { NewBot } from '../shared/bot'
import { type Compaction, type ContextView, joinSections } from '../shared/debug'
import { askOf, quotedText } from '../shared/decisions'
import type { Limits } from '../shared/limits'
import { currentLanguage, type Language } from '../shared/language'
import { strings } from '../shared/strings'
import { latestVersion } from '../shared/miniApp'
import type { ModelChoice } from '../shared/modelServices'
import { newId } from '../shared/newId'
import { saveAttachments } from './attachments'
import { chatTools } from './chatTools'
import { describeContext, GUESSED_TOKENS_PER_CHAR, withMeasure } from './context'
import { describeError, NoKeyError } from './describeError'
import { answerDutyOffer, setReview } from './duty'
import { dutyTools } from './dutyTools'
import { historyTools } from './historyTools'
import type { Mcp } from './mcp'
import { mcpChatTools } from './mcpTools'
import { miniAppFolder, miniAppOf } from './miniApps'
import { modelTools } from './modelTools'
import { ROUTING_TURN_RULE, systemSections, turnNote } from './prompt'
import { type ModelChoices, type ModelObject, modelIdOf, runModel } from './runModel'
import { sessionHeaders } from './sessionHeaders'
import type { Skills } from './skills'
import { skillChatTools } from './skillTools'
import type { Store } from './store'
import { createPlatformDelegate, type PlatformLink } from './delegations'
import { adminTools, butlerTools, type PlatformApi } from './platformTools'
import { createTaskRunner, RECENT_TASKS } from './tasks'
import { clip } from './textWindow'
import { entryText, speaker, toMessages } from './transcriptText'
import { runTurn } from './turn'
import type { EntryInput } from './types'
import { usageOf } from './usage'
import type { Workspace } from './workspace'

const QUOTE_CHARS = 200 // of a quoted message: enough to tell which one it is; its ref opens the rest

// 平台管家：装插件附带创建的预置 bot，固定 id 才找得到（secretary 同款做法）
const BUTLER_ID = 'platform-butler'

interface HarnessOptions {
  store: Store
  workspace: Workspace
  getModel: () => ModelObject | null // the main model; null = none chosen yet
  models: ModelChoices
  searchKey: () => string | null
  windowTokensOf: (model: string) => number
  mcp: Mcp
  skills: Skills
  emit: (e: HarnessEvent) => void
  limits: () => Limits // read at the start of every turn and task: a change applies from the next one
  /** 平台协作插件的连接面；插件没装时是 null，一切都与个人版一致。 */
  platformLink?: () => PlatformLink | null
}

/** Inputs waiting for a bot's running turn to end (user messages, task results); the next turn reads them all at once. */
interface Batch {
  inputs: EntryInput[]
  turn: Promise<void>
  isShown: boolean // its user messages are on screen as queued; false when the turn starts right away
  routing: boolean // opened to route the delegations waiting: that turn has the routing tools only
}

// the model reads it whatever the app's language; the summary comes in the app's language
const SUMMARY_INSTRUCTIONS: Record<Language, string> = {
  zh: '把对话压缩成中文要点摘要：保留决定、约定、待办、事实和数字，去掉寒暄。只输出摘要。',
  en: '把对话压缩成英文要点摘要：保留决定、约定、待办、事实和数字，去掉寒暄。只输出摘要。',
}

// a message of attachments only still shows up as a queued bubble
const queuedTexts = (inputs: EntryInput[]) =>
  inputs.flatMap((input) => (input.kind === 'user' ? [input.text || strings().harness.chat.attachment] : []))

export function createHarness(options: HarnessOptions) {
  const { store, workspace, getModel, limits } = options
  let isDebug = false // context and trace events cost a copy of the prompt and of every step: sent only while someone looks
  const emit = (event: HarnessEvent) => {
    if (isDebug || (event.kind !== 'context' && event.kind !== 'trace')) options.emit(event)
    if (event.kind === 'entry' && settlesOrAsks(event.entry))
      options.emit({ kind: 'decisions', botId: event.botId, count: store.decisionCount(event.botId) })
  }
  const queues = new Map<string, Promise<unknown>>()
  const inFlight = new Map<string, number>() // waiting + running turns per bot
  const batches = new Map<string, Batch>() // per bot: the waiting turn that later messages join
  const replies = new Map<string, { runId: string; stop: AbortController }>() // per bot: the running turn, which the user can stop
  const track = (id: string, d: number) => inFlight.set(id, (inFlight.get(id) ?? 0) + d)
  // 委派落地与任务运行器互相需要：先用占位把它们接起来
  const runner: { current: ReturnType<typeof createTaskRunner> | null } = { current: null }
  const platform = options.platformLink
    ? createPlatformDelegate({
        store,
        workspace,
        emit,
        wakeToRoute,
        note: (botId, input) => {
          const entry = store.append(botId, input)
          emit({ kind: 'entry', botId, entry })
        },
        deliver: (botId, input) => void deliver(botId, input),
        startTask: (fields) => {
          const taskRunner = runner.current
          if (!taskRunner) throw new Error('任务运行器还没就绪')
          return taskRunner.start(fields)
        },
        stopTask: (taskId) => runner.current?.stop(taskId),
        pauseTimeout: (taskId) => runner.current?.pauseTimeout(taskId),
        resumeTimeout: (taskId) => runner.current?.resumeTimeout(taskId),
        link: options.platformLink,
      })
    : null
  const tasks = createTaskRunner({ ...options, emit, deliver, platform })
  runner.current = tasks
  const tokensPerChar = new Map<string, number>() // per bot, from the API's count of its last turn
  const lineOf = (entry: Entry, botName: string) => `${speaker(entry, store.get(), botName)}：${entryText(entry)}`

  async function compact(
    botId: string,
    model: ModelObject,
    runId: string,
    abortSignal: AbortSignal,
  ): Promise<Compaction> {
    const bot = store.get().bots[botId]
    const { keepRecent, compactAbove } = recentWindow()
    const pending = store.range(botId, bot.summarizedUpTo + 1)
    const old = pending.slice(0, -keepRecent)
    const lastFolded = old.at(-1)
    const skipped = { pending: pending.length, threshold: compactAbove, folded: 0 }
    if (pending.length <= compactAbove || !lastFolded) return skipped
    const lines = old.map((entry) => lineOf(entry, bot.name))
    const { text, usage } = await generateText({
      model,
      system: SUMMARY_INSTRUCTIONS[currentLanguage()],
      prompt: [bot.summary && `已有摘要：\n${bot.summary}`, `新增对话：\n${lines.join('\n')}`]
        .filter(Boolean)
        .join('\n\n'),
      headers: sessionHeaders(botId),
      abortSignal,
    })
    const counted = usageOf(usage)
    if (counted)
      store.addUsage({ at: Date.now(), runId, transcriptId: botId, botId, model: modelIdOf(model), ...counted })
    store.updateBot(botId, { summary: text.trim(), summarizedUpTo: lastFolded.seq })
    return { ...skipped, folded: old.length }
  }

  /** What a chat turn of this bot sends the model, built from the store as it is now. */
  function chatInput(botId: string, routing = false) {
    const state = store.get()
    const bot = state.bots[botId]
    const entries = store.range(botId, bot.summarizedUpTo + 1)
    const current = limits()
    const tasksOfBot = store.tasksRequestedBy(botId, RECENT_TASKS + current.endedTasksShown)
    const main = modelName(getModel())
    const model = bot.model?.model ?? main
    const mcpConfigured = options.mcp.configured()
    const sections = systemSections(state, store.sidebar(), bot, mcpConfigured, {
      main,
      chat: bot.model,
      tasks: bot.taskModel,
      accounts: options.models.accounts(),
    })
    const link = platform ? (options.platformLink?.() ?? null) : null
    // the main bot stands in for the butler only once the plugin is installed: without it a chat reads as the stock one
    const isHub = link !== null && platform?.routingHubBotId() === botId
    const note = turnNote(tasksOfBot, current.endedTasksShown, isHub ? (platform?.pendingRoutings() ?? []) : [])
    const messages: ModelMessage[] = [
      ...toMessages(botId, entries, state, workspace),
      { role: 'user', content: routing ? `${note}\n\n${ROUTING_TURN_RULE}` : note },
    ]
    const api: PlatformApi | null = link
      ? {
          board: () => link.board(),
          directory: () => link.directory(),
          userId: () => link.userId(),
          sendDelegation: (draft) => link.sendDelegation(draft),
          remind: (id) => link.remindDelegation(id),
          adminGet: (path) => link.adminGet(path),
          adminPost: (path, body) => link.adminPost(path, body),
        }
      : null
    // a turn opened to route can only route: with its other tools in hand the bot did the delegated work itself, before the user clicked 开工
    const tools: ToolSet = routing
      ? (platform?.routingTools() ?? {})
      : {
          ...chatTools({ botId, store, emit, tasks, limits: current, models: options.models }),
          ...modelTools({ botId, store, emit, choices: options.models, onBotModels: showModels }),
          ...skillChatTools({ botId, store, skills: options.skills }),
          ...dutyTools({ botId, store, emit }),
          ...mcpChatTools({ botId, store, configured: mcpConfigured }),
          ...historyTools(store, current),
          // 接待委派是平台管家的职责：别的 bot 不拿到 assign/reject 工具，待路由的清单也只进它的系统记录
          ...(isHub ? (platform?.routingTools() ?? {}) : {}),
          ...(api && link?.butlerBotId() === botId ? butlerTools(api) : {}),
          ...(api && link?.role() === 'admin' && link.adminBotId() === botId ? adminTools(api) : {}),
        }
    const parts = { model, windowTokens: options.windowTokensOf(model), sections, entries, messages, tools }
    const context = describeContext(
      { ...parts, ...recentWindow() },
      tokensPerChar.get(botId) ?? GUESSED_TOKENS_PER_CHAR,
    )
    return { system: joinSections(sections), messages, tools, context }
  }

  /** One turn: record the inputs, let the model work with tools, and stream every paragraph it writes as its own message. */
  async function run(botId: string, inputs: EntryInput[], routing = false) {
    const main = getModel()
    if (!main) throw new NoKeyError()
    const brain = store.get().bots[botId]
    if (!brain) throw new Error(strings().harness.unknownBot(botId))
    const read = inputs.map((input) => store.append(botId, input))
    for (const entry of read) emit({ kind: 'entry', botId, entry })
    const runId = newId('run')
    emit({ kind: 'busy', botId, busy: true, runId })
    const stop = new AbortController()
    replies.set(botId, { runId, stop })
    try {
      const compaction = await compact(botId, main, runId, stop.signal)
      const { system, messages, tools, context } = chatInput(botId, routing)
      let counted: ContextView = context
      emit({ kind: 'context', botId, context })
      const maxSteps = limits().chatSteps
      const { finishReason } = await runTurn({
        store,
        botId,
        transcriptId: botId,
        runId,
        model: runModel(main, brain.model, options.models),
        system,
        messages,
        tools,
        maxSteps,
        silenceSeconds: limits().modelSilenceSeconds,
        stopSignal: stop.signal,
        onStreaming: (text) => emit({ kind: 'streaming', botId, text }),
        onEntry: (entry) => emit({ kind: 'entry', botId, entry }),
        onActivity: (activity) => emit({ kind: 'activity', botId, activity }),
        trace: {
          title: strings().harness.chat.traceTitle,
          inputs: read.map((entry) => lineOf(entry, brain.name)),
          compaction,
        },
        onTrace: (trace) => {
          emit({ kind: 'trace', botId, trace })
          const usage = trace.steps[0]?.usage
          if (!usage || counted.measured) return
          counted = withMeasure(counted, usage)
          tokensPerChar.set(botId, counted.tokensPerChar)
          emit({ kind: 'context', botId, context: counted })
        },
      })
      if (isDebug) emit({ kind: 'context', botId, context: chatInput(botId, routing).context }) // with this turn's reply in it
      if (finishReason === 'tool-calls') throw new Error(strings().harness.chat.outOfSteps(maxSteps))
    } catch (error) {
      if (!stop.signal.aborted) throw error
    } finally {
      replies.delete(botId)
      emit({ kind: 'busy', botId, busy: false, runId })
    }
  }

  /** Turns of the same bot run one after another; different bots run in parallel. Inputs are read when the turn starts. */
  function enqueue(botId: string, next: () => { inputs: EntryInput[]; routing: boolean }): Promise<void> {
    track(botId, 1)
    const turn = (queues.get(botId) ?? Promise.resolve())
      .catch(() => undefined) // a failed turn has already reported its error; the next one runs regardless
      .then(() => {
        const { inputs, routing } = next()
        return run(botId, inputs, routing)
      })
      .then(
        () => undefined,
        (error: unknown) => emit({ kind: 'error', botId, ...describeError(error) }),
      )
      .finally(() => track(botId, -1))
    queues.set(botId, turn)
    return turn
  }

  /**
   * Inputs that arrive while a turn runs wait for the next turn, which reads them all at once: a burst gets one reply.
   * They are recorded only when that turn starts; recorded earlier, they would land between the paragraphs of the
   * running reply, and the model would take them as already answered.
   */
  function deliver(botId: string, input: EntryInput): Promise<void> {
    const waiting = batches.get(botId)
    const batch = waiting ? { ...waiting, inputs: [...waiting.inputs, input] } : openBatch(botId, [input])
    batches.set(botId, batch)
    if (batch.isShown && input.kind === 'user') emit({ kind: 'queued', botId, texts: queuedTexts(batch.inputs) })
    return batch.turn
  }

  /** A turn that reads what is already recorded (the answer to an install card): the waiting turn, or a new one. */
  function wake(botId: string): Promise<void> {
    return (batches.get(botId) ?? openBatch(botId, [])).turn
  }

  /** A turn opened to route the delegations waiting for a decision: it has the routing tools only, so the bot cannot do their work itself. */
  function wakeToRoute(botId: string): Promise<void> {
    return (batches.get(botId) ?? openBatch(botId, [], true)).turn
  }

  /** The next turn of this bot, which later inputs join until it starts. */
  function openBatch(botId: string, inputs: EntryInput[], routing = false): Batch {
    const isShown = Boolean(inFlight.get(botId))
    const turn = enqueue(botId, () => {
      const batch = batches.get(botId)
      batches.delete(botId)
      const read = batch?.inputs ?? []
      if (batch?.isShown && queuedTexts(read).length) emit({ kind: 'queued', botId, texts: [] })
      // a routing turn stays routing-only while nothing else joined it: a user's message is answered with every tool
      return { inputs: read, routing: Boolean(batch?.routing) && read.length === 0 }
    })
    const batch = { inputs, turn, isShown, routing }
    batches.set(botId, batch)
    return batch
  }

  /** How many entries a chat sends verbatim; past twice as many, the older ones are folded into the bot's summary. */
  function recentWindow() {
    const keepRecent = limits().recentEntries
    return { keepRecent, compactAbove: keepRecent * 2 }
  }

  /** What its panel shows of the models it works with. */
  function botModels(botId: string): BotModels {
    const main = getModel()
    const bot = store.get().bots[botId]
    const shown = (choice: ModelChoice | undefined) =>
      choice ? { model: choice.model, isGone: options.models.modelOf(choice) === null } : null
    return { main: main && modelIdOf(main), chat: shown(bot?.model), tasks: shown(bot?.taskModel) }
  }

  function showModels(botId: string) {
    emit({ kind: 'models', botId, models: botModels(botId) })
  }

  function quoteOf(botId: string, seq: number): Quote {
    const [entry] = store.range(botId, seq, seq)
    const text = entry && quotedText(entry)
    if (text === undefined) throw new Error(strings().harness.chat.quoteMissing)
    return { seq, text: clip(text, QUOTE_CHARS) }
  }

  function miniAppRef(botId: string, id: string, isSentByApp: boolean) {
    const app = miniAppOf(store, botId, id)
    return { id, name: app.name, version: latestVersion(app).version, isSentByApp }
  }

  return {
    send(
      botId: string,
      text: string,
      files: AttachmentFile[] = [],
      quoteSeq: number | null = null,
      miniAppId: string | null = null,
    ) {
      const quote = quoteSeq === null ? undefined : quoteOf(botId, quoteSeq)
      const miniApp = miniAppId === null ? undefined : miniAppRef(botId, miniAppId, false)
      const attachments = saveAttachments(workspace, files)
      return deliver(botId, {
        kind: 'user',
        text,
        ...(attachments.length ? { attachments } : {}),
        ...(quote ? { quote } : {}),
        ...(miniApp ? { miniApp } : {}),
      })
    },
    /** nengyongbot.ask: the page sends its bot a message in the user's name, marked as coming from it. */
    askFromMiniApp(botId: string, miniAppId: string, text: string) {
      return deliver(botId, { kind: 'user', text, miniApp: miniAppRef(botId, miniAppId, true) })
    },
    startRoutine: tasks.startRoutine,
    /** For debug mode: null for a bot the harness does not know (yet). */
    context: (botId: string): ContextView | null => (store.get().bots[botId] ? chatInput(botId).context : null),
    setDebug(isOn: boolean) {
      isDebug = isOn
    },
    /** Deletes a bot let go, with everything the harness keeps of it. */
    deleteBot(botId: string) {
      const bot = store.get().bots[botId]
      if (!bot) throw new Error(strings().harness.unknownBot(botId))
      if (store.get().roster.includes(botId)) throw new Error(strings().harness.botNotDismissed)
      replies.get(botId)?.stop.abort()
      batches.delete(botId)
      tasks.stopBot(botId)
      tokensPerChar.delete(botId)
      for (const app of bot.miniApps)
        fs.rmSync(workspace.resolve(miniAppFolder(app.id)), { recursive: true, force: true })
      options.skills.removeBot(botId)
      store.deleteBot(botId)
    },
    startWaitingTasks: tasks.startWaiting,
    botModels,
    /** The main model or the accounts changed: every bot's panel shows what it runs on now. */
    modelsChanged() {
      for (const botId of store.get().roster) showModels(botId)
    },
    /**
     * The user answered an install card in this bot's chat. The answer is recorded at once, not with the next turn: the
     * card shows it from then on, whatever becomes of that turn, in which the bot reads it and says so.
     */
    answerSkillOffer(botId: string, offer: string, names: string[]) {
      const answered = options.skills.answer(botId, offer, names)
      const entry = store.append(botId, { kind: 'skill-answer', offer, ...answered })
      emit({ kind: 'entry', botId, entry })
      void wake(botId)
    },
    /** The user answered a duty card in this bot's chat: recorded at once, like an install card's answer, then the bot reads it. */
    answerDutyOffer(botId: string, offer: string, isAccepted: boolean, isReviewOn: boolean) {
      const entry = store.append(botId, answerDutyOffer(store, emit, botId, offer, isAccepted, isReviewOn))
      emit({ kind: 'entry', botId, entry })
      void wake(botId)
    },
    setDutyReview: (botId: string, isOn: boolean) => setReview(store, emit, botId, isOn),
    /**
     * The user lets an ask in this bot's chat go without answering it: it stops waiting, and the bot reads that at its
     * next turn, it is not woken for it. isIgnored false takes that back.
     */
    ignoreAsk(botId: string, seq: number, isIgnored: boolean) {
      if (!isIgnored) {
        store.unignoreAsk(botId, seq)
        options.emit({ kind: 'unignored', botId, seq })
        options.emit({ kind: 'decisions', botId, count: store.decisionCount(botId) })
        return
      }
      if (!store.decisions(botId).some((decision) => decision.seq === seq))
        throw new Error(strings().harness.askNotWaiting)
      emit({ kind: 'entry', botId, entry: store.append(botId, { kind: 'ask-ignored', ask: seq }) })
    },
    /**
     * Stops the turn the user saw running, keeping what it wrote so far; a stop that comes after that turn ended leaves
     * the next one alone. Messages queued behind it still get their turn.
     */
    stopReply(botId: string, runId: string) {
      const running = replies.get(botId)
      if (running?.runId === runId) running.stop.abort()
    },
    stopTask(botId: string, taskId: string) {
      if (store.task(taskId)?.botId !== botId) throw new Error(strings().harness.noRunningTask(taskId))
      tasks.stop(taskId)
    },
    platform,
    /** 发起方收到的委派结论走这里：一条 task-result 进发布 bot 的聊天，复用现有投递。 */
    deliverEntry: deliver,
    /** 平台管家：装插件时创建，卸载时移除；预置职责跟着版本走，开机时把没被用户定过的那份换成最新文案。 */
    createButler() {
      const purpose = strings().harness.butler.purpose
      const existing = store.get().bots[BUTLER_ID]
      if (existing) {
        // version 1 is the preset itself, in whatever wording ships now; a later version was agreed with the user and stays theirs
        if (existing.duty.version !== 1 || existing.duty.purpose === purpose) return BUTLER_ID
        store.updateBot(BUTLER_ID, { duty: { ...existing.duty, purpose } })
        emit({
          kind: 'entry',
          botId: BUTLER_ID,
          entry: store.append(BUTLER_ID, { kind: 'bot', text: strings().harness.butler.upgraded }),
        })
        return BUTLER_ID
      }
      const bot: NewBot = { id: BUTLER_ID, name: strings().harness.butler.name, shape: 'bell', color: '#4A8CFF' }
      store.addBot(bot, strings().harness.butler.purpose)
      store.updateBot(BUTLER_ID, { duty: { ...store.get().bots[BUTLER_ID].duty, version: 1 } }) // 职责是预置的，不走定职责流程
      emit({ kind: 'bot-created', bot })
      emit({
        kind: 'entry',
        botId: BUTLER_ID,
        entry: store.append(BUTLER_ID, { kind: 'bot', text: strings().harness.butler.greeting }),
      })
      return BUTLER_ID
    },
    removeButler() {
      if (!store.get().bots[BUTLER_ID]) return
      runner.current?.stopBot(BUTLER_ID)
      batches.delete(BUTLER_ID)
      store.update((s) => ({ ...s, roster: s.roster.filter((id) => id !== BUTLER_ID) }))
      store.deleteBot(BUTLER_ID)
      // the sidebar syncs its bots back into the roster on every save, so it has to drop the deleted one itself
      emit({ kind: 'bot-deleted', botId: BUTLER_ID })
    },
  }
}

const modelName = (model: ModelObject | null) => (model === null ? strings().harness.chat.noModel : modelIdOf(model))

/** An entry that can change which asks of a chat wait on the user: an ask, an answer to a card, an ignore, a user message. */
function settlesOrAsks(entry: Entry): boolean {
  return (
    entry.kind === 'user' ||
    entry.kind === 'duty-answer' ||
    entry.kind === 'skill-answer' ||
    entry.kind === 'ask-ignored' ||
    askOf(entry) !== undefined
  )
}
