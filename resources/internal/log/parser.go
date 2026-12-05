package log

import (
	"strings"

	"log/slog"
)


func levelParsing(raw_input string) slog.Level {

	switch strings.ToLower(strings.TrimSpace(raw_input)) {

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



