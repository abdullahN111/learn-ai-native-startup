/**
 * Step 29: OpenAPI 3.1 Generator (`src/api/openapi.ts`).
 *
 * Generates `GET /api/v1/openapi.json` mechanically from the exact single-definition
 * Zod 4 schemas in `SLICE_A_TOOL_DEFINITIONS` (`src/tools/index.ts`) and public API
 * schemas so docs and runtime validation never drift.
 */

import { z } from 'zod';
import {
  PublicAskBooksRequestSchema,
  PublicRecordExpenseRequestSchema,
  PublicStartCloseRequestSchema,
} from '../contracts.js';
import { SLICE_A_TOOL_DEFINITIONS } from '../tools/index.js';
import { CreateApiKeyRequestSchema } from './api-keys.js';
import {
  CreateWebhookSubscriptionSchema,
  EmitOutboundWebhookSchema,
} from '../webhooks/outbound.js';
import {
  CreateWorkerDefinitionInputSchema,
  PlatformAssignmentRequestSchema,
} from '../platform/types.js';

function zodToJsonSchemaSafe(schema: z.ZodTypeAny): Record<string, unknown> {
  try {
    const fn = (
      z as unknown as {
        toJSONSchema?: (
          s: z.ZodTypeAny,
          opts?: { unrepresentable?: 'any' | 'throw' },
        ) => Record<string, unknown>;
      }
    ).toJSONSchema;
    if (typeof fn === 'function') {
      return fn(schema, { unrepresentable: 'any' });
    }
  } catch {
    // Fallback below if schema contains runtime-only refinements
  }
  return { type: 'object', additionalProperties: false };
}

