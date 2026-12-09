import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { AnalyticsQuery } from '@smart-school/reporting/analytics';
import { shiftDate } from '@smart-school/reporting/analytics';
import { SchoolAnalyticsService } from './analytics.service.js';

const INSIGHT_DISCLAIMER = 'AI suggestions are advisory. Review the source metrics and use professional judgment before acting.';
const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';

export interface InsightFact {
  id: 'attendance_rate' | 'admissions' | 'net_fee_collection' | 'academic_average';
  label: string;
  current: number;
  previous: number | null;
  unit: 'percent' | 'count' | 'INR';
}

interface ProviderInsight {
  category: 'strength' | 'attention' | 'opportunity';
  title: string;
  summary: string;
  recommendation: string;
  evidenceIds: string[];
}

@Injectable()
export class SchoolAnalyticsInsightsService {
  constructor(private readonly analytics: SchoolAnalyticsService) {}

  status(): { enabled: boolean } {
    return { enabled: this.isEnabled() };
  }

  async generate(schoolId: string, query: AnalyticsQuery) {
    if (!this.isEnabled()) {
      throw new ServiceUnavailableException({
        code: 'AI_INSIGHTS_NOT_CONFIGURED',
        message: 'AI analytics insights have not been enabled for this deployment.',
      });
    }

    const current = await this.analytics.summary(schoolId, query);
    const previousTo = shiftDate(current.period.from, -1);
    const previousFrom = shiftDate(previousTo, -(current.period.days - 1));
    const previous = await this.analytics.summary(schoolId, {
      from: previousFrom,
      to: previousTo,
      timezone: query.timezone,
    });
    const facts = this.buildFacts(current, previous);
    const comparisonPeriod = { from: previous.period.from, to: previous.period.to };

    if (facts.length === 0) {
      return {
        period: current.period,
        comparisonPeriod,
        insights: [],
        disclaimer: INSIGHT_DISCLAIMER,
        message: 'There is not enough comparable aggregate data to generate insights yet.',
      };
    }

    const providerInsights = await this.requestInsights(facts);
    const factById = new Map<string, InsightFact>(facts.map((fact) => [fact.id, fact]));
    const insights = providerInsights.map((insight) => ({
      category: insight.category,
      title: insight.title,
      summary: insight.summary,
      recommendation: insight.recommendation,
      evidence: insight.evidenceIds.map((id) => factById.get(id)!).filter(Boolean),
    }));

    return { period: current.period, comparisonPeriod, insights, disclaimer: INSIGHT_DISCLAIMER };
  }

  private isEnabled(): boolean {
    return process.env.AI_INSIGHTS_ENABLED?.trim().toLowerCase() === 'true'
      && Boolean(process.env.OPENAI_API_KEY?.trim());
  }

  private buildFacts(current: Awaited<ReturnType<SchoolAnalyticsService['summary']>>, previous: Awaited<ReturnType<SchoolAnalyticsService['summary']>>): InsightFact[] {
    const facts: InsightFact[] = [];

    if (
      current.attendance.eligible >= 10
      && previous.attendance.eligible >= 10
      && current.attendance.rate !== null
      && previous.attendance.rate !== null
    ) {
      facts.push({
        id: 'attendance_rate',
        label: 'Attendance rate',
        current: current.attendance.rate,
        previous: previous.attendance.rate,
        unit: 'percent',
      });
    }

    if (current.students.admissions >= 5 && previous.students.admissions >= 5) {
      facts.push({
        id: 'admissions',
        label: 'Student admissions',
        current: current.students.admissions,
        previous: previous.students.admissions,
        unit: 'count',
      });
    }

    if (
      current.fees.paymentsRecorded > 0
      || previous.fees.paymentsRecorded > 0
      || current.fees.refunds > 0
      || previous.fees.refunds > 0
    ) {
      facts.push({
        id: 'net_fee_collection',
        label: 'Net fee collection',
        current: current.fees.collected,
        previous: previous.fees.collected,
        unit: 'INR',
      });
    }

    if (current.academics.scoredMarks >= 10 && current.academics.averageScorePercent !== null) {
      facts.push({
        id: 'academic_average',
        label: 'Current academic-year average exam score',
        current: current.academics.averageScorePercent,
        previous: null,
        unit: 'percent',
      });
    }

    return facts;
  }

