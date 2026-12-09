// Command server is the DeployConf backend: implements ARCHITECTURE.md on
// top of DynamoDB. Configuration is entirely via environment variables (set
// by k8s/backend-deployment.yaml), per twelve-factor practice:
//
//	PORT                   default "8080"
//	USERS_TABLE            required, DynamoDB table name for user records
//	EMAIL_LOCK_TABLE       required, DynamoDB table name for email uniqueness
//	AWS_REGION             set automatically by EKS/IRSA; aws-sdk-go-v2 also
//	                       reads it from the pod's environment if set explicitly
//	CORS_ALLOWED_ORIGINS   optional, comma-separated, for local dev only
//	LOG_LEVEL              optional: debug|info|warn|error, default "info"
//
// AWS credentials are never read from env vars or files here: in-cluster,
// config.LoadDefaultConfig picks them up automatically via IRSA (the pod's
// ServiceAccount is annotated with an IAM role ARN, see
// infra/terraform/iam.tf and k8s/backend-deployment.yaml).
package main

import (
	"context"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/prometheus/client_golang/prometheus/promhttp"

	"github.com/example/deployconf-backend/internal/handlers"
	"github.com/example/deployconf-backend/internal/logging"
	"github.com/example/deployconf-backend/internal/store"
)

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func main() {
	logger := logging.New("deployconf-backend")

	usersTable := os.Getenv("USERS_TABLE")
	emailsTable := os.Getenv("EMAIL_LOCK_TABLE")
	if usersTable == "" || emailsTable == "" {
		logger.Error("USERS_TABLE and EMAIL_LOCK_TABLE must both be set")
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	awsCfg, err := config.LoadDefaultConfig(ctx)
	if err != nil {
		logger.Error("failed to load AWS config", "error", err)
		os.Exit(1)
	}

	var dynamoClient *dynamodb.Client
	if endpoint := os.Getenv("DYNAMODB_ENDPOINT"); endpoint != "" {
		// Local dev only: points at the dynamodb-local container started by
		// docker-compose.local.yml instead of real AWS. IRSA/real AWS
		// deployments never set this var.
		logger.Info("using local DynamoDB endpoint override", "endpoint", endpoint)
		dynamoClient = dynamodb.NewFromConfig(awsCfg, func(o *dynamodb.Options) {
			o.BaseEndpoint = &endpoint
		})
	} else {
		dynamoClient = dynamodb.NewFromConfig(awsCfg)
	}

	s := store.NewDynamo(dynamoClient, usersTable, emailsTable)
	api := handlers.New(s, logger)

	mux := http.NewServeMux()
	api.Routes(mux)
	mux.Handle("GET /metrics", promhttp.Handler())

	var corsOrigins []string
	if raw := os.Getenv("CORS_ALLOWED_ORIGINS"); raw != "" {
		corsOrigins = strings.Split(raw, ",")
	}

	var h http.Handler = mux
	h = handlers.WithCORS(corsOrigins, h)
	h = handlers.WithObservability(logger, h)

	srv := &http.Server{
		Addr:              ":" + getenv("PORT", "8080"),
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		logger.Info("server starting", "addr", srv.Addr, "users_table", usersTable)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("server failed", "error", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	logger.Info("shutting down")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("graceful shutdown failed", "error", err)
	}
}
