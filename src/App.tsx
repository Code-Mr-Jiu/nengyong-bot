import { AnimatePresence, MotionConfig } from 'motion/react'
import { useReducer, useState } from 'react'
import { z } from 'zod'
import { BotId, MAIN_BOT_ID, secretary } from '../shared/bot'
import { isUnfinished, type NengyongBotBridge } from '../shared/bridge'
import { latestVersion, type MiniApp } from '../shared/miniApp'
import type { SidebarState } from '../shared/sidebar'
import { BotPanel } from './bot/BotPanel'
import { BotActivityContext, useBotActivities } from './bot/botActivity'
import { PanelFrame } from './bot/PanelFrame'
import { PanelWidth } from './bot/PanelResizer'
import { usePanelNav } from './bot/usePanelNav'
import { ChatView } from './chat/ChatView'
import { createDrafts, fillWith } from './chat/drafts'
import { PairingDialog } from './devices/PairingDialog'
import { BotIsland } from './island/BotIsland'
import { useIslandNotices } from './island/useIslandNotices'
import { LibraryDialog } from './library/LibraryDialog'
import { MiniAppHost } from './miniApp/MiniAppHost'
import { EMPTY_RUNS, miniAppRuns, rectOf } from './miniApp/miniAppRuns'
import { NavigationContext, type TaskRef } from './NavigationContext'
import { TasksContext } from './TasksContext'
import { Onboarding } from './onboarding/Onboarding'
import { PlatformContext } from './platform/PlatformContext'
import { PlatformDialog } from './platform/PlatformDialog'
import { noticeText } from '../shared/platform/view'
import { Preferences } from './preferences'
import { SettingsDialog } from './settings/SettingsDialog'
import { UpdatePopup } from './settings/UpdatePopup'
import { popupOf } from './settings/updateState'
import { useSettings } from './settings/useSettings'
import { useUpdate } from './settings/useUpdate'
import { Sidebar } from './sidebar/Sidebar'
import { SkillFilesDialog, type SkillFilesTarget } from './skills/SkillFilesDialog'
import { SkillsContext } from './skills/SkillsContext'
import { useSkillUpload } from './skills/useSkillUpload'
import { COLLAPSED_RAIL_WIDTH, RAIL_WIDTH, SidebarWidth } from './sidebar/sidebarLayout'
import {
  addUnread,
  createBot,
  dismissBot,
  forgetBot,
  INITIAL_SIDEBAR,
  markSeen,
  markUnseenAsSeen,
  placeBot,
  renameBot,
  restoreBot,
  setBotAvatar,
  setBotLook,
  setBotOutfit,
  setUnread,
  togglePin,
  withoutExpired,
} from './sidebar/sidebarState'
import { useDocumentTheme } from './ui/useDocumentTheme'
import { usePersistentState } from './ui/usePersistentState'
import { useWindowFocus } from './ui/useWindowFocus'
import { useHarness } from './useHarness'
import { strings } from '../shared/strings'

// any well-formed id is accepted: it may be a bot created in the app; the lookup below falls back when it is gone
const StoredBotId = BotId.catch(MAIN_BOT_ID)
const Closed = z.boolean().catch(false)

interface Props {
  bridge: NengyongBotBridge
  initialSidebar?: SidebarState // the saved one, or the demo's pre-filled one
  needsOnboarding?: boolean // the onboarding has not run yet: it comes first
}

