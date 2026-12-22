# Redis

Start the local service with docker compose up -d redis. Configure REDIS_URL in the API environment. Keep passwords out of source and logs. Recent fixes are cached under transport:<school UUID>:<trip UUID> with a 90-second TTL. Trip state and attendance updates invalidate the entry. PostgreSQL is the authoritative read path. The cache is best effort. Redis failover and cross-instance propagation are unverified.
