# AI analytics insights

The analytics page can generate up to three short observations from school-wide aggregate metrics. The API compares the selected period with the previous period of the same length. It can include attendance rate, admissions, net fee collection and the current academic-year average score when enough aggregate records are available.

AI insights are disabled by default. To enable the feature in a development deployment, configure the API environment without committing secrets:

```dotenv
AI_INSIGHTS_ENABLED=true
OPENAI_API_KEY=your-server-side-api-key
# Optional; defaults to gpt-6.2-sol.
OPENAI_ANALYTICS_MODEL=gpt-6.2-sol
```

Restart the API after changing its environment. The key is read only by the API; it is never returned to the browser. Without both the opt-in flag and key, the UI displays that AI insights are unavailable and no provider request is made.

## Data handling

Generating insights is an explicit School Admin action. The request sends selected-period and prior-period aggregate values to the configured OpenAI Responses API. Student and staff records, identifiers, school names, class names and section names are omitted. Attendance and academic metrics are suppressed below minimum cohort sizes. Net fee collection remains an aggregate school-level value, so administrators should confirm the school's privacy and provider requirements before enabling this feature.

The API requests structured JSON output, limits generated content, validates evidence references against the metrics it supplied, applies a five-request-per-minute route limit and sets `store: false`. The application does not persist the provider prompt or generated text. Provider-side processing and retention remain subject to the configured provider's terms and the school's approval. Evidence values shown in the browser come from the analytics database, not model-generated numbers. Suggestions are advisory; the system does not make student-level or staff-level decisions.

The integration uses the OpenAI [Responses API](https://platform.openai.com/docs/api-reference/responses/create) and [Structured Outputs](https://platform.openai.com/docs/guides/structured-outputs). A configured provider credential and approved privacy review are required before production use.