  private async requestInsights(facts: InsightFact[]): Promise<ProviderInsight[]> {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw this.providerUnavailable();

    const evidenceIds = facts.map(({ id }) => id);
    const requestBody = {
      model: process.env.OPENAI_ANALYTICS_MODEL?.trim() || 'gpt-6.2-sol',
      instructions: [
        'You analyze anonymized, school-wide aggregate metrics for an education administrator.',
        'The input contains no school name, student or staff names, identifiers, class names, or individual records.',
        'Use only the supplied facts. Return at most three useful observations; return an empty list when the figures do not support one.',
        'Every observation must cite one or two supplied fact IDs. Do not invent values, causes, trends, diagnoses, or individual-level claims.',
        'For facts with a null previous value, describe a current-year snapshot and never claim a change over time.',
        'Keep suggestions practical and non-punitive. Do not recommend decisions about an individual student or staff member.',
        'Do not repeat numeric values in prose; the application will display verified evidence separately.',
      ].join(' '),
      input: JSON.stringify({ facts }),
      max_output_tokens: 700,
      store: false,
      text: {
        format: {
          type: 'json_schema',
          name: 'school_analytics_insights',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              insights: {
                type: 'array',
                maxItems: 3,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    category: { type: 'string', enum: ['strength', 'attention', 'opportunity'] },
                    title: { type: 'string' },
                    summary: { type: 'string' },
                    recommendation: { type: 'string' },
                    evidenceIds: { type: 'array', minItems: 1, maxItems: 2, uniqueItems: true, items: { type: 'string', enum: evidenceIds } },
                  },
                  required: ['category', 'title', 'summary', 'recommendation', 'evidenceIds'],
                },
              },
            },
            required: ['insights'],
          },
        },
      },
    };

    let response: Response;
    try {
      response = await fetch(OPENAI_RESPONSES_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw this.providerUnavailable();
    }
    if (!response.ok) throw this.providerUnavailable();

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw this.providerUnavailable();
    }
    const output = responseOutputText(payload);
    if (!output) throw this.providerUnavailable();

    try {
      return validateProviderInsights(JSON.parse(output), new Set(evidenceIds));
    } catch {
      throw this.providerUnavailable();
    }
  }

  private providerUnavailable(): ServiceUnavailableException {
    return new ServiceUnavailableException({
      code: 'AI_INSIGHTS_UNAVAILABLE',
      message: 'AI insights could not be generated right now. Try again later.',
    });
  }
}

function responseOutputText(payload: unknown): string | null {
  if (!isRecord(payload) || payload['status'] !== 'completed' || !Array.isArray(payload['output'])) return null;
  const text = payload['output']
    .filter(isRecord)
    .filter((item) => item['type'] === 'message' && item['status'] === 'completed')
    .flatMap((item) => Array.isArray(item['content']) ? item['content'] : [])
    .filter(isRecord)
    .filter((content) => content['type'] === 'output_text' && typeof content['text'] === 'string')
    .map((content) => content['text'] as string)
    .join('');
  return text.length > 0 && text.length <= 8_000 ? text : null;
}

function validateProviderInsights(value: unknown, evidenceIds: Set<string>): ProviderInsight[] {
  if (!isRecord(value) || !Array.isArray(value['insights']) || value['insights'].length > 3) {
    throw new Error('Invalid AI insight response.');
  }

  const insights: ProviderInsight[] = [];
  for (const item of value['insights']) {
    if (!isRecord(item)) throw new Error('Invalid AI insight item.');
    const { category, title, summary, recommendation, evidenceIds: references } = item;
    if (
      !['strength', 'attention', 'opportunity'].includes(String(category))
      || !boundedText(title, 100)
      || !boundedText(summary, 360)
      || !boundedText(recommendation, 280)
      || !Array.isArray(references)
      || references.length < 1
      || references.length > 2
      || references.some((id) => typeof id !== 'string' || !evidenceIds.has(id))
    ) {
      throw new Error('Invalid AI insight fields.');
    }
    insights.push({
      category: category as ProviderInsight['category'],
      title: title.trim(),
      summary: summary.trim(),
      recommendation: recommendation.trim(),
      evidenceIds: [...new Set(references as string[])],
    });
  }
  return insights;
}

function boundedText(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maximum;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
