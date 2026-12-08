import { AGY_CLI } from './agyCli'
import { CLAUDE_CLI, CODEBUDDY_CLI } from './claudeCli'
import type { CodingAgentCli } from './codingAgentCli'
import { CODEX_CLI } from './codexCli'
import { GEMINI_CLI } from './geminiCli'
import { KIMI_CLI } from './kimiCli'
import { OPENCODE_CLI } from './opencodeCli'
import { OMP_CLI, PI_CLI } from './piCli'

/** Every coding agent the app can drive, in the order the 工具 page lists them and a task is offered them. */
export const CODING_AGENT_CLIS: CodingAgentCli[] = [
  CLAUDE_CLI,
  CODEX_CLI,
  GEMINI_CLI,
  OPENCODE_CLI,
  KIMI_CLI,
  CODEBUDDY_CLI,
  PI_CLI,
  OMP_CLI,
  AGY_CLI,
]
