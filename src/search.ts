import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  SearXNGWeb,
  SearXNGWebSearchArgs,
  SearXNGResult,
  NormalizedSearchResponse,
  NormalizedSearchResult,
  RawSearchResponse,
  SearchToolResponse,
} from "./types.js";
import { createProxyAgent, createDefaultAgent, ProxyType } from "./proxy.js";
import { logMessage } from "./logging.js";
import {
  MCPSearXNGError,
  validateEnvironment,
  createNetworkError,
  createServerError,
  createJSONError,
  createDataError,
  type ErrorContext
} from "./error-handler.js";

export interface SearchExecutionResult {
  raw: SearXNGWeb;
  normalized: NormalizedSearchResponse;
}

interface AnswerRendering {
  type?: string;
  summary?: string;
  primaryAnswer?: Record<string, unknown>;
  detailLines: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneJsonValue(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => cloneJsonValue(item));
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      if (nestedValue !== undefined) {
        result[key] = cloneJsonValue(nestedValue);
      }
    }
    return result;
  }

  return String(value);
}

function pickFirstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  return undefined;
}

function normalizeResultMetadata(result: SearXNGResult): Record<string, unknown> | undefined {
  const metadata: Record<string, unknown> = {};
  const omittedKeys = new Set([
    "title",
    "content",
    "url",
    "score",
    "engine",
    "category",
    "publishedDate",
    "published_date",
    "thumbnail",
    "thumbnail_src",
    "img_src",
    "iframe_src",
    "author",
  ]);

  for (const [key, value] of Object.entries(result)) {
    if (omittedKeys.has(key) || value === undefined) {
      continue;
    }
    metadata[key] = cloneJsonValue(value);
  }

  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

function normalizeSearchResult(result: SearXNGResult): NormalizedSearchResult | null {
  const url = pickFirstString(result.url);
  if (!url) {
    return null;
  }

  const title = pickFirstString(result.title) ?? url;
  const content = pickFirstString(result.content) ?? "";
  const imageUrl = pickFirstString(result.img_src, result.thumbnail_src, result.thumbnail);
  const thumbnail = pickFirstString(result.thumbnail, result.thumbnail_src, result.img_src);
  const source = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return undefined;
    }
  })();

  return {
    title,
    url,
    snippet: content,
    content,
    score: typeof result.score === "number" ? result.score : 0,
    engine: pickFirstString(result.engine),
    category: pickFirstString(result.category),
    publishedDate: pickFirstString(result.publishedDate, result.published_date),
    thumbnail,
    imageUrl,
    iframeUrl: pickFirstString(result.iframe_src),
    author: pickFirstString(result.author),
    source,
    metadata: normalizeResultMetadata(result),
  };
}

function normalizeSearchResults(results: SearXNGResult[]): NormalizedSearchResult[] {
  const seen = new Set<string>();
  const normalized: NormalizedSearchResult[] = [];

  for (const result of results) {
    const normalizedResult = normalizeSearchResult(result);
    if (!normalizedResult) {
      continue;
    }
    if (seen.has(normalizedResult.url)) {
      continue;
    }

    seen.add(normalizedResult.url);
    normalized.push(normalizedResult);
  }

  return normalized;
}

function extractTopLevelMetadata(data: SearXNGWeb): Record<string, unknown> {
  const metadata: Record<string, unknown> = {};
  const omittedKeys = new Set([
    "query",
    "number_of_results",
    "results",
    "answers",
    "corrections",
    "infoboxes",
    "suggestions",
  ]);

  for (const [key, value] of Object.entries(data)) {
    if (omittedKeys.has(key) || value === undefined) {
      continue;
    }
    metadata[key] = cloneJsonValue(value);
  }

  return metadata;
}

function toRecord(value: unknown): Record<string, unknown> | undefined {
  return isPlainObject(value) ? value : undefined;
}

function summarizeForecastEntries(forecasts: unknown[]): string[] {
  return forecasts
    .slice(0, 3)
    .map((forecast) => {
      const record = toRecord(forecast);
      if (!record) {
        return undefined;
      }

      const datetimeRecord = toRecord(record.datetime);
      const rawDatetime = pickFirstString(datetimeRecord?.datetime);
      const when = rawDatetime
        ? rawDatetime.replace("T", " ").replace("Z", " UTC")
        : undefined;
      const summary = pickFirstString(record.summary);

      if (!summary) {
        return undefined;
      }

      return when ? `${when}: ${summary}` : summary;
    })
    .filter((line): line is string => Boolean(line));
}

