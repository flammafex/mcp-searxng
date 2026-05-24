#!/usr/bin/env tsx

/**
 * Unit Tests: research.ts
 *
 * Tests for the SearXNG research evidence pipeline
 */

import { strict as assert } from 'node:assert';
import { chunkMarkdown, performResearch, summarizeResearchBundle } from '../../src/research.js';
import { testFunction, createTestResults, printTestSummary } from '../helpers/test-utils.js';
import { createMockServer } from '../helpers/mock-server.js';
import { EnvManager } from '../helpers/env-utils.js';
import { FetchMocker } from '../helpers/mock-fetch.js';
import { urlCache } from '../../src/cache.js';

const results = createTestResults();
const envManager = new EnvManager();
const fetchMocker = new FetchMocker();

async function runTests() {
  console.log('🧪 Testing: research.ts\n');

  await testFunction('chunkMarkdown keeps headings and splits long content', () => {
    const markdown = [
      '# Alpha Topic',
      '',
      'Alpha content explains the relevant topic in a concise paragraph.',
      '',
      'Beta content is unrelated but long enough to become its own block. '.repeat(20),
    ].join('\n');

    const chunks = chunkMarkdown(markdown, { targetChars: 180, overlapChars: 40 });
    assert.ok(chunks.length >= 2);
    assert.ok(chunks[0].includes('Alpha Topic'));
    assert.ok(chunks.some((chunk) => chunk.includes('Beta content')));
  }, results);

  await testFunction('performResearch returns ranked evidence and read errors', async () => {
    envManager.set('SEARXNG_URL', 'https://test-searx.example.com');
    urlCache.clear();

    const calls: string[] = [];
    fetchMocker.mock(async (url: string | URL | Request) => {
      const urlText = url.toString();
      calls.push(urlText);

      if (urlText.includes('/search')) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => '',
          json: async () => ({
            query: 'python async search',
            results: [
              {
                title: 'Python Async Search',
                url: 'https://example.com/python',
                content: 'Python asyncio search guide.',
                score: 9,
                engine: 'test',
              },
              {
                title: 'Bread Recipes',
                url: 'https://example.com/bread',
                content: 'Bread recipes use flour and yeast.',
                score: 8,
                engine: 'test',
              },
              {
                title: 'Broken Result',
                url: 'https://example.com/broken',
                content: 'Unavailable page.',
                score: 7,
                engine: 'test',
              },
            ],
          }),
        } as Response;
      }

      if (urlText === 'https://example.com/python') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => '<html><body><h1>Python Async Search</h1><p>Python asyncio search uses async tasks and event loops.</p><p>Bread recipes use flour.</p></body></html>',
          json: async () => ({}),
        } as Response;
      }

      if (urlText === 'https://example.com/bread') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => '<html><body><h1>Bread Recipes</h1><p>Bread recipes use flour and yeast.</p></body></html>',
          json: async () => ({}),
        } as Response;
      }

      return {
        ok: false,
        status: 500,
        statusText: 'Server Error',
        text: async () => 'broken',
        json: async () => ({}),
      } as Response;
    });

    const result = await performResearch(createMockServer() as any, {
      query: 'python async search',
      max_results: 3,
      max_chunks: 2,
      max_chunks_per_source: 1,
      max_content_length: 5000,
      chunk_target_chars: 240,
      chunk_overlap_chars: 40,
    });

    assert.equal(result.response_mode, 'evidence');
    assert.equal(result.sources.length, 3);
    assert.equal(result.errors.length, 1);
    assert.equal(result.evidence.length, 2);
    assert.equal(result.evidence[0].url, 'https://example.com/python');
    assert.ok(result.evidence[0].text.includes('Python asyncio search'));
    assert.ok(result.evidence[0].matched_terms.includes('python'));
    assert.equal(result.metadata.sources_read, 2);
    assert.equal(result.metadata.sources_failed, 1);
    assert.ok(calls.some((call) => call.includes('/search')));

    const summary = summarizeResearchBundle(result);
    assert.ok(summary.includes('Research evidence for "python async search"'));
    assert.ok(summary.includes('https://example.com/python'));

    fetchMocker.restore();
    envManager.restore();
    urlCache.clear();
  }, results);

  printTestSummary(results, 'Research Module');
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runTests().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(console.error);
}

export { runTests };
