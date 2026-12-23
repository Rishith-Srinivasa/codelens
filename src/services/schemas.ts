import { z } from 'zod';

export const variableStateSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  value: z.string(),
  changed: z.boolean().optional(),
});

export const flowNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['start', 'process', 'condition', 'loop', 'call', 'return', 'end']),
  lineStart: z.number().int().min(1),
  lineEnd: z.number().int().min(1),
});

export const flowEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
});

export const executionStepSchema = z.object({
  stepNumber: z.number().int().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  detail: z.string().min(1),
  lineStart: z.number().int().min(1),
  lineEnd: z.number().int().min(1),
  variables: z.array(variableStateSchema),
  activeNodeId: z.string().optional(),
});

export const explainResultSchema = z.object({
  detectedLanguage: z.string().min(1),
  overview: z.string().min(1),
  complexity: z.string().min(1),
  steps: z.array(executionStepSchema).min(1),
  flowGraph: z.object({
    nodes: z.array(flowNodeSchema).min(1),
    edges: z.array(flowEdgeSchema),
  }),
});

export const diagnosticItemSchema = z.object({
  id: z.string().min(1),
  severity: z.enum(['syntax', 'logic', 'performance']),
  confidence: z.enum(['high', 'medium', 'low']),
  title: z.string().min(1),
  lineStart: z.number().int().min(1),
  lineEnd: z.number().int().min(1),
  originalSnippet: z.string(),
  cause: z.string().min(1),
  replacement: z.string(),
  explanation: z.string().min(1),
});

export const auditResultSchema = z.object({
  detectedLanguage: z.string().min(1),
  healthSummary: z.string().min(1),
  uncertaintyNote: z.string().optional(),
  diagnostics: z.array(diagnosticItemSchema),
});

export const translateResultSchema = z.object({
  sourceLanguage: z.string().min(1),
  targetLanguage: z.string().min(1),
  translatedCode: z.string().min(1),
  notes: z.array(z.string()),
});