function renderAnswer(answer: unknown): AnswerRendering | null {
  const record = toRecord(answer);
  if (!record) {
    if (typeof answer === "string" && answer.trim() !== "") {
      return {
        summary: answer.trim(),
        primaryAnswer: { value: answer.trim() },
        detailLines: [],
      };
    }

    return null;
  }

  const template = pickFirstString(record.template);
  const engine = pickFirstString(record.engine);

  if (template === "answer/weather.html") {
    const current = toRecord(record.current);
    const summary = pickFirstString(current?.summary);
    const forecasts = Array.isArray(record.forecasts) ? record.forecasts : [];

    return {
      type: "weather",
      summary,
      primaryAnswer: record,
      detailLines: summarizeForecastEntries(forecasts),
    };
  }

  if (template === "answer/legacy.html") {
    const answerText = pickFirstString(record.answer);

    return {
      type: engine ?? "legacy",
      summary: answerText,
      primaryAnswer: record,
      detailLines: [],
    };
  }

  const summary =
    pickFirstString(record.answer, record.content, record.summary, record.title) ??
    pickFirstString(engine) ??
    undefined;

  return {
    type: template ?? engine,
    summary,
    primaryAnswer: record,
    detailLines: [],
  };
}

function renderPrimaryAnswer(answers: unknown[]): AnswerRendering | null {
  for (const answer of answers) {
    const rendering = renderAnswer(answer);
    if (rendering?.summary || rendering?.detailLines.length || rendering?.primaryAnswer) {
      return rendering;
    }
  }

  return null;
}

function toNormalizedResponse(
  data: SearXNGWeb,
  args: SearXNGWebSearchArgs,
  normalizedResults: NormalizedSearchResult[],
): NormalizedSearchResponse {
  const answers = Array.isArray(data.answers) ? cloneJsonValue(data.answers) as unknown[] : [];
  const primaryAnswer = renderPrimaryAnswer(answers);

  return {
    response_mode: "normalized",
    query: data.query ?? args.query,
    language: args.language ?? "all",
    pageno: args.pageno ?? 1,
    safesearch: 2,
    categories: args.categories ?? [],
    engines: args.engines ?? [],
    total_results: normalizedResults.length,
    returned_results: normalizedResults.length,
    answer_type: primaryAnswer?.type,
    answer_summary: primaryAnswer?.summary,
    primary_answer: primaryAnswer?.primaryAnswer,
    results: normalizedResults,
    answers,
    corrections: Array.isArray(data.corrections) ? cloneJsonValue(data.corrections) as unknown[] : [],
    suggestions: Array.isArray(data.suggestions) ? cloneJsonValue(data.suggestions) as unknown[] : [],
    infoboxes: Array.isArray(data.infoboxes) ? cloneJsonValue(data.infoboxes) as unknown[] : [],
    metadata: extractTopLevelMetadata(data),
  };
}

function limitNormalizedResponse(response: NormalizedSearchResponse, maxResults?: number): NormalizedSearchResponse {
  if (!maxResults || response.results.length <= maxResults) {
    return response;
  }

  return {
    ...response,
    returned_results: maxResults,
    results: response.results.slice(0, maxResults),
  };
}

function limitRawResponse(response: RawSearchResponse, maxResults?: number): RawSearchResponse {
  if (!maxResults || !Array.isArray(response.data.results) || response.data.results.length <= maxResults) {
    return response;
  }

  return {
    ...response,
    returned_results: maxResults,
    data: {
      ...response.data,
      results: response.data.results.slice(0, maxResults),
    },
  };
}

export function limitSearchResponse(response: SearchToolResponse, maxResults?: number): SearchToolResponse {
  if (response.response_mode === "raw") {
    return limitRawResponse(response, maxResults);
  }

  return limitNormalizedResponse(response, maxResults);
}

