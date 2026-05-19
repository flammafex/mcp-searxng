# SearXNG MCP Server

An [MCP server](https://modelcontextprotocol.io/introduction) that integrates the [SearXNG](https://docs.searxng.org) API, giving AI assistants web search capabilities.

[![https://nodei.co/npm/mcp-searxng.png?downloads=true&downloadRank=true&stars=true](https://nodei.co/npm/mcp-searxng.png?downloads=true&downloadRank=true&stars=true)](https://www.npmjs.com/package/mcp-searxng)

[![https://badgen.net/docker/pulls/isokoliuk/mcp-searxng](https://badgen.net/docker/pulls/isokoliuk/mcp-searxng)](https://hub.docker.com/r/isokoliuk/mcp-searxng)

<a href="https://glama.ai/mcp/servers/0j7jjyt7m9"><img width="380" height="200" src="https://glama.ai/mcp/servers/0j7jjyt7m9/badge" alt="SearXNG Server MCP server" /></a>

## Quick Start

Add to your MCP client configuration (e.g. `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "searxng": {
      "command": "npx",
      "args": ["-y", "mcp-searxng"],
      "env": {
        "SEARXNG_URL": "YOUR_SEARXNG_INSTANCE_URL"
      }
    }
  }
}
```

Replace `YOUR_SEARXNG_INSTANCE_URL` with the URL of your SearXNG instance (e.g. `https://search.example.com`).

## Features

- **Web Search**: General queries, news, articles, with pagination.
- **URL Content Reading**: Advanced content extraction with pagination, section filtering, and heading extraction.
- **Intelligent Caching**: URL content is cached with TTL (Time-To-Live) to improve performance and reduce redundant requests.
- **Pagination**: Control which page of results to retrieve.
- **Time Filtering**: Filter results by time range (day, month, year).
- **Language Selection**: Filter results by preferred language.
- **Strict Safe Search**: Always enforce safe-search level `2`.
- **Rich Structured Results**: Search tools return normalized structured payloads by default, with optional raw passthrough mode.
- **Configurable Server Identity**: Override the MCP-visible server name with `MCP_SERVER_NAME`.

## How It Works

`mcp-searxng` is a standalone MCP server — a separate Node.js process that your AI assistant connects to for web search. It queries any SearXNG instance via its HTTP JSON API.

> **Not a SearXNG plugin:** This project cannot be installed as a native SearXNG plugin. Point it at any existing SearXNG instance by setting `SEARXNG_URL`.

```
AI Assistant (e.g. Claude)
        │  MCP protocol
        ▼
  mcp-searxng  (this project — Node.js process)
        │  HTTP JSON API  (SEARXNG_URL)
        ▼
  SearXNG instance
```

## Tools

- **searxng_web_search**
  - Execute web searches with pagination and the main SearXNG API controls
  - Inputs:
    - `query` (string): The search query. This string is passed to external search services.
    - `pageno` (number, optional): Search page number, starts at 1 (default 1)
    - `categories` (string[], optional): Limit to categories like `general`, `images`, `videos`, `news`, `map`, `music`, `it`, `science`, `files`, `social_media`
    - `engines` (string[], optional): Limit to specific configured engines
    - `time_range` (string, optional): Filter results by time range - one of: "day", "month", "year" (default: none)
    - `language` (string, optional): Language code for results (e.g., "en", "fr", "de") or "all" (default: "all")
    - `results_on_new_tab` (boolean, optional): Set SearXNG's new-tab preference for this request
    - `image_proxy` (boolean, optional): Proxy image results through the SearXNG instance
    - `autocomplete` (string, optional): Autocomplete provider (`google`, `dbpedia`, `duckduckgo`, `mwmbl`, `startpage`, `wikipedia`, `swisscows`, `qwant`)
    - `theme` (string, optional): Instance theme name
    - `enabled_plugins` / `disabled_plugins` (string[], optional): Override plugin selection for the request
    - `enabled_engines` / `disabled_engines` (string[], optional): Override engine selection for the request
    - `response_mode` (string, optional): `normalized` (default) for a stable rich schema or `raw` for a near-upstream payload wrapper

SearXNG query syntax still works inside `query`, so users can also use inline modifiers such as `!images`, `!wikipedia`, `:fr`, `!!`, and special queries documented by SearXNG.

  - Outputs:
    - `structuredContent` with the full search payload
    - default `response_mode="normalized"` includes rich `results`, `answers`, `corrections`, `suggestions`, `infoboxes`, and response metadata
    - `response_mode="raw"` returns a thin wrapper around the upstream SearXNG JSON response

- **searxng_news_headlines**
  - Fetch recent headlines with `categories=["news"]` and `time_range="day"` baked in
  - Inputs:
    - `query` (string, optional): Optional topic refinement, defaults to `headlines`
    - `pageno`, `language`, `max_results`, `engines`, `enabled_engines`, `disabled_engines`, `response_mode`

- **searxng_image_search**
  - Search in the `images` category
  - Inputs:
    - `query` (string): Image search query
    - `pageno`, `time_range`, `language`, `max_results`, `image_proxy`, `engines`, `enabled_engines`, `disabled_engines`, `response_mode`
  - Notes:
    - normalized image results preserve image metadata such as image URLs, thumbnails, and source page URLs when present

- **searxng_video_search**
  - Search in the `videos` category
  - Inputs:
    - `query` (string): Video search query
    - `pageno`, `time_range`, `language`, `max_results`, `engines`, `enabled_engines`, `disabled_engines`, `response_mode`

- **searxng_search_and_read**
  - Search first, then fetch and convert the top result pages to Markdown snippets
  - Inputs:
    - `query` (string): Search query
    - `pageno`, `categories`, `engines`, `time_range`, `language`, `response_mode`
    - `max_results` (number, optional): Top results to read, default `3`, max `5`
    - `max_content_length` (number, optional): Per-page content cap, default `4000`
  - Outputs:
    - `structuredContent.search` contains the structured search payload
    - `structuredContent.reads` contains per-page read results with success or error state

- **web_url_read** (disabled by default)
  - Read and convert the content from a URL to markdown with advanced content extraction options
  - Enable explicitly with `ENABLE_WEB_URL_READ=true` for trusted deployments
  - Inputs:
    - `url` (string): The URL to fetch and process
    - `startChar` (number, optional): Starting character position for content extraction (default: 0)
    - `maxLength` (number, optional): Maximum number of characters to return
    - `section` (string, optional): Extract content under a specific heading (searches for heading text)
    - `paragraphRange` (string, optional): Return specific paragraph ranges (e.g., '1-5', '3', '10-')
    - `readHeadings` (boolean, optional): Return only a list of headings instead of full content

## Prompts

If your MCP client supports MCP prompts, this server also exposes prompt templates that may appear as slash commands:

- `search`: general web search
- `headlines`: current news headlines
- `images`: image search
- `videos`: video search
- `search-and-read`: search first, then read the top result pages

## Installation

<details>
<summary>NPM (global install)</summary>

```bash
npm install -g mcp-searxng
```

```json
{
  "mcpServers": {
    "searxng": {
      "command": "mcp-searxng",
      "env": {
        "SEARXNG_URL": "YOUR_SEARXNG_INSTANCE_URL",
        "ENABLE_WEB_URL_READ": "false"
      }
    }
  }
}
```

</details>

<details>
<summary>Docker</summary>

**Pre-built image:**

```bash
docker pull isokoliuk/mcp-searxng:latest
```

```json
{
  "mcpServers": {
    "searxng": {
      "command": "docker",
      "args": [
        "run", "-i", "--rm",
        "-e", "SEARXNG_URL",
        "isokoliuk/mcp-searxng:latest"
      ],
      "env": {
        "SEARXNG_URL": "YOUR_SEARXNG_INSTANCE_URL"
      }
    }
  }
}
```

To pass additional env vars, add `-e VAR_NAME` to `args` and the variable to `env`.

**Build locally:**

```bash
docker build -t mcp-searxng:latest -f Dockerfile .
```

Use the same config above, replacing `isokoliuk/mcp-searxng:latest` with `mcp-searxng:latest`.

</details>

<details>
<summary>Docker Compose</summary>

`docker-compose.yml`:

```yaml
services:
  mcp-searxng:
    image: isokoliuk/mcp-searxng:latest
    stdin_open: true
    environment:
      - SEARXNG_URL=YOUR_SEARXNG_INSTANCE_URL
      # Add optional variables as needed — see CONFIGURATION.md
```

MCP client config:

```json
{
  "mcpServers": {
    "searxng": {
      "command": "docker-compose",
      "args": ["run", "--rm", "mcp-searxng"]
    }
  }
}
```

</details>

<details>
<summary>HTTP Transport</summary>

By default the server uses STDIO. Set `MCP_HTTP_PORT` to enable HTTP mode:

```json
{
  "mcpServers": {
    "searxng-http": {
      "command": "mcp-searxng",
      "env": {
        "SEARXNG_URL": "YOUR_SEARXNG_INSTANCE_URL",
        "MCP_HTTP_PORT": "3000"
      }
    }
  }
}
```

**Endpoints:** `POST/GET/DELETE /mcp` (MCP protocol), `GET /health` (health check)

**Test it:**

```bash
MCP_HTTP_PORT=3000 SEARXNG_URL=http://localhost:8080 mcp-searxng
curl http://localhost:3000/health
```

</details>

## Configuration

Set `SEARXNG_URL` to your SearXNG instance URL. All other variables are optional.

Full environment variable reference: [CONFIGURATION.md](CONFIGURATION.md)

## Troubleshooting

### 403 Forbidden from SearXNG

Your SearXNG instance likely has JSON format disabled. Edit `settings.yml` (usually `/etc/searxng/settings.yml`):

```yaml
search:
  formats:
    - html
    - json
```

Restart SearXNG (`docker restart searxng`) then verify:

```bash
curl 'http://localhost:8080/search?q=test&format=json'
```

You should receive a JSON response. If not, confirm the file is correctly mounted and YAML indentation is valid.

See also: [SearXNG settings docs](https://docs.searxng.org/admin/settings/settings.html) · [discussion](https://github.com/searxng/searxng/discussions/1789)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md)

## License

MIT — see [LICENSE](LICENSE) for details.
