import { Tool } from "@modelcontextprotocol/sdk/types.js";

export type SearchResponseMode = "normalized" | "raw";

export interface SearXNGResult {
  title?: string;
  content?: string;
  url?: string;
  score?: number;
  engine?: string;
  category?: string;
  publishedDate?: string;
  published_date?: string;
  thumbnail?: string;
  thumbnail_src?: string;
  img_src?: string;
  iframe_src?: string;
  author?: string;
  [key: string]: unknown;
}

export interface SearXNGWeb {
  query?: string;
  number_of_results?: number;
  results?: SearXNGResult[];
  answers?: unknown[];
  corrections?: unknown[];
  infoboxes?: unknown[];
  suggestions?: unknown[];
  unresponsive_engines?: unknown[];
  [key: string]: unknown;
}

export interface NormalizedSearchResult {
  title: string;
  url: string;
  snippet: string;
  content: string;
  score: number;
  engine?: string;
  category?: string;
  publishedDate?: string;
  thumbnail?: string;
  imageUrl?: string;
  iframeUrl?: string;
  author?: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

export interface NormalizedSearchResponse {
  response_mode: "normalized";
  query: string;
  language: string;
  pageno: number;
  safesearch: 2;
  categories: string[];
  engines: string[];
  total_results: number;
  returned_results: number;
  answer_type?: string;
  answer_summary?: string;
  primary_answer?: Record<string, unknown>;
  results: NormalizedSearchResult[];
  answers: unknown[];
  corrections: unknown[];
  suggestions: unknown[];
  infoboxes: unknown[];
  metadata: Record<string, unknown>;
}

export interface RawSearchResponse {
  response_mode: "raw";
  query: string;
  language: string;
  pageno: number;
  safesearch: 2;
  total_results: number;
  returned_results: number;
  data: SearXNGWeb;
}

export type SearchToolResponse = NormalizedSearchResponse | RawSearchResponse;

export interface SearXNGWebSearchArgs {
  query: string;
  pageno?: number;
  time_range?: string;
  categories?: string[];
  engines?: string[];
  language?: string;
  results_on_new_tab?: boolean;
  image_proxy?: boolean;
  autocomplete?: string;
  theme?: string;
  enabled_plugins?: string[];
  disabled_plugins?: string[];
  enabled_engines?: string[];
  disabled_engines?: string[];
  response_mode?: SearchResponseMode;
}

export interface SearXNGNewsHeadlinesArgs {
  query?: string;
  pageno?: number;
  language?: string;
  max_results?: number;
  engines?: string[];
  enabled_engines?: string[];
  disabled_engines?: string[];
  response_mode?: SearchResponseMode;
}

export interface SearXNGMediaSearchArgs {
  query: string;
  pageno?: number;
  time_range?: string;
  language?: string;
  max_results?: number;
  image_proxy?: boolean;
  engines?: string[];
  enabled_engines?: string[];
  disabled_engines?: string[];
  response_mode?: SearchResponseMode;
}

export interface ResearchArgs extends SearXNGWebSearchArgs {
  max_results?: number;
  max_chunks?: number;
  max_chunks_per_source?: number;
  max_content_length?: number;
  chunk_target_chars?: number;
  chunk_overlap_chars?: number;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function hasStringQuery(args: unknown): args is { query: string } {
  return (
    typeof args === "object" &&
    args !== null &&
    "query" in args &&
    typeof (args as { query: string }).query === "string"
  );
}

function hasValidSearchArgsShape(searchArgs: Record<string, unknown>): boolean {
  const stringArrayFields = [
    "categories",
    "engines",
    "enabled_plugins",
    "disabled_plugins",
    "enabled_engines",
    "disabled_engines",
  ];

  for (const field of stringArrayFields) {
    if (searchArgs[field] !== undefined && !isStringArray(searchArgs[field])) {
      return false;
    }
  }

  if (searchArgs.pageno !== undefined && typeof searchArgs.pageno !== "number") {
    return false;
  }
  if (
    searchArgs.time_range !== undefined &&
    !["day", "month", "year"].includes(searchArgs.time_range as string)
  ) {
    return false;
  }
  if (searchArgs.language !== undefined && typeof searchArgs.language !== "string") {
    return false;
  }
  if (searchArgs.results_on_new_tab !== undefined && typeof searchArgs.results_on_new_tab !== "boolean") {
    return false;
  }
  if (searchArgs.image_proxy !== undefined && typeof searchArgs.image_proxy !== "boolean") {
    return false;
  }
  if (searchArgs.safesearch !== undefined) {
    return false;
  }
  if (
    searchArgs.autocomplete !== undefined &&
    !["google", "dbpedia", "duckduckgo", "mwmbl", "startpage", "wikipedia", "stract", "swisscows", "qwant"].includes(
      searchArgs.autocomplete as string
    )
  ) {
    return false;
  }
  if (searchArgs.theme !== undefined && typeof searchArgs.theme !== "string") {
    return false;
  }
  if (
    searchArgs.response_mode !== undefined &&
    !["normalized", "raw"].includes(searchArgs.response_mode as string)
  ) {
    return false;
  }

  return true;
}

export function isSearXNGWebSearchArgs(args: unknown): args is SearXNGWebSearchArgs {
  if (!hasStringQuery(args)) {
    return false;
  }

  return hasValidSearchArgsShape(args as Record<string, unknown>);
}

export function isSearXNGNewsHeadlinesArgs(args: unknown): args is SearXNGNewsHeadlinesArgs {
  if (typeof args !== "object" || args === null) {
    return false;
  }

  const searchArgs = args as unknown as Record<string, unknown>;
  if (searchArgs.query !== undefined && typeof searchArgs.query !== "string") {
    return false;
  }
  if (searchArgs.max_results !== undefined && (typeof searchArgs.max_results !== "number" || searchArgs.max_results < 1)) {
    return false;
  }

  return hasValidSearchArgsShape(searchArgs);
}

export function isSearXNGMediaSearchArgs(args: unknown): args is SearXNGMediaSearchArgs {
  if (!hasStringQuery(args)) {
    return false;
  }

  const searchArgs = args as unknown as Record<string, unknown>;
  if (searchArgs.max_results !== undefined && (typeof searchArgs.max_results !== "number" || searchArgs.max_results < 1)) {
    return false;
  }

  return hasValidSearchArgsShape(searchArgs);
}

export function isResearchArgs(args: unknown): args is ResearchArgs {
  if (!isSearXNGWebSearchArgs(args)) {
    return false;
  }

  const searchArgs = args as unknown as Record<string, unknown>;
  if (
    searchArgs.max_results !== undefined &&
    (typeof searchArgs.max_results !== "number" || searchArgs.max_results < 1 || searchArgs.max_results > 10)
  ) {
    return false;
  }
  if (
    searchArgs.max_chunks !== undefined &&
    (typeof searchArgs.max_chunks !== "number" || searchArgs.max_chunks < 1 || searchArgs.max_chunks > 30)
  ) {
    return false;
  }
  if (
    searchArgs.max_chunks_per_source !== undefined &&
    (typeof searchArgs.max_chunks_per_source !== "number" || searchArgs.max_chunks_per_source < 1)
  ) {
    return false;
  }
  if (
    searchArgs.max_content_length !== undefined &&
    (typeof searchArgs.max_content_length !== "number" || searchArgs.max_content_length < 1)
  ) {
    return false;
  }
  if (
    searchArgs.chunk_target_chars !== undefined &&
    (typeof searchArgs.chunk_target_chars !== "number" || searchArgs.chunk_target_chars < 200 || searchArgs.chunk_target_chars > 4000)
  ) {
    return false;
  }
  if (
    searchArgs.chunk_overlap_chars !== undefined &&
    (typeof searchArgs.chunk_overlap_chars !== "number" || searchArgs.chunk_overlap_chars < 0 || searchArgs.chunk_overlap_chars > 1000)
  ) {
    return false;
  }
  if (searchArgs.response_mode !== undefined && searchArgs.response_mode !== "normalized") {
    return false;
  }

  return true;
}

export const WEB_SEARCH_TOOL: Tool = {
  name: "searxng_web_search",
  description:
    "Searches the web using SearXNG. " +
    "CRITICAL: The parameter name MUST be exactly `query` (not `prompt`, `q`, or any other name). " +
    "Pass your search terms as the value of the `query` parameter.",
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description:
          "The search query string. This is the required parameter name — use exactly `query`, not `prompt` or `q`.",
      },
      pageno: {
        type: "number",
        description: "Search page number (starts at 1)",
        default: 1,
      },
      categories: {
        type: "array",
        items: { type: "string" },
        description: "Restrict search to SearXNG categories such as general, images, videos, news, map, music, it, science, files, or social_media.",
      },
      engines: {
        type: "array",
        items: { type: "string" },
        description: "Restrict search to specific SearXNG engines enabled on the target instance.",
      },
      time_range: {
        type: "string",
        description: "Time range of search (day, month, year)",
        enum: ["day", "month", "year"],
      },
      language: {
        type: "string",
        description: "Language code for search results (e.g., 'en', 'fr', 'de'). Default is instance-dependent.",
        default: "all",
      },
      results_on_new_tab: {
        type: "boolean",
        description: "SearXNG UI preference for opening results in a new tab.",
      },
      image_proxy: {
        type: "boolean",
        description: "Proxy image results through the SearXNG instance when supported.",
      },
      autocomplete: {
        type: "string",
        description: "Autocomplete backend to use when the instance supports it.",
        enum: ["google", "dbpedia", "duckduckgo", "mwmbl", "startpage", "wikipedia", "swisscows", "qwant"],
      },
      theme: {
        type: "string",
        description: "Theme name exposed by the target SearXNG instance.",
      },
      enabled_plugins: {
        type: "array",
        items: { type: "string" },
        description: "Explicit list of SearXNG plugins to enable for this request.",
      },
      disabled_plugins: {
        type: "array",
        items: { type: "string" },
        description: "Explicit list of SearXNG plugins to disable for this request.",
      },
      enabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit allowlist of engines to enable for this request.",
      },
      disabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit list of engines to disable for this request.",
      },
      response_mode: {
        type: "string",
        description: "Response format for clients. `normalized` returns a rich stable schema. `raw` returns a near-upstream SearXNG payload wrapper.",
        enum: ["normalized", "raw"],
        default: "normalized",
      },
    },
    required: ["query"],
  },
};