export function summarizeSearchResponse(response: SearchToolResponse): string {
  if (response.response_mode === "raw") {
    const rawResults = Array.isArray(response.data.results) ? response.data.results : [];
    const answerRendering = Array.isArray(response.data.answers) ? renderPrimaryAnswer(response.data.answers) : null;
    const lines: string[] = [];

    if (answerRendering?.summary) {
      lines.push(`Answer: ${answerRendering.summary}`);
      lines.push(...answerRendering.detailLines);
    }

    if (rawResults.length > 0) {
      lines.push("", "Top results:");
      for (const result of rawResults.slice(0, 3)) {
        const title = pickFirstString(result.title, result.url) ?? "(untitled)";
        const url = pickFirstString(result.url);
        const content = pickFirstString(result.content);
        lines.push(title);
        if (url) lines.push(url);
        if (content) lines.push(content);
        lines.push("");
      }
    }

    if (lines.length === 0) {
      return `Search returned ${response.returned_results} result(s) in raw mode (${rawResults.length} raw result item(s) present).`;
    }

    return lines.join("\n").trim();
  }

  const lines: string[] = [];

  if (response.answer_summary) {
    lines.push(`Answer: ${response.answer_summary}`);
    const detailLines = renderPrimaryAnswer(response.answers)?.detailLines ?? [];
    lines.push(...detailLines);
  }

  if (response.results.length > 0) {
    if (lines.length > 0) {
      lines.push("");
    }
    lines.push("Top results:");
    for (const result of response.results.slice(0, 3)) {
      lines.push(result.title);
      lines.push(result.url);
      if (result.content) {
        lines.push(result.content);
      }
      lines.push("");
    }
  }

  if (lines.length === 0) {
    return `Search returned ${response.returned_results} result(s).`;
  }

  return lines.join("\n").trim();
}

export function formatSearchResults(
  results: NormalizedSearchResult[],
  options: { maxResults?: number } = {}
): string {
  const limited = options.maxResults ? results.slice(0, options.maxResults) : results;

  return limited
    .map((result) => `Title: ${result.title}\nDescription: ${result.content}\nURL: ${result.url}\nRelevance Score: ${result.score.toFixed(3)}`)
    .join("\n\n");
}

