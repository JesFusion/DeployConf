package log


import (
	"log/slog"

	"os"
)



func NewLog(
	the_service string,
) *slog.Logger {
	
	the_handler := slog.NewJSONHandler(
		os.Stdout,
		&slog.HandlerOptions{

			Level: levelParsing(
				os.Getenv("LGLVL"),
			),
		},
	)

	return slog.New(the_handler).With("the_service", the_service)
}







