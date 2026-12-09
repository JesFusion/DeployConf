// Package logging centralizes the backend's structured logging setup so
// every log line - startup, request logging (internal/handlers/middleware.go),
// and error logging (internal/handlers/handlers.go) - shares one consistent
// JSON shape, level, and set of base fields. That consistency is what makes
// the logs usable once Filebeat ships them into Elasticsearch: every line
// has the same "service", "level", "msg" and "time" keys to filter/query on
// in Kibana (see k8s/monitoring/filebeat-values.yaml and ARCHITECTURE.md's
// "Observability" section).
//
// This plays the same role here that Python's `logging` module would play
// in a FastAPI backend: one shared, structured logger instance threaded
// through the app, writing JSON to stdout for the container runtime to
// capture - just built on Go's standard-library `log/slog` instead.
package logging

import (
	"log/slog"
	"os"
	"strings"
)

// New builds the backend's single shared *slog.Logger: JSON to stdout (so
// `kubectl logs` and Filebeat both see structured lines, not plain text),
// every line tagged with "service" so Elasticsearch/Kibana can filter
// DeployConf's logs out from everything else in the cluster, and a level
// controlled by the LOG_LEVEL env var (defaults to "info").
//
//	LOG_LEVEL=debug  verbose - every request, including /healthz
//	LOG_LEVEL=info   default - requests, startup/shutdown, errors
//	LOG_LEVEL=warn   only unexpected conditions
//	LOG_LEVEL=error  only failures
func New(service string) *slog.Logger {
	handler := slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: parseLevel(os.Getenv("LOG_LEVEL")),
	})
	return slog.New(handler).With("service", service)
}

func parseLevel(raw string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}
