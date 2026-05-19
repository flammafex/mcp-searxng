const DEFAULT_SERVER_NAME = "mcp-searxng";

export function getServerName(): string {
  const configuredName = process.env.MCP_SERVER_NAME?.trim();
  return configuredName || DEFAULT_SERVER_NAME;
}

