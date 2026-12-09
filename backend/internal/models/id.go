package models

import (
	"crypto/rand"
	"encoding/base32"
	"strings"
)

// NewUserID generates an opaque id shaped like the examples in
// ARCHITECTURE.md ("usr_01J9X7K2M4") using crypto/rand, with no additional
// dependency beyond the standard library. The contract explicitly says
// clients must treat ids as an opaque black box, so the exact alphabet
// doesn't need to match ULID, only the "usr_" prefix and the opaque,
// unique suffix matter.
func NewUserID() string {
	buf := make([]byte, 8) // 8 random bytes -> 13 base32 chars, trimmed to 10
	if _, err := rand.Read(buf); err != nil {
		// crypto/rand failing means the OS entropy source is broken; there
		// is no safe fallback, so surface it loudly rather than silently
		// generating a collidable id.
		panic("models: crypto/rand unavailable: " + err.Error())
	}
	enc := base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(buf)
	return "usr_" + strings.ToUpper(enc[:10])
}
