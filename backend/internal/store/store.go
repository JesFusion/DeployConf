// Package store defines the persistence interface used by the HTTP
// handlers, independent of DynamoDB, so handlers can be unit-tested against
// an in-memory fake (see memory.go) without AWS credentials or network
// access.
package store

import (
	"context"
	"errors"

	"github.com/example/deployconf-backend/internal/models"
)

// ErrNotFound is returned by GetUser/DeleteUser when no user has the given id.
var ErrNotFound = errors.New("user not found")

// ErrDuplicateEmail is returned by CreateUser when a user with the same
// (case-insensitive) email already exists.
var ErrDuplicateEmail = errors.New("a user with this email already exists")

// Store is the persistence boundary for user records. The Dynamo
// implementation (dynamo.go) and the in-memory fake (memory.go) both
// satisfy it, which is what lets internal/handlers be tested with `go
// test` and no AWS access at all (the project's stand-in for the
// Pytest-style unit testing called out in the brief).
type Store interface {
	// Ping checks connectivity for the health endpoint. Per
	// ARCHITECTURE.md, /api/health should be lightweight, so Dynamo's
	// implementation does a cheap DescribeTable rather than touching items.
	Ping(ctx context.Context) error

	CreateUser(ctx context.Context, user models.User) (models.User, error)
	ListUsers(ctx context.Context) ([]models.User, error)
	GetUser(ctx context.Context, id string) (models.User, error)
	DeleteUser(ctx context.Context, id string) error
}
