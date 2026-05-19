import {
  IMAGE_SEARCH_TOOL,
  NEWS_HEADLINES_TOOL,
  READ_URL_TOOL,
  SEARCH_AND_READ_TOOL,
  VIDEO_SEARCH_TOOL,
  WEB_SEARCH_TOOL,
} from "./types.js";

export function isWebUrlReadEnabled(): boolean {
  return process.env.ENABLE_WEB_URL_READ === "true";
}

export function getAvailableTools() {
  return [
    WEB_SEARCH_TOOL,
    NEWS_HEADLINES_TOOL,
    IMAGE_SEARCH_TOOL,
    VIDEO_SEARCH_TOOL,
    SEARCH_AND_READ_TOOL,
    ...(isWebUrlReadEnabled() ? [READ_URL_TOOL] : []),
  ];
}

export function getAvailableToolNames(): string[] {
  return getAvailableTools().map((tool) => tool.name);
}
