// Package handlers implements every endpoint in ARCHITECTURE.md on top of
// the store.Store interface, matching paths, status codes and JSON/error
// shapes exactly so the existing frontend (js/api.js) needs zero changes.
package handlers

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/example/deployconf-backend/internal/models"
	"github.com/example/deployconf-backend/internal/store"
)

type API struct {
	Store  store.Store
	Logger *slog.Logger
}

func New(s store.Store, logger *slog.Logger) *API {
	return &API{Store: s, Logger: logger}
}

// Routes registers every endpoint on mux using Go 1.22's method-aware
// ServeMux patterns, so no routing library dependency is needed.
func (a *API) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/health", a.handleHealth)
	mux.HandleFunc("POST /api/users", a.handleCreateUser)
	mux.HandleFunc("GET /api/users", a.handleListUsers)
	mux.HandleFunc("GET /api/users/{id}", a.handleGetUser)
	mux.HandleFunc("DELETE /api/users/{id}", a.handleDeleteUser)

	// Kubernetes liveness probe: no dependencies, always 200 if the process
	// is serving HTTP at all. Separate from /api/health, which is the
	// contract's own app-level check.
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("ok"))
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if body != nil {
		_ = json.NewEncoder(w).Encode(body)
	}
}

func writeDetail(w http.ResponseWriter, status int, detail string) {
	writeJSON(w, status, map[string]string{"detail": detail})
}

func writeFieldErrors(w http.ResponseWriter, errs []models.FieldError) {
	writeJSON(w, http.StatusUnprocessableEntity, map[string]any{"detail": errs})
}

func (a *API) handleHealth(w http.ResponseWriter, r *http.Request) {
	// Deliberately does not touch the store: ARCHITECTURE.md says this
	// endpoint "should not touch the database".
	writeJSON(w, http.StatusOK, map[string]string{
		"status":    "ok",
		"timestamp": models.NowISO8601(time.Now()),
	})
}

func (a *API) handleCreateUser(w http.ResponseWriter, r *http.Request) {
	var req models.CreateUserRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeFieldErrors(w, []models.FieldError{{
			Loc: []string{"body"}, Type: "value_error.jsondecode", Msg: "Invalid JSON body.",
		}})
		return
	}
	req = req.Normalize()

	if fieldErrs := req.Validate(); len(fieldErrs) > 0 {
		writeFieldErrors(w, fieldErrs)
		return
	}

	user := models.User{
		ID:        models.NewUserID(),
		FullName:  req.FullName,
		Email:     req.Email,
		Phone:     req.Phone,
		Role:      req.Role,
		Notes:     req.Notes,
		CreatedAt: models.NowISO8601(time.Now()),
	}

	created, err := a.Store.CreateUser(r.Context(), user)
	switch {
	case errors.Is(err, store.ErrDuplicateEmail):
		writeDetail(w, http.StatusConflict, "A user with this email already exists.")
		return
	case err != nil:
		a.Logger.Error("create_user failed", "error", err)
		writeDetail(w, http.StatusInternalServerError, "Internal server error.")
		return
	}

	writeJSON(w, http.StatusCreated, created)
}

func (a *API) handleListUsers(w http.ResponseWriter, r *http.Request) {
	users, err := a.Store.ListUsers(r.Context())
	if err != nil {
		a.Logger.Error("list_users failed", "error", err)
		writeDetail(w, http.StatusInternalServerError, "Internal server error.")
		return
	}
	writeJSON(w, http.StatusOK, users)
}

func (a *API) handleGetUser(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	user, err := a.Store.GetUser(r.Context(), id)
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeDetail(w, http.StatusNotFound, "User with id '"+id+"' was not found.")
		return
	case err != nil:
		a.Logger.Error("get_user failed", "error", err)
		writeDetail(w, http.StatusInternalServerError, "Internal server error.")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (a *API) handleDeleteUser(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	err := a.Store.DeleteUser(r.Context(), id)
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeDetail(w, http.StatusNotFound, "User with id '"+id+"' was not found.")
		return
	case err != nil:
		a.Logger.Error("delete_user failed", "error", err)
		writeDetail(w, http.StatusInternalServerError, "Internal server error.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
