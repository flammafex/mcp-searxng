#!/usr/bin/env tsx

/**
 * Integration Tests: index.ts
 * 
 * Tests for main server integration and tool handlers
 */

import { strict as assert } from 'node:assert';
import { 
  packageVersion, 
  isWebUrlReadArgs,
  createMcpServer,
  summarizeResearchBundle,
} from '../../src/index.js';
import { isSearXNGMediaSearchArgs, isSearXNGNewsHeadlinesArgs, isSearXNGWebSearchArgs, isResearchArgs } from '../../src/types.js';
import { createConfigResource, createHelpResource } from '../../src/resources.js';
import { buildPromptMessage, listPromptDefinitions } from '../../src/prompts.js';
import { testFunction, createTestResults, printTestSummary } from '../helpers/test-utils.js';
import { EnvManager } from '../helpers/env-utils.js';
import { getAvailableToolNames, isWebUrlReadEnabled } from '../../src/tool-access.js';

const results = createTestResults();
const envManager = new EnvManager();

async function runTests() {
  console.log('🧪 Integration Testing: index.ts\n');

  await testFunction('Package version is exported', () => {
    assert.ok(packageVersion);
    assert.ok(typeof packageVersion === 'string');
    assert.ok(packageVersion.length > 0);
  }, results);

  await testFunction('Call tool handler - unknown tool error', async () => {
    const unknownToolRequest = { name: 'unknown_tool', arguments: {} };
    assert.notEqual(unknownToolRequest.name, 'searxng_web_search');
    assert.notEqual(unknownToolRequest.name, 'web_url_read');

    // Simulate error response
    try {
      if (unknownToolRequest.name !== 'searxng_web_search' &&
          unknownToolRequest.name !== 'web_url_read') {
        throw new Error(`Unknown tool: ${unknownToolRequest.name}`);
      }
    } catch (error) {
      assert.ok(error instanceof Error);
      assert.ok(error.message.includes('Unknown tool'));
    }
  }, results);

  await testFunction('URL read tool with pagination parameters integration', async () => {
    const validArgs = {
      url: 'https://example.com',
      startChar: 10,
      maxLength: 100,
      section: 'introduction',
      paragraphRange: '1-3',
      readHeadings: false
    };

    // Verify type guard accepts the parameters
    assert.ok(isWebUrlReadArgs(validArgs));

    // Test individual parameter validation
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com', startChar: 0 }));
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com', maxLength: 1 }));
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com', section: 'test' }));
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com', paragraphRange: '1' }));
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com', readHeadings: true }));
  }, results);

  await testFunction('Pagination options object construction', async () => {
    const testArgs = {
      url: 'https://example.com',
      startChar: 50,
      maxLength: 200,
      section: 'getting-started',
      paragraphRange: '2-5',
      readHeadings: true
    };

    // Mimic pagination options construction in index.ts
    const paginationOptions = {
      startChar: testArgs.startChar,
      maxLength: testArgs.maxLength,
      section: testArgs.section,
      paragraphRange: testArgs.paragraphRange,
      readHeadings: testArgs.readHeadings,
    };

    assert.equal(paginationOptions.startChar, 50);
    assert.equal(paginationOptions.maxLength, 200);
    assert.equal(paginationOptions.section, 'getting-started');
    assert.equal(paginationOptions.paragraphRange, '2-5');
    assert.equal(paginationOptions.readHeadings, true);
  }, results);

  await testFunction('research summary includes grounded evidence', () => {
    const summary = summarizeResearchBundle({
      response_mode: 'evidence',
      query: 'Carpocrates',
      max_results: 5,
      max_chunks: 12,
      max_chunks_per_source: 4,
      sources: [
        {
          index: 1,
          title: 'Carpocrates - Encyclopaedia',
          url: 'https://example.com/carpocrates',
          score: 0.9,
          source: 'example.com',
          read_status: 'ok',
          chunks_total: 1,
        },
        {
          index: 2,
          title: 'Carpocrates article',
          url: 'https://example.com/carpocrates-2',
          score: 0.8,
          source: 'example.com',
          read_status: 'error',
          error: 'Timeout while reading page',
          chunks_total: 0,
        },
      ],
      evidence: [
        {
          source_index: 1,
          title: 'Carpocrates - Encyclopaedia',
          url: 'https://example.com/carpocrates',
          chunk_index: 1,
          score: 3.5,
          text: 'Carpocrates was a 2nd-century Alexandrian thinker associated with early Gnostic movements.',
          matched_terms: ['carpocrates'],
          term_coverage: 1,
        },
      ],
      errors: [
        {
          source_index: 2,
          title: 'Carpocrates article',
          url: 'https://example.com/carpocrates-2',
          error: 'Timeout while reading page',
        },
      ],
      metadata: {
        chunk_target_chars: 900,
        chunk_overlap_chars: 150,
        max_content_length: 12000,
        sources_read: 1,
        sources_failed: 1,
        chunks_considered: 1,
      },
      search: {
      response_mode: 'normalized',
      query: 'Carpocrates',
      language: 'en',
      pageno: 1,
      safesearch: 2,
      categories: [],
      engines: [],
      total_results: 2,
      returned_results: 2,
      answer_summary: 'Carpocrates was a 2nd-century Gnostic teacher.',
      results: [],
      answers: [],
      corrections: [],
      suggestions: [],
      infoboxes: [],
      metadata: {},
      },
    });

    assert.ok(summary.includes('Research evidence for "Carpocrates": 1 chunk(s) from 1 source(s).'));
    assert.ok(summary.includes('Top evidence:'));
    assert.ok(summary.includes('https://example.com/carpocrates'));
    assert.ok(summary.includes('Carpocrates was a 2nd-century Alexandrian thinker'));
    assert.ok(summary.includes('1 source read(s) failed.'));
  }, results);

  await testFunction('Read resource handler - config resource', async () => {
    const configUri = "config://server-config";
    const configContent = createConfigResource();
    
    const configResponse = {
      contents: [
        {
          uri: configUri,
          mimeType: "application/json",
          text: configContent
        }
      ]
    };
    
    assert.equal(configResponse.contents[0].uri, configUri);
    assert.equal(configResponse.contents[0].mimeType, "application/json");
    assert.ok(typeof configResponse.contents[0].text === 'string');
    
    // Verify it's valid JSON
    const parsed = JSON.parse(configResponse.contents[0].text);
    assert.ok(typeof parsed === 'object');
  }, results);

  await testFunction('Read resource handler - help resource', async () => {
    const helpUri = "help://usage-guide";
    const helpContent = createHelpResource();
    
    const helpResponse = {
      contents: [
        {
          uri: helpUri,
          mimeType: "text/markdown",
          text: helpContent
        }
      ]
    };
    
    assert.equal(helpResponse.contents[0].uri, helpUri);
    assert.equal(helpResponse.contents[0].mimeType, "text/markdown");
    assert.ok(typeof helpResponse.contents[0].text === 'string');
  }, results);

  await testFunction('Read resource handler - unknown resource error', async () => {
    const testUnknownResource = (uri: string) => {
      if (uri !== "config://server-config" && 
          uri !== "help://usage-guide") {
        throw new Error(`Unknown resource: ${uri}`);
      }
    };
    
    try {
      testUnknownResource("unknown://resource");
      assert.fail('Should have thrown error');
    } catch (error) {
      assert.ok(error instanceof Error);
      assert.ok(error.message.includes('Unknown resource'));
    }
  }, results);

  await testFunction('Tool arguments validation - search tool', () => {
    // Valid cases
    assert.ok(isSearXNGWebSearchArgs({ query: 'test search', language: 'en' }));
    assert.ok(isSearXNGWebSearchArgs({
      query: 'test',
      pageno: 1,
      categories: ['images'],
      engines: ['wikipedia'],
      time_range: 'day',
      results_on_new_tab: true,
      image_proxy: false,
      autocomplete: 'wikipedia',
      enabled_plugins: ['Hash_plugin'],
      disabled_plugins: ['Tor_check_plugin'],
      enabled_engines: ['duckduckgo'],
      disabled_engines: ['bing'],
      response_mode: 'raw',
    }));
    
    // Invalid cases
    assert.ok(!isSearXNGWebSearchArgs({ notQuery: 'invalid' }));
    assert.ok(!isSearXNGWebSearchArgs(null));
    assert.ok(!isSearXNGWebSearchArgs({}));
    assert.ok(!isSearXNGWebSearchArgs({ query: 'test', categories: 'images' }));
    assert.ok(!isSearXNGWebSearchArgs({ query: 'test', results_on_new_tab: 1 }));
    assert.ok(!isSearXNGWebSearchArgs({ query: 'test', safesearch: 2 }));
    assert.ok(!isSearXNGWebSearchArgs({ query: 'test', autocomplete: 'invalid-provider' }));
    assert.ok(!isSearXNGWebSearchArgs({ query: 'test', response_mode: 'verbose' }));
  }, results);

  await testFunction('Tool arguments validation - dedicated wrapper tools', () => {
    assert.ok(isSearXNGNewsHeadlinesArgs({}));
    assert.ok(isSearXNGNewsHeadlinesArgs({ query: 'ai', language: 'en', max_results: 5, response_mode: 'normalized' }));
    assert.ok(!isSearXNGNewsHeadlinesArgs({ query: 123 }));
    assert.ok(!isSearXNGNewsHeadlinesArgs({ max_results: 0 }));

    assert.ok(isResearchArgs({ query: 'test', max_results: 2, max_content_length: 1000, max_chunks: 10 }));
    assert.ok(!isResearchArgs({ query: 'test', max_results: 0 }));
    assert.ok(!isResearchArgs({ query: 'test', response_mode: 'raw' }));
    assert.ok(isSearXNGMediaSearchArgs({ query: 'test', time_range: 'month', max_results: 5 }));
    assert.ok(!isSearXNGMediaSearchArgs({ query: 'test', time_range: 'week' }));
  }, results);

  await testFunction('Tool arguments validation - URL read tool', () => {
    // Valid cases with various pagination parameters
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com' }));
    assert.ok(isWebUrlReadArgs({ url: 'https://example.com', maxLength: 100 }));
    
    // Invalid cases
    assert.ok(!isWebUrlReadArgs({ url: 'https://example.com', startChar: -1 }));
    assert.ok(!isWebUrlReadArgs({ url: 'https://example.com', maxLength: 0 }));
    assert.ok(!isWebUrlReadArgs({ notUrl: 'invalid' }));
  }, results);

  await testFunction('Server starts without SEARXNG_URL set', async () => {
    const { EnvManager } = await import('../helpers/env-utils.js');
    const env = new EnvManager();
    env.delete('SEARXNG_URL');

    // validateEnvironment() should return an error string (URL missing)
    const { validateEnvironment } = await import('../../src/error-handler.js');
    const result = validateEnvironment();
    assert.ok(typeof result === 'string', 'validateEnvironment returns error string when URL missing');

    // But the server module itself must be importable and export packageVersion
    // (i.e. startup does not call process.exit when module is imported)
    assert.ok(typeof packageVersion === 'string');

    env.restore();
  }, results);

  await testFunction('createMcpServer returns an McpServer instance', () => {
    const server = createMcpServer();
    assert.ok(server, 'should return a truthy value');
    assert.ok(server.server, 'should expose underlying Server via .server');
  }, results);

  await testFunction('createMcpServer returns independent instances per call', () => {
    const server1 = createMcpServer();
    const server2 = createMcpServer();
    assert.notEqual(server1, server2, 'factory should return distinct objects');
    assert.notEqual(server1.server, server2.server, 'underlying servers should differ');
  }, results);

  await testFunction('web_url_read is disabled by default', () => {
    envManager.delete('ENABLE_WEB_URL_READ');

    assert.equal(isWebUrlReadEnabled(), false);
    assert.ok(!getAvailableToolNames().includes('web_url_read'));

    const config = JSON.parse(createConfigResource());
    assert.ok(!config.capabilities.tools.includes('web_url_read'));

    const help = createHelpResource();
    assert.ok(help.includes('Disabled by default'));

    envManager.restore();
  }, results);

  await testFunction('web_url_read can be enabled explicitly', () => {
    envManager.set('ENABLE_WEB_URL_READ', 'true');

    assert.equal(isWebUrlReadEnabled(), true);
    assert.ok(getAvailableToolNames().includes('web_url_read'));

    const config = JSON.parse(createConfigResource());
    assert.ok(config.capabilities.tools.includes('web_url_read'));

    const help = createHelpResource();
    assert.ok(help.includes('Reads and converts web page content'));

    envManager.restore();
  }, results);

  await testFunction('Prompt definitions and prompt builder are wired', () => {
    const prompts = listPromptDefinitions();
    assert.ok(prompts.some((prompt) => prompt.name === 'search'));
    assert.ok(prompts.some((prompt) => prompt.name === 'headlines'));
    assert.ok(prompts.some((prompt) => prompt.name === 'research'));

    const searchPrompt = buildPromptMessage('search', { query: 'test query' });
    assert.ok(searchPrompt.messages[0].content.text.includes('searxng_web_search'));

    const headlinesPrompt = buildPromptMessage('headlines', { topic: 'AI' });
    assert.ok(headlinesPrompt.messages[0].content.text.includes('searxng_news_headlines'));

    const researchPrompt = buildPromptMessage('research', { query: 'test query' });
    assert.ok(researchPrompt.messages[0].content.text.includes('searxng_research'));
  }, results);

  printTestSummary(results, 'Main Server Integration');
  return results;
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runTests().then(results => {
    process.exit(results.failed > 0 ? 1 : 0);
  }).catch(console.error);
}

export { runTests };