export async function executeWebSearch(
  mcpServer: McpServer,
  args: SearXNGWebSearchArgs
): Promise<SearchExecutionResult> {
  const startTime = Date.now();
  const {
    query,
    pageno = 1,
    time_range,
    categories,
    engines,
    language = "all",
    results_on_new_tab,
    image_proxy,
    autocomplete,
    theme,
    enabled_plugins,
    disabled_plugins,
    enabled_engines,
    disabled_engines,
  } = args;

  const listParams = [
    categories?.length ? `categories: ${categories.join(",")}` : null,
    engines?.length ? `engines: ${engines.join(",")}` : null,
    enabled_plugins?.length ? `enabled_plugins: ${enabled_plugins.join(",")}` : null,
    disabled_plugins?.length ? `disabled_plugins: ${disabled_plugins.join(",")}` : null,
    enabled_engines?.length ? `enabled_engines: ${enabled_engines.join(",")}` : null,
    disabled_engines?.length ? `disabled_engines: ${disabled_engines.join(",")}` : null,
  ].filter(Boolean);

  const searchParams = [
    `page ${pageno}`,
    `lang: ${language}`,
    time_range ? `time: ${time_range}` : null,
    `safesearch: 2`,
    results_on_new_tab !== undefined ? `new_tab: ${results_on_new_tab}` : null,
    image_proxy !== undefined ? `image_proxy: ${image_proxy}` : null,
    autocomplete ? `autocomplete: ${autocomplete}` : null,
    theme ? `theme: ${theme}` : null,
    ...listParams,
  ].filter(Boolean).join(", ");

  logMessage(mcpServer, "info", `Starting web search: "${query}" (${searchParams})`);

  const validationError = validateEnvironment();
  if (validationError) {
    logMessage(mcpServer, "error", "Configuration invalid");
    throw new MCPSearXNGError(validationError);
  }

  const searxngUrl = process.env.SEARXNG_URL!;
  const parsedUrl = new URL(searxngUrl.endsWith("/") ? searxngUrl : `${searxngUrl}/`);
  const url = new URL("search", parsedUrl);

  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("pageno", pageno.toString());

  if (categories?.length) {
    url.searchParams.set("categories", categories.join(","));
  }
  if (engines?.length) {
    url.searchParams.set("engines", engines.join(","));
  }
  if (time_range !== undefined && ["day", "month", "year"].includes(time_range)) {
    url.searchParams.set("time_range", time_range);
  }
  if (language && language !== "all") {
    url.searchParams.set("language", language);
  }
  if (results_on_new_tab !== undefined) {
    url.searchParams.set("results_on_new_tab", results_on_new_tab ? "1" : "0");
  }
  if (image_proxy !== undefined) {
    url.searchParams.set("image_proxy", image_proxy ? "True" : "False");
  }
  if (autocomplete) {
    url.searchParams.set("autocomplete", autocomplete);
  }
  url.searchParams.set("safesearch", "2");
  if (theme) {
    url.searchParams.set("theme", theme);
  }
  if (enabled_plugins?.length) {
    url.searchParams.set("enabled_plugins", enabled_plugins.join(","));
  }
  if (disabled_plugins?.length) {
    url.searchParams.set("disabled_plugins", disabled_plugins.join(","));
  }
  if (enabled_engines?.length) {
    url.searchParams.set("enabled_engines", enabled_engines.join(","));
  }
  if (disabled_engines?.length) {
    url.searchParams.set("disabled_engines", disabled_engines.join(","));
  }

  const requestOptions: RequestInit = {
    method: "GET"
  };

  const proxyAgent = createProxyAgent(url.toString(), ProxyType.SEARCH);
  const dispatcher = proxyAgent ?? createDefaultAgent();
  if (dispatcher) {
    (requestOptions as any).dispatcher = dispatcher;
  }

  const username = process.env.AUTH_USERNAME;
  const password = process.env.AUTH_PASSWORD;
  if (username && password) {
    const base64Auth = Buffer.from(`${username}:${password}`).toString("base64");
    requestOptions.headers = {
      ...requestOptions.headers,
      Authorization: `Basic ${base64Auth}`
    };
  }

  const userAgent = process.env.USER_AGENT;
  if (userAgent) {
    requestOptions.headers = {
      ...requestOptions.headers,
      "User-Agent": userAgent
    };
  }

  let response: Response;
  try {
    logMessage(mcpServer, "info", `Making request to: ${url.toString()}`);
    response = await fetch(url.toString(), requestOptions);
  } catch (error: any) {
    logMessage(mcpServer, "error", `Network error during search request: ${error.message}`, { query, url: url.toString() });
    const context: ErrorContext = {
      url: url.toString(),
      searxngUrl,
      proxyAgent: !!dispatcher,
      username
    };
    throw createNetworkError(error, context);
  }

  if (!response.ok) {
    let responseBody: string;
    try {
      responseBody = await response.text();
    } catch {
      responseBody = "[Could not read response body]";
    }

    const context: ErrorContext = {
      url: url.toString(),
      searxngUrl
    };
    throw createServerError(response.status, response.statusText, responseBody, context);
  }

  let data: SearXNGWeb;
  try {
    data = (await response.json()) as SearXNGWeb;
  } catch (error: any) {
    let responseText: string;
    try {
      responseText = await response.text();
    } catch {
      responseText = "[Could not read response text]";
    }

    const context: ErrorContext = { url: url.toString() };
    throw createJSONError(responseText, context);
  }

  if (!Array.isArray(data.results)) {
    const context: ErrorContext = { url: url.toString(), query };
    throw createDataError(data, context);
  }

  const normalizedResults = normalizeSearchResults(data.results);
  const normalized = toNormalizedResponse(data, args, normalizedResults);

  const duration = Date.now() - startTime;
  logMessage(mcpServer, "info", `Search completed: "${query}" (${searchParams}) - ${normalized.total_results} normalized results in ${duration}ms`);

  return {
    raw: data,
    normalized,
  };
}

export function buildSearchResponse(
  execution: SearchExecutionResult,
  args: SearXNGWebSearchArgs,
  options: { maxResults?: number } = {},
): SearchToolResponse {
  const maxResults = options.maxResults;
  const responseMode = args.response_mode ?? "normalized";

  if (responseMode === "raw") {
    return limitRawResponse(
      {
        response_mode: "raw",
        query: execution.raw.query ?? args.query,
        language: args.language ?? "all",
        pageno: args.pageno ?? 1,
        safesearch: 2,
        total_results: Array.isArray(execution.raw.results) ? execution.raw.results.length : 0,
        returned_results: Array.isArray(execution.raw.results) ? execution.raw.results.length : 0,
        data: cloneJsonValue(execution.raw) as SearXNGWeb,
      },
      maxResults,
    );
  }

  return limitNormalizedResponse(execution.normalized, maxResults);
}

export async function performWebSearch(
  mcpServer: McpServer,
  args: SearXNGWebSearchArgs
): Promise<SearchToolResponse> {
  const execution = await executeWebSearch(mcpServer, args);
  return buildSearchResponse(execution, args);
}
