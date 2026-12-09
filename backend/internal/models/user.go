// Package models defines the User resource and the validation rules from
// ARCHITECTURE.md. Keeping validation here (instead of in handlers) means
// handlers.go and store/dynamo_test.go can both reuse the exact same rules.
package models

import (
	"fmt"
	"regexp"
	"strings"
	"time"
)

// User mirrors the JSON shape documented in ARCHITECTURE.md section 3
// exactly: same field names, same nullability (Phone/Notes are pointers so
// `null` round-trips as `nil` instead of an empty string).
type User struct {
	ID        string  `json:"id" dynamodbav:"id"`
	FullName  string  `json:"full_name" dynamodbav:"full_name"`
	Email     string  `json:"email" dynamodbav:"email"`
	Phone     *string `json:"phone" dynamodbav:"phone"`
	Role      string  `json:"role" dynamodbav:"role"`
	Notes     *string `json:"notes" dynamodbav:"notes"`
	CreatedAt string  `json:"created_at" dynamodbav:"created_at"`
}

// CreateUserRequest is the untrusted JSON body for POST /api/users.
type CreateUserRequest struct {
	FullName string  `json:"full_name"`
	Email    string  `json:"email"`
	Phone    *string `json:"phone"`
	Role     string  `json:"role"`
	Notes    *string `json:"notes"`
}

// ValidRoles are the only accepted values for the `role` enum, matching the
// <select id="techRole"> options on the DeployConf registration form
// exactly (see frontend/index.html and ARCHITECTURE.md's API contract).
var ValidRoles = []string{"DevOps Engineer", "Cloud Architect", "Software Engineer", "System Administrator", "Other"}

func isValidRole(role string) bool {
	for _, r := range ValidRoles {
		if r == role {
			return true
		}
	}
	return false
}

var emailPattern = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

// FieldError is one entry of a FastAPI/Pydantic-shaped 422 `detail` array,
// matching what js/api.js already knows how to parse
// (loc: ["body", "<field>"], msg, type).
type FieldError struct {
	Loc  []string `json:"loc"`
	Msg  string   `json:"msg"`
	Type string   `json:"type"`
}

// Validate applies the exact constraints from ARCHITECTURE.md section 3 and
// returns one FieldError per failing field (not just the first), matching
// the mock backend's behavior in the original frontend's js/api.js.
func (r CreateUserRequest) Validate() []FieldError {
	var errs []FieldError

	name := strings.TrimSpace(r.FullName)
	switch {
	case len(name) < 2:
		errs = append(errs, FieldError{
			Loc: []string{"body", "full_name"}, Type: "value_error.any_str.min_length",
			Msg: "ensure this value has at least 2 characters",
		})
	case len(name) > 100:
		errs = append(errs, FieldError{
			Loc: []string{"body", "full_name"}, Type: "value_error.any_str.max_length",
			Msg: "ensure this value has at most 100 characters",
		})
	}

	if !emailPattern.MatchString(strings.TrimSpace(r.Email)) {
		errs = append(errs, FieldError{
			Loc: []string{"body", "email"}, Type: "value_error",
			Msg: "value is not a valid email address",
		})
	}

	if !isValidRole(r.Role) {
		quoted := make([]string, len(ValidRoles))
		for i, v := range ValidRoles {
			quoted[i] = fmt.Sprintf("'%s'", v)
		}
		errs = append(errs, FieldError{
			Loc: []string{"body", "role"}, Type: "type_error.enum",
			Msg: "value is not a valid enumeration member; permitted: " + strings.Join(quoted, ", "),
		})
	}

	if r.Notes != nil && len(*r.Notes) > 500 {
		errs = append(errs, FieldError{
			Loc: []string{"body", "notes"}, Type: "value_error.any_str.max_length",
			Msg: "ensure this value has at most 500 characters",
		})
	}

	return errs
}

// Normalize trims whitespace and converts empty optional strings to nil,
// mirroring normalizeUserPayload() in the frontend's js/api.js so the
// backend behaves identically whether or not the client already normalized.
func (r CreateUserRequest) Normalize() CreateUserRequest {
	trimOrNil := func(s *string) *string {
		if s == nil {
			return nil
		}
		trimmed := strings.TrimSpace(*s)
		if trimmed == "" {
			return nil
		}
		return &trimmed
	}
	return CreateUserRequest{
		FullName: strings.TrimSpace(r.FullName),
		Email:    strings.TrimSpace(r.Email),
		Phone:    trimOrNil(r.Phone),
		Role:     r.Role,
		Notes:    trimOrNil(r.Notes),
	}
}

// NowISO8601 formats a time the way ARCHITECTURE.md requires:
// UTC, e.g. "2026-12-04T14:30:00Z" (no fractional seconds).
func NowISO8601(t time.Time) string {
	return t.UTC().Format("2006-01-02T15:04:05Z")
}