export const NEWS_HEADLINES_TOOL: Tool = {
  name: "searxng_news_headlines",
  description: "Fetch recent news headlines using SearXNG with the news category and same-day recency baked in.",
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Optional topic refinement such as `technology`, `US politics`, or `AI`. Defaults to `headlines`.",
      },
      pageno: {
        type: "number",
        description: "Search page number (starts at 1)",
        default: 1,
      },
      language: {
        type: "string",
        description: "Language code for results (e.g., `en`, `fr`).",
        default: "all",
      },
      max_results: {
        type: "number",
        description: "Maximum number of headline results to return after deduplication.",
        default: 10,
      },
      engines: {
        type: "array",
        items: { type: "string" },
        description: "Restrict headlines to specific engines.",
      },
      enabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit allowlist of engines to enable for this request.",
      },
      disabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit list of engines to disable for this request.",
      },
      response_mode: {
        type: "string",
        description: "Response format for clients. `normalized` returns a rich stable schema. `raw` returns a near-upstream SearXNG payload wrapper.",
        enum: ["normalized", "raw"],
        default: "normalized",
      },
    },
  },
};

export const IMAGE_SEARCH_TOOL: Tool = {
  name: "searxng_image_search",
  description: "Search for images using SearXNG's images category.",
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Image search query.",
      },
      pageno: {
        type: "number",
        description: "Search page number (starts at 1)",
        default: 1,
      },
      language: {
        type: "string",
        description: "Language code for results (e.g., `en`, `fr`).",
        default: "all",
      },
      time_range: {
        type: "string",
        description: "Time range of search (day, month, year)",
        enum: ["day", "month", "year"],
      },
      max_results: {
        type: "number",
        description: "Maximum number of image results to return after deduplication.",
        default: 10,
      },
      image_proxy: {
        type: "boolean",
        description: "Proxy image results through the SearXNG instance when supported.",
      },
      engines: {
        type: "array",
        items: { type: "string" },
        description: "Restrict image search to specific engines.",
      },
      enabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit allowlist of engines to enable for this request.",
      },
      disabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit list of engines to disable for this request.",
      },
      response_mode: {
        type: "string",
        description: "Response format for clients. `normalized` returns a rich stable schema. `raw` returns a near-upstream SearXNG payload wrapper.",
        enum: ["normalized", "raw"],
        default: "normalized",
      },
    },
    required: ["query"],
  },
};

