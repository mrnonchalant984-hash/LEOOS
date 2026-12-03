---
name: performance-observability
description: Improve application performance and operational visibility using measurable evidence.
version: 1.0.0
---
# Purpose
Find performance bottlenecks and make failures diagnosable.

## Workflow
1. Establish a baseline using available metrics, traces, logs, and reproducible measurements.
2. Identify the dominant latency, throughput, memory, query, or rendering cost.
3. Prioritize user-visible impact and operational risk.
4. Optimize the bottleneck without changing correctness or authorization.
5. Add structured, privacy-safe events for lifecycle transitions and errors.
6. Track queue age, duration, retries, timeouts, failure rate, and resource use where applicable.
7. Compare before/after measurements and state sample size and limitations.

## Guardrails
Do not invent metrics or add high-cost observability services without approval.
