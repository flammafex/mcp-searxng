import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { executeWebSearch, buildSearchResponse, limitSearchResponse } from "./search.js";
import { fetchAndConvertToMarkdown } from "./url-reader.js";
import {
  NormalizedSearchResult,
  ResearchArgs,
  SearchToolResponse,
} from "./types.js";

export interface ResearchSource {
  index: number;
  title: string;
  url: string;
  score: number;
  source?: string;
  read_status: "ok" | "error";
  error?: string;
  chunks_total: number;
}

export interface ResearchEvidence {
  source_index: number;
  title: string;
  url: string;
  chunk_index: number;
  score: number;
  text: string;
  matched_terms: string[];
  term_coverage: number;
}

export interface ResearchResponse {
  response_mode: "evidence";
  query: string;
  max_results: number;
  max_chunks: number;
  max_chunks_per_source: number;
  search: SearchToolResponse;
  sources: ResearchSource[];
  evidence: ResearchEvidence[];
  errors: Array<{
    source_index: number;
    title: string;
    url: string;
    error: string;
  }>;
  metadata: {
    chunk_target_chars: number;
    chunk_overlap_chars: number;
    max_content_length: number;
    sources_read: number;
    sources_failed: number;
    chunks_considered: number;
  };
}

interface CandidateChunk {
  source: NormalizedSearchResult;
  sourceIndex: number;
  chunkIndex: number;
  text: string;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "how",
  "in",
  "into",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "this",
  "to",
  "was",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "with",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) ?? [])
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function uniqueTokens(text: string): string[] {
  return Array.from(new Set(tokenize(text)));
}

function jaccard(left: string[], right: string[]): number {
  if (left.length === 0 && right.length === 0) return 1;
  if (left.length === 0 || right.length === 0) return 0;

  const leftSet = new Set(left);
  const rightSet = new Set(right);
  let intersection = 0;
  for (const token of leftSet) {
    if (rightSet.has(token)) intersection++;
  }
  return intersection / (leftSet.size + rightSet.size - intersection);
}

function splitLongText(text: string, targetChars: number, overlapChars: number): string[] {
  if (text.length <= targetChars) {
    return [text];
  }

  const chunks: string[] = [];
  const step = Math.max(1, targetChars - overlapChars);

  for (let start = 0; start < text.length; start += step) {
    let end = Math.min(text.length, start + targetChars);
    if (end < text.length) {
      const lastBoundary = Math.max(
        text.lastIndexOf(". ", end),
        text.lastIndexOf("? ", end),
        text.lastIndexOf("! ", end),
        text.lastIndexOf("\n", end),
        text.lastIndexOf(" ", end),
      );
      if (lastBoundary > start + targetChars * 0.6) {
        end = lastBoundary + 1;
      }
    }

    const chunk = text.slice(start, end).trim();
    if (chunk) {
      chunks.push(chunk);
    }
    if (end >= text.length) {
      break;
    }
  }

  return chunks;
}

export function chunkMarkdown(
  markdown: string,
  options: { targetChars?: number; overlapChars?: number } = {},
): string[] {
  const targetChars = options.targetChars ?? 900;
  const overlapChars = Math.min(options.overlapChars ?? 150, Math.max(0, targetChars - 1));
  const blocks = markdown
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    const text = current.trim();
    if (text) {
      chunks.push(...splitLongText(text, targetChars, overlapChars));
    }
    current = "";
  };

  for (const block of blocks) {
    const blockIsHeading = /^#{1,6}\s+/.test(block);
    if (blockIsHeading && current) {
      flush();
    }

    if (!current) {
      current = block;
      continue;
    }

    if (current.length + block.length + 2 <= targetChars) {
      current = `${current}\n\n${block}`;
      continue;
    }

    flush();
    current = block;
  }

  flush();
  return chunks;
}

function rankEvidenceChunks(query: string, candidates: CandidateChunk[]): ResearchEvidence[] {
  const queryTerms = uniqueTokens(query);
  const documentFrequency = new Map<string, number>();
  const candidateTokens = candidates.map((candidate) => uniqueTokens(`${candidate.source.title} ${candidate.text}`));

  for (const tokens of candidateTokens) {
    for (const token of new Set(tokens)) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  return candidates
    .map((candidate, index) => {
      const allText = `${candidate.source.title} ${candidate.text}`;
      const tokens = tokenize(allText);
      const tokenSet = new Set(tokens);
      const matchedTerms = queryTerms.filter((term) => tokenSet.has(term));
      const termCoverage = queryTerms.length > 0 ? matchedTerms.length / queryTerms.length : 0;

      let score = termCoverage * 3;
      for (const term of matchedTerms) {
        const frequency = tokens.filter((token) => token === term).length;
        const df = documentFrequency.get(term) ?? 0;
        const idf = Math.log((candidates.length + 1) / (df + 1)) + 1;
        score += Math.min(frequency, 5) * idf;
      }

      const titleTokens = new Set(tokenize(candidate.source.title));
      const titleMatches = matchedTerms.filter((term) => titleTokens.has(term)).length;
      score += titleMatches * 1.5;
      score += Math.max(0, candidate.source.score) * 0.05;

      return {
        source_index: candidate.sourceIndex,
        title: candidate.source.title,
        url: candidate.source.url,
        chunk_index: candidate.chunkIndex,
        score,
        text: candidate.text,
        matched_terms: matchedTerms,
        term_coverage: termCoverage,
        originalIndex: index,
      };
    })
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      return left.originalIndex - right.originalIndex;
    })
    .map(({ originalIndex: _originalIndex, ...evidence }) => evidence);
}

