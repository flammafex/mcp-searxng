import { getCurrentLogLevel } from "./logging.js";
import { packageVersion } from "./index.js";
import { getHttpSecurityConfig } from "./http-security.js";
import { getServerName } from "./server-info.js";
import { getAvailableToolNames, isWebUrlReadEnabled } from "./tool-access.js";

export function createConfigResource() {
  const security = getHttpSecurityConfig();
  const showFullConfig = !security.harden || security.exposeFullConfig;

  const config = {
    serverInfo: {
      name: getServerName(),
      version: packageVersion,
      description: "MCP server for SearXNG integration"
    },
    environment: {
      ...(showFullConfig
        ? { searxngUrl: process.env.SEARXNG_URL || "(not configured)" }
        : { searxngUrlConfigured: !!process.env.SEARXNG_URL }),
      hasAuth: !!(process.env.AUTH_USERNAME && process.env.AUTH_PASSWORD),
      hasProxy: !!(process.env.HTTP_PROXY || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.https_proxy),
      hasNoProxy: !!(process.env.NO_PROXY || process.env.no_proxy),
      nodeVersion: process.version,
      currentLogLevel: getCurrentLogLevel()
    },
    capabilities: {
      tools: getAvailableToolNames(),
      logging: true,
      prompts: true,
      resources: true,
      transports: process.env.MCP_HTTP_PORT ? ["stdio", "http"] : ["stdio"]
    }
  };

  return JSON.stringify(config, null, 2);
}

export function createHelpResource() {
  return `# SearXNG MCP Server Help

## Overview
This is a Model Context Protocol (MCP) server that provides web search capabilities through SearXNG and URL content reading functionality. Search tools now return rich structured payloads by default and support an explicit \`raw\` response mode.

## Available Tools

### 1. searxng_web_search
Performs web searches using the configured SearXNG instance.

**Parameters:**
- \`query\` (required): The search query string
- \`pageno\` (optional): Page number (default: 1)
- \`categories\` (optional): Restrict search to specific SearXNG categories
- \`engines\` (optional): Restrict search to specific SearXNG engines
- \`time_range\` (optional): Filter by time - "day", "month", or "year"
- \`language\` (optional): Language code like "en", "fr", "de" (default: "all")
- \`results_on_new_tab\` (optional): Set SearXNG's new-tab preference for this request
- \`image_proxy\` (optional): Proxy image results through SearXNG
- \`autocomplete\` (optional): Autocomplete backend to use when supported by the instance
- \`theme\` (optional): Theme name exposed by the target instance
- \`enabled_plugins\` / \`disabled_plugins\` (optional): Override SearXNG plugin selection
- \`enabled_engines\` / \`disabled_engines\` (optional): Override engine selection lists
- \`response_mode\` (optional): \`normalized\` (default) for a stable rich schema, or \`raw\` for a near-upstream SearXNG payload wrapper

### 2. searxng_news_headlines
Fetches recent headlines using SearXNG's \`news\` category with same-day recency by default.

**Parameters:**
- \`query\` (optional): Optional topic refinement. Defaults to \`headlines\`
- \`pageno\` (optional): Page number (default: 1)
- \`language\` (optional): Language code like "en", "fr", "de"
- \`max_results\` (optional): Maximum number of deduplicated headline results to return (default: 10)
- \`engines\`, \`enabled_engines\`, \`disabled_engines\` (optional): Engine selection controls
- \`response_mode\` (optional): \`normalized\` (default) or \`raw\`

### 3. searxng_image_search
Performs image-focused search using the \`images\` category.

**Parameters:**
- \`query\` (required): The image search query
- \`pageno\` (optional): Page number (default: 1)
- \`language\` (optional): Language code like "en", "fr", "de"
- \`time_range\` (optional): Filter by time - "day", "month", or "year"
- \`max_results\` (optional): Maximum number of deduplicated image results to return (default: 10)
- \`image_proxy\` (optional): Proxy image results through SearXNG
- \`engines\`, \`enabled_engines\`, \`disabled_engines\` (optional): Engine selection controls
- \`response_mode\` (optional): \`normalized\` (default) or \`raw\`

### 4. searxng_video_search
Performs video-focused search using the \`videos\` category.

**Parameters:**
- \`query\` (required): The video search query
- \`pageno\` (optional): Page number (default: 1)
- \`language\` (optional): Language code like "en", "fr", "de"
- \`time_range\` (optional): Filter by time - "day", "month", or "year"
- \`max_results\` (optional): Maximum number of deduplicated video results to return (default: 10)
- \`engines\`, \`enabled_engines\`, \`disabled_engines\` (optional): Engine selection controls
- \`response_mode\` (optional): \`normalized\` (default) or \`raw\`

### 5. searxng_research
Searches first, reads selected result pages, chunks the page Markdown, and returns ranked source evidence.

**Parameters:**
- \`query\` (required): The search query string
- \`pageno\` (optional): Page number (default: 1)
- \`categories\`, \`engines\` (optional): Restrict the search scope
- \`time_range\` (optional): Filter by time - "day", "month", or "year"
- \`language\` (optional): Language code like "en", "fr", "de"
- \`max_results\` (optional): How many top hits to fetch and analyze (default: 5, max: 10)
- \`max_chunks\` (optional): Maximum ranked evidence chunks to return (default: 12, max: 30)
- \`max_chunks_per_source\` (optional): Maximum evidence chunks per source (default: 4)
- \`max_content_length\` (optional): Maximum characters to read per page before chunking (default: 12000)
- \`chunk_target_chars\` / \`chunk_overlap_chars\` (optional): Evidence chunk sizing controls

${isWebUrlReadEnabled() ? `### 6. web_url_read
Reads and converts web page content to Markdown format.

**Parameters:**
- \`url\` (required): The URL to fetch and convert
` : `### 6. web_url_read
Disabled by default. Set \`ENABLE_WEB_URL_READ=true\` to expose direct arbitrary URL reads for trusted deployments.
`}

