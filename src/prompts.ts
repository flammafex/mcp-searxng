export interface PromptArgument {
  name: string;
  description?: string;
  required?: boolean;
}

export interface PromptDefinition {
  name: string;
  title: string;
  description: string;
  arguments?: PromptArgument[];
}

const PROMPTS: PromptDefinition[] = [
  {
    name: "search",
    title: "Basic Search",
    description: "Run a general SearXNG search.",
    arguments: [
      {
        name: "query",
        description: "Search query to send to searxng_web_search.",
        required: true,
      },
    ],
  },
  {
    name: "headlines",
    title: "News Headlines",
    description: "Get current headlines using the news-focused SearXNG prompt flow.",
    arguments: [
      {
        name: "topic",
        description: "Optional topic such as AI, technology, or world news.",
        required: false,
      },
    ],
  },
  {
    name: "images",
    title: "Image Search",
    description: "Search for images with SearXNG.",
    arguments: [
      {
        name: "query",
        description: "Image search query.",
        required: true,
      },
    ],
  },
  {
    name: "videos",
    title: "Video Search",
    description: "Search for videos with SearXNG.",
    arguments: [
      {
        name: "query",
        description: "Video search query.",
        required: true,
      },
    ],
  },
  {
    name: "search-and-read",
    title: "Search And Read",
    description: "Search first, then read the top result pages.",
    arguments: [
      {
        name: "query",
        description: "Search query to investigate.",
        required: true,
      },
    ],
  },
];

function requireStringArg(args: Record<string, string> | undefined, name: string): string {
  const value = args?.[name]?.trim();
  if (!value) {
    throw new Error(`Missing required prompt argument: ${name}`);
  }
  return value;
}

function optionalStringArg(args: Record<string, string> | undefined, name: string): string | undefined {
  const value = args?.[name]?.trim();
  return value || undefined;
}

export function listPromptDefinitions(): PromptDefinition[] {
  return PROMPTS;
}

export function buildPromptMessage(name: string, args?: Record<string, string>) {
  switch (name) {
    case "search": {
      const query = requireStringArg(args, "query");
      return {
        description: "Use SearXNG for a general web search.",
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Use the \`searxng_web_search\` tool for this query: "${query}". ` +
                `Return the most relevant results and summarize the key findings briefly.`,
            },
          },
        ],
      };
    }
    case "headlines": {
      const topic = optionalStringArg(args, "topic");
      const topicText = topic ? ` about ${topic}` : "";
      return {
        description: "Use SearXNG to retrieve current headlines.",
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Use the \`searxng_news_headlines\` tool to get current headlines${topicText}. ` +
                `Present the top headlines in a concise list.`,
            },
          },
        ],
      };
    }
    case "images": {
      const query = requireStringArg(args, "query");
      return {
        description: "Use SearXNG to retrieve image search results.",
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Use the \`searxng_image_search\` tool for this query: "${query}". ` +
                `Return the most relevant image results with short descriptions.`,
            },
          },
        ],
      };
    }
    case "videos": {
      const query = requireStringArg(args, "query");
      return {
        description: "Use SearXNG to retrieve video search results.",
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Use the \`searxng_video_search\` tool for this query: "${query}". ` +
                `Return the most relevant video results with short descriptions.`,
            },
          },
        ],
      };
    }
    case "search-and-read": {
      const query = requireStringArg(args, "query");
      return {
        description: "Use SearXNG to search and then read the top results.",
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text:
                `Use the \`searxng_search_and_read\` tool for this query: "${query}". ` +
                `Summarize the retrieved pages and cite the most relevant URLs from the results.`,
            },
          },
        ],
      };
    }
    default:
      throw new Error(`Unknown prompt: ${name}`);
  }
}
