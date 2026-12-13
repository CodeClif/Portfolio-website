package main

import (
	"embed"
	"encoding/json"
	"errors"
	"io"
	"log"
	"mime"
	"net/http"
	"os"
	"strings"
	"strconv"
	"sync"
	"time"
	"unicode/utf8"
)

//go:embed index.html
var assets embed.FS

type payload map[string]any

type limiter struct {
	mu sync.Mutex
	until time.Time
	used int
}

func (l *limiter) allow(now time.Time) (bool, int) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if !now.Before(l.until) {
		l.until = now.Add(15 * time.Second)
		l.used = 0
	}
	if l.used >= 5 {
		return false, int(l.until.Sub(now)/time.Second)+1
	}
	l.used++
	return true, 0
}

func respond(w http.ResponseWriter, status int, data payload) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(data); err != nil {
		log.Print("response encoding failed")
	}
}

func fail(w http.ResponseWriter, code int, message string) {
	respond(w, code, payload{"error": message})
}

func newHandler() http.Handler {
	quota := &limiter{}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		data, _ := assets.ReadFile("index.html")
		w.Write(data)
	})
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		respond(w, 200, payload{"status": "ok", "language": "Go", "service": "Backend Lab"})
	})
	mux.HandleFunc("POST /api/messages", func(w http.ResponseWriter, r *http.Request) {
		media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if err != nil || media != "application/json" {
			fail(w, 415, "Send JSON with Content-Type: application/json")
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 4096)
		d := json.NewDecoder(r.Body)
		d.DisallowUnknownFields()
		var input struct { Message string `json:"message"` }
		if err := d.Decode(&input); err != nil {
			var large *http.MaxBytesError
			if errors.As(err, &large) { fail(w, 413, "Body exceeds 4 KB"); return }
			fail(w, 400, "Expected a JSON object with a message string")
			return
		}
		if err := d.Decode(new(any)); err != io.EOF {
			var large *http.MaxBytesError
			if errors.As(err, &large) { fail(w, 413, "Body exceeds 4 KB"); return }
			fail(w, 400, "Send exactly one JSON object")
			return
		}
		message := strings.TrimSpace(input.Message)
		if message == "" || utf8.RuneCountInString(message) > 160 {
			fail(w, 422, "Message must contain 1–160 characters")
			return
		}
		respond(w, 200, payload{"message": message, "characters": utf8.RuneCountInString(message), "stored": false})
	})
	mux.HandleFunc("GET /api/profile", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer demo-token" {
			w.Header().Set("WWW-Authenticate", "Bearer")
			fail(w, 401, "Use the public demo-token to try authentication")
			return
		}
		respond(w, 200, payload{"name": "Demo visitor", "role": "learner", "demo": true})
	})
	mux.HandleFunc("GET /api/limited", func(w http.ResponseWriter, r *http.Request) {
		ok, retry := quota.allow(time.Now())
		if !ok {
			w.Header().Set("Retry-After", strconv.Itoa(retry))
			fail(w, 429, "Demo quota for this server instance exhausted. Try again later.")
			return
		}
		respond(w, 200, payload{"status": "allowed", "limit": "5 requests per 15 seconds per server instance"})
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		if strings.HasPrefix(r.URL.Path,"/api/") {
			switch r.URL.Path {
			case "/api/health", "/api/profile", "/api/limited":
				if r.Method != "GET" { w.Header().Set("Allow","GET"); fail(w,405,"Use GET"); return }
			case "/api/messages":
				if r.Method != "POST" { w.Header().Set("Allow","POST"); fail(w,405,"Use POST"); return }
			default:
				fail(w,404,"Endpoint not found"); return
			}
		}
		mux.ServeHTTP(w,r)
	})
}

func main() {
	port := os.Getenv("PORT")
	if port == "" { port = "8080" }
	s := &http.Server{Addr: ":"+port, Handler: newHandler(), ReadHeaderTimeout: 5*time.Second, ReadTimeout: 10*time.Second, WriteTimeout: 10*time.Second, IdleTimeout: 30*time.Second, MaxHeaderBytes: 16384}
	log.Printf("Backend Lab listening on %s", port)
	log.Fatal(s.ListenAndServe())
}