function selectEvidence(
  ranked: ResearchEvidence[],
  options: { maxChunks: number; maxChunksPerSource: number },
): ResearchEvidence[] {
  const selected: ResearchEvidence[] = [];
  const sourceCounts = new Map<number, number>();
  const selectedTokenSets: string[][] = [];

  for (const evidence of ranked) {
    if (selected.length >= options.maxChunks) break;

    const sourceCount = sourceCounts.get(evidence.source_index) ?? 0;
    if (sourceCount >= options.maxChunksPerSource) {
      continue;
    }

    const tokens = uniqueTokens(evidence.text);
    if (selectedTokenSets.some((selectedTokens) => jaccard(tokens, selectedTokens) >= 0.88)) {
      continue;
    }

    selected.push(evidence);
    selectedTokenSets.push(tokens);
    sourceCounts.set(evidence.source_index, sourceCount + 1);
  }

  return selected;
}

export function summarizeResearchBundle(result: ResearchResponse): string {
  const lines: string[] = [];
  lines.push(`Research evidence for "${result.query}": ${result.evidence.length} chunk(s) from ${result.metadata.sources_read} source(s).`);

  if (result.evidence.length > 0) {
    lines.push("", "Top evidence:");
    for (const evidence of result.evidence.slice(0, 3)) {
      const excerpt = evidence.text.replace(/\s+/g, " ").trim();
      lines.push(`${evidence.source_index}. ${evidence.title}`);
      lines.push(evidence.url);
      lines.push(excerpt.length > 280 ? `${excerpt.slice(0, 279).trimEnd()}…` : excerpt);
      lines.push("");
    }
  }

  if (result.errors.length > 0) {
    lines.push(`${result.errors.length} source read(s) failed.`);
  }

  return lines.join("\n").trim();
}

export async function performResearch(
  mcpServer: McpServer,
  args: ResearchArgs,
): Promise<ResearchResponse> {
  const maxResults = args.max_results ?? 5;
  const maxChunks = args.max_chunks ?? 12;
  const maxChunksPerSource = args.max_chunks_per_source ?? 4;
  const maxContentLength = args.max_content_length ?? 12000;
  const chunkTargetChars = args.chunk_target_chars ?? 900;
  const chunkOverlapChars = args.chunk_overlap_chars ?? 150;

  const normalizedArgs = {
    ...args,
    response_mode: "normalized" as const,
  };
  const execution = await executeWebSearch(mcpServer, normalizedArgs);
  const search = limitSearchResponse(buildSearchResponse(execution, normalizedArgs), maxResults);
  const selectedResults = execution.normalized.results.slice(0, maxResults);
  const sources: ResearchSource[] = [];
  const errors: ResearchResponse["errors"] = [];
  const candidates: CandidateChunk[] = [];

  await Promise.all(
    selectedResults.map(async (source, sourcePosition) => {
      const sourceIndex = sourcePosition + 1;
      try {
        const markdown = await fetchAndConvertToMarkdown(
          mcpServer,
          source.url,
          10000,
          { maxLength: maxContentLength },
        );
        const chunks = chunkMarkdown(markdown, {
          targetChars: chunkTargetChars,
          overlapChars: chunkOverlapChars,
        });

        sources[sourcePosition] = {
          index: sourceIndex,
          title: source.title,
          url: source.url,
          score: source.score,
          source: source.source,
          read_status: "ok",
          chunks_total: chunks.length,
        };

        chunks.forEach((text, chunkPosition) => {
          candidates.push({
            source,
            sourceIndex,
            chunkIndex: chunkPosition + 1,
            text,
          });
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sources[sourcePosition] = {
          index: sourceIndex,
          title: source.title,
          url: source.url,
          score: source.score,
          source: source.source,
          read_status: "error",
          error: message,
          chunks_total: 0,
        };
        errors.push({
          source_index: sourceIndex,
          title: source.title,
          url: source.url,
          error: message,
        });
      }
    }),
  );

  candidates.sort((left, right) => {
    if (left.sourceIndex !== right.sourceIndex) return left.sourceIndex - right.sourceIndex;
    return left.chunkIndex - right.chunkIndex;
  });
  const ranked = rankEvidenceChunks(args.query, candidates);
  const evidence = selectEvidence(ranked, {
    maxChunks,
    maxChunksPerSource,
  });
  const orderedSources = sources.filter((source): source is ResearchSource => Boolean(source));
  const sourcesRead = orderedSources.filter((source) => source.read_status === "ok").length;

  return {
    response_mode: "evidence",
    query: args.query,
    max_results: maxResults,
    max_chunks: maxChunks,
    max_chunks_per_source: maxChunksPerSource,
    search,
    sources: orderedSources,
    evidence,
    errors,
    metadata: {
      chunk_target_chars: chunkTargetChars,
      chunk_overlap_chars: chunkOverlapChars,
      max_content_length: maxContentLength,
      sources_read: sourcesRead,
      sources_failed: errors.length,
      chunks_considered: candidates.length,
    },
  };
}
