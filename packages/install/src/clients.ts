/** Install snippets for every supported AI client. Shared by the home hero and /docs pages. */

export const MCP_URL = 'https://mcp.1press.com/mcp';
export const SKILL_ZIP = 'https://1press.com/skills/1press.zip';
export const REPO = 'https://github.com/aptxaptx/1press';

export type ClientId =
  | 'claude-code'
  | 'claude'
  | 'chatgpt'
  | 'cursor'
  | 'vscode'
  | 'codex'
  | 'gemini'
  | 'windsurf'
  | 'any';

export interface ClientInstall {
  id: ClientId;
  label: string;
  mcp: string;
  skill: string;
}

const skillCli = (agent: string) => `npx skills add 1press/1press --agent ${agent}`;

export const CLIENTS: readonly ClientInstall[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    mcp: `claude mcp add --transport http 1press ${MCP_URL}`,
    skill: '/plugin marketplace add 1press/1press && /plugin install 1press@1press',
  },
  {
    id: 'claude',
    label: 'Claude',
    mcp: `Settings → Connectors → Add custom connector → ${MCP_URL}`,
    skill: `Settings → Capabilities → Skills → Upload ${SKILL_ZIP}`,
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    mcp: `Settings → Apps → Developer mode → Create app → ${MCP_URL}`,
    skill: `Settings → Skills → Upload ${SKILL_ZIP}`,
  },
  {
    id: 'cursor',
    label: 'Cursor',
    mcp: `{ "mcpServers": { "1press": { "url": "${MCP_URL}" } } }`,
    skill: skillCli('cursor'),
  },
  {
    id: 'vscode',
    label: 'VS Code',
    mcp: `code --add-mcp '{"name":"1press","type":"http","url":"${MCP_URL}"}'`,
    skill: skillCli('github-copilot'),
  },
  {
    id: 'codex',
    label: 'Codex',
    mcp: `codex mcp add 1press --url ${MCP_URL}`,
    skill: skillCli('codex'),
  },
  {
    id: 'gemini',
    label: 'Gemini',
    mcp: `gemini mcp add --transport http 1press ${MCP_URL}`,
    skill: skillCli('gemini-cli'),
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    mcp: `{ "mcpServers": { "1press": { "serverUrl": "${MCP_URL}" } } }`,
    skill: skillCli('windsurf'),
  },
  {
    id: 'any',
    label: 'Any MCP',
    mcp: MCP_URL,
    skill: 'npx skills add 1press/1press',
  },
] as const;
