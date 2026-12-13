# Go Race

A small concurrency experiment for the portfolio. Each simulated I/O job sleeps for 40 ms. Compare one worker with a bounded worker pool. The timings are observed, not fabricated; this is not a CPU benchmark.

## Native Go

From this directory:

```sh
go run .
go test -race ./...
```

## Browser

From the portfolio root, with Go installed:

```sh
npm run generate:go
npm run dev
```

Open /Portfolio-website/go-race/ locally (or /go-race/ for the IPFS build). The browser executes the actual Go worker pool via WebAssembly; JavaScript only controls and renders the UI. The portfolio build generates the binary and matching runtime automatically. No third-party package, server or database is required.
