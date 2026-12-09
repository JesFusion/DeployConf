package store

import (
	"context"
	"sort"
	"strings"
	"sync"

	"github.com/example/deployconf-backend/internal/models"
)

// Memory is an in-process Store used by unit tests (internal/handlers/*_test.go)
// so handler logic can be verified without DynamoDB or AWS credentials.
type Memory struct {
	mu    sync.RWMutex
	users map[string]models.User
}

func NewMemory() *Memory {
	return &Memory{users: make(map[string]models.User)}
}

func (m *Memory) Ping(ctx context.Context) error { return nil }

func (m *Memory) CreateUser(ctx context.Context, user models.User) (models.User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()

	lower := strings.ToLower(user.Email)
	for _, u := range m.users {
		if strings.ToLower(u.Email) == lower {
			return models.User{}, ErrDuplicateEmail
		}
	}
	m.users[user.ID] = user
	return user, nil
}

func (m *Memory) ListUsers(ctx context.Context) ([]models.User, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	out := make([]models.User, 0, len(m.users))
	for _, u := range m.users {
		out = append(out, u)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt > out[j].CreatedAt })
	return out, nil
}

func (m *Memory) GetUser(ctx context.Context, id string) (models.User, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	u, ok := m.users[id]
	if !ok {
		return models.User{}, ErrNotFound
	}
	return u, nil
}

func (m *Memory) DeleteUser(ctx context.Context, id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if _, ok := m.users[id]; !ok {
		return ErrNotFound
	}
	delete(m.users, id)
	return nil
}