export const VIDEO_SEARCH_TOOL: Tool = {
  name: "searxng_video_search",
  description: "Search for videos using SearXNG's videos category.",
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Video search query.",
      },
      pageno: {
        type: "number",
        description: "Search page number (starts at 1)",
        default: 1,
      },
      language: {
        type: "string",
        description: "Language code for results (e.g., `en`, `fr`).",
        default: "all",
      },
      time_range: {
        type: "string",
        description: "Time range of search (day, month, year)",
        enum: ["day", "month", "year"],
      },
      max_results: {
        type: "number",
        description: "Maximum number of video results to return after deduplication.",
        default: 10,
      },
      engines: {
        type: "array",
        items: { type: "string" },
        description: "Restrict video search to specific engines.",
      },
      enabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit allowlist of engines to enable for this request.",
      },
      disabled_engines: {
        type: "array",
        items: { type: "string" },
        description: "Explicit list of engines to disable for this request.",
      },
      response_mode: {
        type: "string",
        description: "Response format for clients. `normalized` returns a rich stable schema. `raw` returns a near-upstream SearXNG payload wrapper.",
        enum: ["normalized", "raw"],
        default: "normalized",
      },
    },
    required: ["query"],
  },
};

export const RESEARCH_TOOL: Tool = {
  name: "searxng_research",
  description: "Search with SearXNG, read selected result pages, and return a ranked structured evidence bundle.",
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "The search query string.",
      },
      pageno: {
        type: "number",
        description: "Search page number (starts at 1)",
        default: 1,
      },
      categories: {
        type: "array",
        items: { type: "string" },
        description: "Restrict search to SearXNG categories.",
      },
      engines: {
        type: "array",
        items: { type: "string" },
        description: "Restrict search to specific SearXNG engines.",
      },
      time_range: {
        type: "string",
        description: "Time range of search (day, month, year)",
        enum: ["day", "month", "year"],
      },
      language: {
        type: "string",
        description: "Language code for results (e.g., `en`, `fr`).",
        default: "all",
      },
      max_results: {
        type: "number",
        description: "How many top search results to fetch and analyze (default: 5, max: 10).",
        default: 5,
        minimum: 1,
        maximum: 10,
      },
      max_chunks: {
        type: "number",
        description: "Maximum ranked evidence chunks to return (default: 12, max: 30).",
        default: 12,
        minimum: 1,
        maximum: 30,
      },
      max_chunks_per_source: {
        type: "number",
        description: "Maximum evidence chunks to return from a single source.",
        default: 4,
        minimum: 1,
      },
      max_content_length: {
        type: "number",
        description: "Maximum characters to read from each fetched page before chunking.",
        default: 12000,
        minimum: 1,
      },
      chunk_target_chars: {
        type: "number",
        description: "Approximate target size for generated evidence chunks.",
        default: 900,
        minimum: 200,
        maximum: 4000,
      },
      chunk_overlap_chars: {
        type: "number",
        description: "Characters of overlap when splitting long blocks.",
        default: 150,
        minimum: 0,
        maximum: 1000,
      },
    },
    required: ["query"],
  },
};

export const READ_URL_TOOL: Tool = {
  name: "web_url_read",
  description:
    "Read the content from an URL. " +
    "Use this for further information retrieving to understand the content of each URL.",
  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "URL",
      },
      startChar: {
        type: "number",
        description: "Starting character position for content extraction (default: 0)",
        minimum: 0,
      },
      maxLength: {
        type: "number",
        description: "Maximum number of characters to return",
        minimum: 1,
      },
      section: {
        type: "string",
        description: "Extract content under a specific heading (searches for heading text)",
      },
      paragraphRange: {
        type: "string",
        description: "Return specific paragraph ranges (e.g., '1-5', '3', '10-')",
      },
      readHeadings: {
        type: "boolean",
        description: "Return only a list of headings instead of full content",
      },
    },
    required: ["url"],
  },
};