export function App({ bridge, initialSidebar = INITIAL_SIDEBAR, needsOnboarding = false }: Props) {
  const [botId, setBotId] = usePersistentState('botId', StoredBotId)
  const [collapsed, setCollapsed] = usePersistentState('sidebarCollapsed', Closed)
  const [sidebarWidth, setSidebarWidth] = usePersistentState('sidebarWidth', SidebarWidth)
  const [panelOpen, setPanelOpen] = usePersistentState('panelOpen', Closed)
  const panelNav = usePanelNav(() => setPanelOpen(true))
  const [skillFiles, setSkillFiles] = useState<SkillFilesTarget | null>(null)
  const [libraryFile, setLibraryFile] = useState<{ botId: string; path: string } | null>(null)
  const [drafts] = useState(createDrafts)
  const [sidebar, setSidebar] = useState(() => {
    const now = Date.now()
    return markUnseenAsSeen(withoutExpired(initialSidebar, now), now)
  })
  const [onboarding, setOnboarding] = useState<'deciding' | 'hired' | null>(needsOnboarding ? 'deciding' : null)
  const [panelWidth, setPanelWidth] = usePersistentState('panelWidth', PanelWidth)
  const [preferences, setPreferences] = usePersistentState('preferences', Preferences)
  const [miniAppRunsState, dispatchMiniAppRuns] = useReducer(miniAppRuns, EMPTY_RUNS)
  const theme = useDocumentTheme(preferences.theme)
  const activity = useBotActivities()
  const notices = useIslandNotices()
  const [platformOpen, setPlatformOpen] = useState(false)

  const openPlatform = () => {
    setPlatformOpen(true)
    harness.platform.dispatch({ kind: 'platform-read' })
    // 名录、任务板、流程库只在首次连上时拉过；打开对话框时补一次新的，避免错过事件后一直显示旧缓存
    void harness.platform.refresh()
    void harness.platform.loadDirectory().catch(() => undefined)
    void harness.platform.loadBoard().catch(() => undefined)
    void harness.platform.loadFlows('').catch(() => undefined)
  }

  const bots = sidebar.bots
  const bot = bots.find((candidate) => candidate.id === botId) ?? bots[0] // falls back if the selected bot was deleted; the main bot always exists

  const openBot = (id: string) => {
    const now = Date.now()
    setBotId(id)
    panelNav.showList()
    setSidebar((state) => markSeen(setUnread(state, id, false), [bot.id, id], now))
    notices.seen(id)
  }
  const revealOf = ({ ref }: SkillFilesTarget) =>
    ref.kind === 'installed' ? () => bridge.revealSkill(ref.botId, ref.name) : undefined
  const fill = (id: string, text: string) => drafts.edit(id, fillWith(text))
  // a reply links a file by its absolute path; the dialog knows it by its path in the library, as the panel lists it
  const openLibraryFile = (botId: string, path: string) =>
    bridge.readLibraryFile(path).then(
      (file) => setLibraryFile({ botId, path: file.path }),
      (error) => harness.reportFailure(strings().app.failures.openFile, error),
    )
  const harness = useHarness(bridge, {
    activeId: bot.id,
    sidebar,
    canSave: onboarding !== 'deciding',
    isDebug: preferences.isDebug,
    onBotCreated: (created) => setSidebar((state) => createBot(state, created)),
    onBotRenamed: (id, name) => setSidebar((state) => renameBot(state, id, name)),
    onBotMoved: (id, section) => setSidebar((state) => placeBot(state, id, section)),
    onBotDismissed: (id) => {
      const at = Date.now() // outside the updater so StrictMode replays stay pure
      setSidebar((state) => dismissBot(state, id, at))
    },
    onBotDeleted: (id) => setSidebar((state) => forgetBot(state, id)),
    onEntry: (id, entry, before) => {
      if (entry.kind === 'bot' && (id !== bot.id || !document.hasFocus())) setSidebar((state) => addUnread(state, id))
      notices.onEntry(id, bot.id, entry, before, preferences.isDebug)
    },
    onTrace: (id, trace, before) => {
      if (preferences.isDebug) notices.onTrace(id, bot.id, trace, before)
    },
    onBusy: activity.onBusy,
    onOpenBot: openBot,
    onOpenPlatform: openPlatform,
    onPlatformNotice: (notice) => notices.onPlatform(noticeText(notice)),
  })
  const settings = useSettings(bridge, !needsOnboarding, harness.reportFailure)
  useWindowFocus(() => setSidebar((state) => setUnread(state, bot.id, false)))
  const update = useUpdate(bridge)
  const updatePopup = popupOf(update.state)
  const busyBots = bots
    .filter(({ id }) => harness.thread(id).progress || harness.thread(id).panel.tasks.some(isUnfinished))
    .map(({ name }) => name)
  const thread = harness.thread(bot.id)
  const skillUpload = useSkillUpload(bot.id, bridge)
  const platformContext = {
    bridge,
    statusOf: (delegationId: string) =>
      harness.platform.state.board?.received.find((delegation) => delegation.id === delegationId),
    onReject: (delegationId: string, reason: string) => {
      void harness.platform
        .rejectDelegation(delegationId, reason)
        .then(() => harness.platform.loadBoard())
        .catch(() => undefined)
    },
    autoStart: harness.platform.state.view?.autoStart ?? false,
  }
  const openMiniApp = (miniAppId: string, from: Element) =>
    dispatchMiniAppRuns({ kind: 'open', botId: bot.id, miniAppId, at: Date.now(), origin: rectOf(from) })
  const thumbUrl = (app: MiniApp) => bridge.miniAppUrl(bot.id, app.id, latestVersion(app).version, app.dataAt)
  const front = miniAppRunsState.runs.find((run) => run.status === 'front')
  const viewing = front?.botId === bot.id ? thread.panel.miniApps.find((app) => app.id === front.miniAppId) : undefined
  const navigation = {
    openBot,
    openFlow: panelNav.openFlow,
    openSkill: panelNav.openSkill,
    openSkillFiles: setSkillFiles,
    openMiniApp,
    openTask(ref: TaskRef | null) {
      if (ref && ref.botId !== bot.id) openBot(ref.botId)
      panelNav.openTask(ref)
      if (ref) harness.loadProcess(ref.botId, ref.taskId)
    },
  }

  return (
    <MotionConfig reducedMotion="user">
      <BotActivityContext value={activity.activities}>
        <NavigationContext value={navigation}>
          <TasksContext value={harness.tasks}>
            <SkillsContext value={{ reader: bridge, manager: bridge, upload: skillUpload }}>
              <div inert={onboarding !== null} className="flex min-h-0 flex-1 overflow-hidden">
                <Sidebar
                  activeId={bot.id}
                  sidebar={sidebar}
                  isMac={bridge.isMac}
                  thread={harness.thread}
                  onSidebarChange={setSidebar}
                  collapsed={collapsed}
                  width={sidebarWidth}
                  onSelect={openBot}
                  onToggle={() => setCollapsed((isCollapsed) => !isCollapsed)}
                  onUsage={() => settings.open('usage')}
                  onSettings={() => settings.open('model')}
                  onLayout={(next) => {
                    setCollapsed(next.collapsed)
                    if (!next.collapsed) setSidebarWidth(next.width)
                  }}
                  platformEntry={{
                    installed: harness.platform.state.view?.isInstalled === true,
                    unread: harness.platform.state.unread,
                  }}
                  onOpenPlatform={openPlatform}
                />
                <PlatformContext value={platformContext}>
                  <ChatView
                    bot={bot}
                    sidebar={sidebar}
                    thread={thread}
                    streamedReplies={harness.streamedReplies}
                    bubbleColor={preferences.accent === 'bot' ? bot.color : undefined}
                    sendKey={preferences.sendKey}
                    attachmentUrl={bridge.attachmentUrl}
                    onOpenFile={(path) => openLibraryFile(bot.id, path)}
                    onSend={(text, files, quoteSeq) => harness.send(bot.id, text, files, quoteSeq, viewing?.id ?? null)}
                    onStopReply={() => harness.stopReply(bot.id)}
                    onDelete={(seqs) => harness.deleteMessages(bot.id, seqs)}
                    thumbUrl={thumbUrl}
                    viewing={viewing}
                    drafts={drafts}
                    island={(decisions) => (
                      <BotIsland
                        bot={bot}
                        bots={bots}
                        entries={thread.entries}
                        tasks={thread.panel.tasks}
                        processes={thread.processes}
                        flows={thread.panel.flows}
                        isBusy={Boolean(thread.progress)}
                        isDebug={preferences.isDebug}
                        context={thread.context}
                        traces={thread.traces}
                        notice={notices.current}
                        onDismissNotice={notices.dismiss}
                        onOpenPlatform={openPlatform}
                        onDebugChange={(isDebug) => setPreferences((current) => ({ ...current, isDebug }))}
                        decisions={decisions}
                        accent={preferences.accent === 'bot' ? bot.color : undefined}
                        onAnswerDuty={(offer, isAccepted, isReviewOn) =>
                          bridge.answerDutyOffer(bot.id, offer, isAccepted, isReviewOn)
                        }
                      />
                    )}
                    isPanelOpen={panelOpen}
                    onTogglePanel={() => setPanelOpen((isOpen) => !isOpen)}
                    onIgnoreAsk={(seq, isIgnored) => harness.ignoreAsk(bot.id, seq, isIgnored)}
                    onUploadSkill={(kind) => {
                      panelNav.openSkills()
                      void skillUpload?.pick(kind)
                    }}
                    bridge={bridge}
                  />
                </PlatformContext>
                <PanelFrame
                  isOpen={panelOpen}
                  width={panelWidth}
                  sidebarWidth={collapsed ? COLLAPSED_RAIL_WIDTH : RAIL_WIDTH + sidebarWidth}
                  onCommit={setPanelWidth}
                  onClose={() => setPanelOpen(false)}
                >
                  <BotPanel
                    key={bot.id}
                    bot={bot}
                    entries={thread.entries}
                    panel={thread.panel}
                    tab={panelNav.tab}
                    task={panelNav.task}
                    ability={panelNav.ability}
                    onTab={panelNav.changeTab}
                    onAbility={panelNav.setAbility}
                    onFill={(text) => fill(bot.id, text)}
                    miniAppRuns={miniAppRunsState.runs.filter((run) => run.botId === bot.id)}
                    thumbUrl={thumbUrl}
                    onToggleRoutine={(routineId, isEnabled) => harness.setRoutineEnabled(bot.id, routineId, isEnabled)}
                    onReview={(isOn) => harness.setDutyReview(bot.id, isOn)}
                    onOpenLibraryItem={(path) => openLibraryFile(bot.id, path)}
                    onRename={(name) => setSidebar((state) => renameBot(state, bot.id, name))}
                    onPickLook={(look) => setSidebar((state) => setBotLook(state, bot.id, look))}
                    onPickAvatar={(avatar) => setSidebar((state) => setBotAvatar(state, bot.id, avatar))}
                    onPickOutfit={(outfit) => setSidebar((state) => setBotOutfit(state, bot.id, outfit))}
                    bots={bots}
                  />
                </PanelFrame>
              </div>
              <AnimatePresence>
                {skillFiles && (
                  <SkillFilesDialog
                    target={skillFiles}
                    reader={bridge}
                    onReveal={revealOf(skillFiles)}
                    onClose={() => setSkillFiles(null)}
                  />
                )}
              </AnimatePresence>
              <AnimatePresence>
                {libraryFile && (
                  <LibraryDialog
                    botId={libraryFile.botId}
                    botName={bots.find((candidate) => candidate.id === libraryFile.botId)?.name ?? libraryFile.botId}
                    library={harness.thread(libraryFile.botId).panel.library}
                    path={libraryFile.path}
                    reader={bridge}
                    onAsk={(text) => {
                      setLibraryFile(null)
                      fill(libraryFile.botId, text)
                    }}
                    onClose={() => setLibraryFile(null)}
                  />
                )}
              </AnimatePresence>
              <MiniAppHost
                runs={miniAppRunsState}
                dispatch={dispatchMiniAppRuns}
                bridge={bridge}
                threadOf={harness.thread}
                botName={(id) => bots.find((candidate) => candidate.id === id)?.name ?? id}
                onEditInChat={(run, app) => {
                  openBot(run.botId)
                  fill(run.botId, strings().app.editMiniApp(app.name))
                }}
              />
              {onboarding && (
                <Onboarding
                  modelServices={settings.modelServices}
                  onConnectModel={settings.connectDeepSeek}
                  onHire={async (choices) => {
                    setSidebar((state) => renameBot(state, MAIN_BOT_ID, choices.bossName))
                    const hired = await bridge.onboard(choices)
                    setSidebar((state) => togglePin(state, secretary().id))
                    setOnboarding('hired')
                    return hired
                  }}
                  onDone={() => setOnboarding(null)}
                  theme={theme}
                  onThemeChange={(theme) => setPreferences((current) => ({ ...current, theme }))}
                />
              )}
              <AnimatePresence>
                {settings.page && settings.modelServices && (
                  <SettingsDialog
                    initialPage={settings.page}
                    services={settings.modelServices}
                    onServicesChange={settings.setModelServices}
                    onClose={settings.close}
                    bridge={bridge}
                    bots={bots}
                    preferences={preferences}
                    onPreferencesChange={setPreferences}
                    limits={harness.limits}
                    onLimitsChange={harness.saveLimits}
                    devices={settings.devices}
                    dismissed={sidebar.dismissed}
                    onRestore={(id) => setSidebar((state) => restoreBot(state, id))}
                    onDelete={async (id) => {
                      await bridge.deleteBot(id)
                      setSidebar((state) => forgetBot(state, id))
                    }}
                    update={update.state}
                    busyBots={busyBots}
                    onCheckUpdate={update.check}
                    onInstallUpdate={update.install}
                  />
                )}
              </AnimatePresence>
              <AnimatePresence>
                {updatePopup && onboarding === null && (
                  <UpdatePopup
                    popup={updatePopup}
                    busyBots={busyBots}
                    onInstall={update.install}
                    onClose={update.closePopup}
                    onOpenNotes={() => {
                      update.closePopup()
                      settings.open('releases')
                    }}
                  />
                )}
              </AnimatePresence>
              <AnimatePresence>
                {settings.pairing && (
                  <PairingDialog key={settings.pairing.id} request={settings.pairing} bridge={bridge} />
                )}
              </AnimatePresence>
              <AnimatePresence>
                {platformOpen && onboarding === null && (
                  <PlatformDialog
                    bridge={bridge}
                    platform={harness.platform}
                    bots={bots}
                    flowsOf={(botId) => harness.thread(botId).panel.flows}
                    bioOf={(botId) => harness.thread(botId).panel.duty.purpose}
                    hasModel={settings.modelServices?.chat != null}
                    onOpenBot={openBot}
                    onClose={() => setPlatformOpen(false)}
                  />
                )}
              </AnimatePresence>
            </SkillsContext>
          </TasksContext>
        </NavigationContext>
      </BotActivityContext>
    </MotionConfig>
  )
}
