package handlers

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/example/deployconf-backend/internal/store"
)

func newTestAPI() (*API, *http.ServeMux) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	api := New(store.NewMemory(), logger)
	mux := http.NewServeMux()
	api.Routes(mux)
	return api, mux
}

func doRequest(mux *http.ServeMux, method, path string, body any) *httptest.ResponseRecorder {
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func TestHealth(t *testing.T) {
	_, mux := newTestAPI()
	rec := doRequest(mux, http.MethodGet, "/api/health", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var body map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["status"] != "ok" {
		t.Fatalf("expected status ok, got %v", body)
	}
}

func TestCreateUser_Success(t *testing.T) {
	_, mux := newTestAPI()
	rec := doRequest(mux, http.MethodPost, "/api/users", map[string]any{
		"full_name": "Ada Lovelace",
		"email":     "ada@example.com",
		"phone":     nil,
		"role":      "DevOps Engineer",
		"notes":     nil,
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d: %s", rec.Code, rec.Body.String())
	}
	var user map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &user)
	if user["id"] == "" || user["id"] == nil {
		t.Fatal("expected a generated id")
	}
	if user["created_at"] == "" || user["created_at"] == nil {
		t.Fatal("expected a generated created_at")
	}
}

func TestCreateUser_ValidationErrors(t *testing.T) {
	_, mux := newTestAPI()
	rec := doRequest(mux, http.MethodPost, "/api/users", map[string]any{
		"full_name": "A",
		"email":     "not-an-email",
		"role":      "wizard",
	})
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422, got %d: %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Detail []map[string]any `json:"detail"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	if len(body.Detail) != 3 {
		t.Fatalf("expected 3 field errors (full_name, email, role), got %d: %v", len(body.Detail), body.Detail)
	}
}

func TestCreateUser_DuplicateEmail(t *testing.T) {
	_, mux := newTestAPI()
	payload := map[string]any{
		"full_name": "Grace Hopper", "email": "grace@example.com", "role": "Software Engineer",
	}
	doRequest(mux, http.MethodPost, "/api/users", payload)
	rec := doRequest(mux, http.MethodPost, "/api/users", payload)
	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 on duplicate email, got %d: %s", rec.Code, rec.Body.String())
	}
}

func TestListUsers_EmptyIsArray(t *testing.T) {
	_, mux := newTestAPI()
	rec := doRequest(mux, http.MethodGet, "/api/users", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if rec.Body.String() != "[]\n" {
		t.Fatalf("expected empty JSON array, got %q", rec.Body.String())
	}
}

func TestGetAndDeleteUser_NotFound(t *testing.T) {
	_, mux := newTestAPI()

	rec := doRequest(mux, http.MethodGet, "/api/users/usr_doesnotexist", nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 on get, got %d", rec.Code)
	}

	rec = doRequest(mux, http.MethodDelete, "/api/users/usr_doesnotexist", nil)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 on delete, got %d", rec.Code)
	}
}

func TestCreateGetDeleteUser_RoundTrip(t *testing.T) {
	_, mux := newTestAPI()

	createRec := doRequest(mux, http.MethodPost, "/api/users", map[string]any{
		"full_name": "Linus Torvalds", "email": "linus@example.com", "role": "DevOps Engineer",
	})
	var created map[string]any
	_ = json.Unmarshal(createRec.Body.Bytes(), &created)
	id := created["id"].(string)

	getRec := doRequest(mux, http.MethodGet, "/api/users/"+id, nil)
	if getRec.Code != http.StatusOK {
		t.Fatalf("expected 200 on get, got %d", getRec.Code)
	}

	delRec := doRequest(mux, http.MethodDelete, "/api/users/"+id, nil)
	if delRec.Code != http.StatusNoContent {
		t.Fatalf("expected 204 on delete, got %d", delRec.Code)
	}

	getAfterDeleteRec := doRequest(mux, http.MethodGet, "/api/users/"+id, nil)
	if getAfterDeleteRec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 after delete, got %d", getAfterDeleteRec.Code)
	}
}
