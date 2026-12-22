# Performance observations

Local Chrome testing used a fictional 25-passenger trip and concurrent driver, helper, parent and fleet sessions. A run observed three parent Socket.IO invalidations before completion. The development data includes 240 historical trips plus QA trips. These observations do not establish capacity.

The current location path writes PostgreSQL per accepted fix and queries nearby riders. The last reading is cached in Redis. The overview caps trips at 500 and tracking history at 5,000 fixes. Load, backpressure, concurrent trip scalability, long-term storage and Redis outage benchmarks are pending.

## Local read sample

After the QA trips completed, the Playwright --timings exercise made five groups of four simultaneous authenticated GET /api/v1/school/transport/live requests. All 20 returned HTTP 200 and JSON arrays. Client elapsed time including JSON parsing had a median of 50 ms, p95 of 71 ms and maximum of 71 ms. This measures an idle fleet on localhost. It does not measure location ingestion, active fleet rendering, provider latency or production concurrency.