export function buildLedgerDeskOpenApiDocument(baseUrl?: string): Record<string, unknown> {
  const toolSchemas: Record<string, Record<string, unknown>> = {};
  const toolCatalog: Array<Record<string, unknown>> = [];

  for (const def of SLICE_A_TOOL_DEFINITIONS) {
    const jsonSchema = zodToJsonSchemaSafe(def.inputSchema);
    const schemaName = `ToolInput_${def.name}`;
    toolSchemas[schemaName] = jsonSchema;
    toolCatalog.push({
      name: def.name,
      description: def.description,
      annotations: def.annotations,
      requiredRoles: [...def.requiredRoles],
      inputSchema: jsonSchema,
    });
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Ledger Desk Public API',
      version: '1.0.0',
      description:
        'Public HTTP API for Ledger Desk (Universal AI Application — third door). Calls the exact same single-definition Zod 4 tool layer, tenant isolation module, and role contract as the standalone AI Worker and MCP server.',
    },
    servers: [
      {
        url: baseUrl?.trim() || 'https://ledger-desk-staging.workers.dev',
      },
    ],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'ld_live_<company-api-key>',
          description:
            'Company-scoped, role-scoped, revocable API key created by the company owner (shown once, stored only as SHA-256 hash).',
        },
      },
      schemas: {
        ...toolSchemas,
        PublicAskBooksRequest: zodToJsonSchemaSafe(PublicAskBooksRequestSchema),
        PublicRecordExpenseRequest: zodToJsonSchemaSafe(
          PublicRecordExpenseRequestSchema,
        ),
        PublicStartCloseRequest: zodToJsonSchemaSafe(
          PublicStartCloseRequestSchema,
        ),
        CreateApiKeyRequest: zodToJsonSchemaSafe(CreateApiKeyRequestSchema),
        CreateWebhookSubscriptionRequest: zodToJsonSchemaSafe(
          CreateWebhookSubscriptionSchema,
        ),
        EmitOutboundWebhookRequest: zodToJsonSchemaSafe(
          EmitOutboundWebhookSchema,
        ),
        CreateWorkerDefinitionRequest: zodToJsonSchemaSafe(
          CreateWorkerDefinitionInputSchema,
        ),
        PlatformAssignmentRequest: zodToJsonSchemaSafe(
          PlatformAssignmentRequestSchema,
        ),
      },
    },
    paths: {
      '/api/v1/openapi.json': {
        get: {
          summary: 'OpenAPI 3.1 specification generated from the single tool layer',
          security: [],
          responses: {
            '200': { description: 'OpenAPI 3.1 JSON document' },
          },
        },
      },
      '/api/v1/books/summary': {
        get: {
          operationId: 'query_monthly_close_summary',
          summary: 'Read reconciled monthly close summary (scope: books:read)',
          parameters: [
            {
              name: 'month',
              in: 'query',
              required: true,
              schema: { type: 'string', pattern: '^\\d{4}-\\d{2}$' },
            },
          ],
          responses: {
            '200': { description: 'Monthly close summary in exact whole PKR' },
            '401': { description: 'Unauthorized or revoked API key' },
            '403': { description: 'Insufficient scope or cross-tenant spoof rejected' },
            '429': { description: 'Per-key rate limit exceeded' },
          },
        },
      },
      '/api/v1/books/ask': {
        post: {
          operationId: 'ask_books',
          summary: 'Ask cited financial questions against company books (scope: books:read)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/PublicAskBooksRequest' },
              },
            },
          },
          responses: {
            '200': { description: 'Cited answer with as-of date and KSoR rule references' },
          },
        },
      },
      '/api/v1/expenses': {
        get: {
          summary: 'List company expenses for a month (scope: books:read)',
          responses: { '200': { description: 'Company-scoped expenses' } },
        },
        post: {
          operationId: 'record_expense',
          summary: 'Record an expense with optional receipt (scope: expenses:write)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/PublicRecordExpenseRequest' },
              },
            },
          },
          responses: { '200': { description: 'Expense recorded via DSoR pipeline' } },
        },
      },
      '/api/v1/closes/start': {
        post: {
          operationId: 'start_close',
          summary: 'Start a Monthly Close Pack workflow (scope: closes:manage)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/PublicStartCloseRequest' },
              },
            },
          },
          responses: { '200': { description: 'Close workflow started' } },
        },
      },
      '/api/v1/api-keys': {
        get: {
          summary: 'List company API keys (prefix & metadata only; owner only)',
          responses: { '200': { description: 'List of API key metadata' } },
        },
        post: {
          summary: 'Create a scoped company API key (shown once; owner only; close:approve forbidden)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CreateApiKeyRequest' },
              },
            },
          },
          responses: { '201': { description: 'Created API key (plaintext shown once)' } },
        },
      },
      '/api/v1/webhooks': {
        get: {
          summary: 'List company outbound webhook subscriptions (owner only)',
          responses: { '200': { description: 'Company webhook subscriptions' } },
        },
        post: {
          summary: 'Create signed outbound webhook subscription (owner only)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/CreateWebhookSubscriptionRequest',
                },
              },
            },
          },
          responses: { '201': { description: 'Subscription created (secret shown once)' } },
        },
      },
      '/api/v1/platform/workers': {
        get: {
          summary: 'List versioned platform worker definitions',
          responses: { '200': { description: 'Active worker definitions and version history' } },
        },
        post: {
          summary: 'Register or publish a new version of a worker definition (owner only)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/CreateWorkerDefinitionRequest',
                },
              },
            },
          },
          responses: { '201': { description: 'Versioned worker definition saved' } },
        },
      },
      '/api/v1/platform/assignments': {
        post: {
          summary: 'Route a governed worker assignment through control plane & AI Gateway router',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/PlatformAssignmentRequest',
                },
              },
            },
          },
          responses: {
            '200': { description: 'Assignment routed and charged to worker + company' },
            '403': { description: 'Role contract or data class denied in code' },
            '409': { description: 'Worker suspended or retired' },
            '503': { description: 'Fail-closed policy fallback refusal' },
          },
        },
      },
      '/api/v1/platform/routing-report': {
        get: {
          summary: 'Weekly routing report grouped by worker, model, activity, data class, and fallbacks',
          responses: { '200': { description: 'Company-scoped routing report' } },
        },
      },
    },
    'x-ledger-desk-tools': toolCatalog,
  };
}
