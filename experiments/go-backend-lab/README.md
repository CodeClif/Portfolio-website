# Go Backend Lab

A real HTTP server built with Go's standard library. The UI and API share an origin. No database, accounts, credentials or stored messages. The public demo token is deliberately not a security boundary. The rate-limit exercise uses a per-instance, in-memory fixed window of five requests per 15 seconds; serverless instances may scale or restart, and it is not a production abuse-prevention system.

Run from this directory:
```
go test -race ./...
go run .
```
Open http://localhost:8080. Set PORT to change the listening port.
