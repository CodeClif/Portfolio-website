# Experiment 03 — PHP vs Go

A controlled local HTTP microbenchmark. Both servers implement the same GET /api/report endpoint over 1,000 synthetic records and return the same JSON fields. Each measured response must match the expected output.

Run with Go 1.22+, PHP CLI and Python 3:
```sh
python3 benchmark.py
```
The harness runs 500 requests per trial, three trials per implementation at concurrency 1 and 8, with warmup and alternating execution order. It reports throughput, median latency and p95 latency. Connections are closed after each request.

Limitations: PHP's built-in development server is single-worker by default; Go uses GOMAXPROCS=1, which limits Go scheduler parallelism but is not a hardware CPU quota. This is a comparison of two local server setups, not production PHP-FPM vs Go, not a database benchmark, and not a language-wide speed claim. Do not publish unverified or invented timings. The next step is to add a production-style PHP configuration, document runtime versions/resources, and build an accessible results explorer.
