import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { MAIN_BOT, type Bot } from '../../shared/bot'
import type { Entry } from '../../shared/bridge'
import { createDemoBridge } from '../demo/demoBridge'
import { DEMO_SIDEBAR } from '../demo/demoData'
import { EMPTY_THREAD, type Thread } from '../harnessState'
import { NavigationContext } from '../NavigationContext'
import { ChatView } from './ChatView'
import { createDrafts } from './drafts'
import { createStreamedReplies } from './streamedReplies'

afterEach(cleanup)
// jsdom loads no Tailwind: the box needs its line height to tell one line from several
document.head.insertAdjacentHTML('beforeend', '<style>[role="textbox"] { line-height: 24px }</style>')

function renderChat(entries: Entry[], queued: string[] = []) {
  const drafts = createDrafts()
  const streamedReplies = createStreamedReplies()
  const bridge = createDemoBridge()
  const onSend = vi.fn(() => true)
  const navigation = {
    openBot: vi.fn(),
    openFlow: vi.fn(),
    openSkill: vi.fn(),
    openSkillFiles: vi.fn(),
    openMiniApp: vi.fn(),
    openTask: vi.fn(),
  }
  const view = (thread: Thread, bot: Bot) => (
    <NavigationContext value={navigation}>
      <ChatView
        bot={bot}
        sidebar={DEMO_SIDEBAR}
        thread={thread}
        streamedReplies={streamedReplies}
        sendKey="enter"
        attachmentUrl={(path) => path}
        onOpenFile={() => {}}
        onSend={onSend}
        onStopReply={() => {}}
        onDelete={() => {}}
        thumbUrl={() => ''}
        viewing={undefined}
        drafts={drafts}
        island={() => null}
        isPanelOpen={false}
        onTogglePanel={() => {}}
        onIgnoreAsk={async () => true}
        bridge={bridge}
      />
    </NavigationContext>
  )
  const initial = { ...EMPTY_THREAD, entries, queued }
  const { rerender } = render(view(initial, MAIN_BOT))
  return {
    user: userEvent.setup(),
    drafts,
    onSend,
    update: (entries: Entry[], queued: string[] = [], bot = MAIN_BOT) =>
      rerender(view({ ...initial, entries, queued }, bot)),
  }
}

it('recalls user and queued text while skipping replies and attachment-only messages', async () => {
  const { user } = renderChat(
    [
      { kind: 'user', seq: 1, at: 1, text: '第一条' },
      { kind: 'bot', seq: 2, at: 2, text: 'Bot 的回复' },
      { kind: 'user', seq: 3, at: 3, text: '', attachments: ['uploads/note.txt'] },
      { kind: 'from-bot', seq: 4, at: 4, from: 'secretary', text: '其他 Bot 的任务' },
      { kind: 'user', seq: 5, at: 5, text: '最近一条' },
    ],
    ['排队的第一条', '排队的第二条'],
  )
  const input = screen.getByRole('textbox')
  await user.click(input)
  await user.keyboard('{arrowup}')
  expect(input).toHaveTextContent('排队的第二条')
  await user.keyboard('{arrowup}')
  expect(input).toHaveTextContent('排队的第一条')
  await user.keyboard('{arrowup}')
  expect(input).toHaveTextContent('最近一条')
  await user.keyboard('{arrowup}{arrowup}')
  expect(input).toHaveTextContent('第一条')
})

it('starts browsing the new bot history after switching bots and keeps their drafts separate', async () => {
  const { user, update, drafts } = renderChat([{ kind: 'user', seq: 1, at: 1, text: '主 Bot 的历史' }])
  const other = DEMO_SIDEBAR.bots.find((bot) => bot.id !== MAIN_BOT.id)
  if (!other) throw new Error('The demo needs a second bot')
  await user.click(screen.getByRole('textbox'))
  await user.keyboard('{arrowup}')
  update([{ kind: 'user', seq: 1, at: 1, text: '另一个 Bot 的历史' }], [], other)
  const input = screen.getByRole('textbox')
  await user.click(input)
  await user.keyboard('{arrowup}')
  expect(input).toHaveTextContent('另一个 Bot 的历史')
  expect(drafts.of(MAIN_BOT.id).text).toBe('主 Bot 的历史')
  expect(drafts.of(other.id).text).toBe('另一个 Bot 的历史')
})

it('keeps the browsing position stable when a newer message arrives', async () => {
  const entries: Entry[] = [
    { kind: 'user', seq: 1, at: 1, text: '较早的' },
    { kind: 'user', seq: 2, at: 2, text: '原来最新的' },
  ]
  const { user, update } = renderChat(entries)
  const input = screen.getByRole('textbox')
  await user.click(input)
  await user.keyboard('{arrowup}')
  update([...entries, { kind: 'user', seq: 3, at: 3, text: '新来的' }])
  await user.keyboard('{arrowup}')
  expect(input).toHaveTextContent('较早的')
  await user.keyboard('{arrowdown}{arrowdown}{arrowup}')
  expect(input).toHaveTextContent('新来的')
})

it('does not restore the old attachments and quote when a message is recalled and sent', async () => {
  const { user, onSend } = renderChat([
    { kind: 'bot', seq: 1, at: 1, text: '旧问题' },
    {
      kind: 'user',
      seq: 2,
      at: 2,
      text: '以前的回答',
      quote: { seq: 1, text: '旧问题' },
      attachments: ['uploads/old.txt'],
    },
  ])
  await user.click(screen.getByRole('textbox'))
  await user.keyboard('{arrowup}{enter}')
  expect(onSend).toHaveBeenCalledWith('以前的回答', [], null)
})

it('recalls a message sent several times in a row once', async () => {
  const { user } = renderChat([
    { kind: 'user', seq: 1, at: 1, text: '更早的' },
    { kind: 'user', seq: 2, at: 2, text: '继续' },
    { kind: 'user', seq: 3, at: 3, text: '继续' },
  ])
  const input = screen.getByRole('textbox')
  await user.click(input)
  await user.keyboard('{arrowup}{arrowup}')
  expect(input).toHaveTextContent('更早的')
})

it('does not recall what a mini app sent for the user', async () => {
  const { user } = renderChat([
    { kind: 'user', seq: 1, at: 1, text: '自己写的' },
    {
      kind: 'user',
      seq: 2,
      at: 2,
      text: '记录今天的训练',
      miniApp: { id: 'app', name: '训练记录', version: 1, isSentByApp: true },
    },
  ])
  const input = screen.getByRole('textbox')
  await user.click(input)
  await user.keyboard('{arrowup}')
  expect(input).toHaveTextContent('自己写的')
})