## Available Prompts

- \`search\`: General web search prompt that steers the client toward \`searxng_web_search\`
- \`headlines\`: News-headlines prompt that steers the client toward \`searxng_news_headlines\`
- \`images\`: Image-search prompt that steers the client toward \`searxng_image_search\`
- \`videos\`: Video-search prompt that steers the client toward \`searxng_video_search\`
- \`research\`: Source-evidence prompt that steers the client toward \`searxng_research\`

## Configuration

### Required Environment Variables
- \`SEARXNG_URL\`: URL of your SearXNG instance (e.g., http://localhost:8080)

### Optional Environment Variables
- \`MCP_SERVER_NAME\`: Display name advertised to MCP clients and returned by server metadata
- \`AUTH_USERNAME\` & \`AUTH_PASSWORD\`: Basic authentication for SearXNG
- \`HTTP_PROXY\` / \`HTTPS_PROXY\`: Proxy server configuration
- \`NO_PROXY\` / \`no_proxy\`: Comma-separated list of hosts to bypass proxy
- \`MCP_HTTP_PORT\`: Enable HTTP transport on specified port
- \`ENABLE_WEB_URL_READ\`: Set to \`true\` to expose the direct \`web_url_read\` tool

## Transport Modes

### STDIO (Default)
Standard input/output transport for desktop clients like Claude Desktop.

### HTTP (Optional)
RESTful HTTP transport for web applications. Set \`MCP_HTTP_PORT\` to enable.

### Hardened HTTP Mode (Optional)
Default behavior remains compatible for existing deployments.
For network-exposed HTTP transport, enable:
- \`MCP_HTTP_HARDEN\`
- \`MCP_HTTP_AUTH_TOKEN\`
- \`MCP_HTTP_ALLOWED_ORIGINS\`

## Usage Examples

### Search for recent news
\`\`\`
Tool: searxng_web_search
Args: {"query": "latest AI developments", "time_range": "day"}
\`\`\`

${isWebUrlReadEnabled() ? `### Read a specific article
\`\`\`
Tool: web_url_read  
Args: {"url": "https://example.com/article"}
\`\`\`
` : `### Direct article reads
Enable \`ENABLE_WEB_URL_READ=true\` to use the direct \`web_url_read\` tool in trusted deployments.
`}

## Troubleshooting

1. **"SEARXNG_URL not set"**: Configure the SEARXNG_URL environment variable
2. **Network errors**: Check if SearXNG is running and accessible
3. **Empty results**: Try different search terms or check SearXNG instance
4. **Timeout errors**: The server has a 10-second timeout for URL fetching

Use logging level "debug" for detailed request information.

## Current Configuration
See the "Current Configuration" resource for live settings.
`;
}
