# Experiment 03 — PHP vs Go

The same HTTP report in Go and PHP filters 1,000 synthetic numbers and returns count 333 and total 167161. The benchmark validates every response. Run on Linux with Go 1.22+, PHP CLI with OPcache, Python 3 and taskset:

```sh
python3 benchmark.py > results.json
```

500 requests per trial, three trials per language, concurrency 1 or 8. Servers are pinned to the same one or four logical CPUs in each configuration; Go GOMAXPROCS matches affinity, PHP uses its default single-worker development server or PHP_CLI_SERVER_WORKERS=4. CLI OPcache enabled. Warmup 50 per server/config, alternating execution order, loopback HTTP, new connection per request. The local Python load generator shares host resources. The 2026-12-13 run is recorded in measured-2026-12-13.json (rows grouped by language/configuration, trial number retained); the UI displays medians of trial-level metrics, not pooled percentiles.

**Limits:** PHP CLI server is not PHP-FPM. Logical CPUs are not dedicated resources; PHP's worker setting does not guarantee an exact number of processes. Same-host contention and the short trials create substantial variation. No database, memory or production load measurements. No claims of inherent language speed. A production-style PHP-FPM / Go comparison on isolated hosts is future work. The results explorer is a static view of recorded data, not a live benchmark.
