package user

import "testing"

func TestDefaultPayPasswordHash(t *testing.T) {
	if got := payPasswordHash("123456"); got != defaultPayPasswordHash {
		t.Fatalf("default pay password hash mismatch: got %s", got)
	}
}

func TestIsSixDigitPayPassword(t *testing.T) {
	tests := []struct {
		name     string
		password string
		want     bool
	}{
		{name: "valid default", password: "123456", want: true},
		{name: "valid leading zero", password: "012345", want: true},
		{name: "too short", password: "12345", want: false},
		{name: "too long", password: "1234567", want: false},
		{name: "contains letter", password: "12345a", want: false},
		{name: "contains whitespace", password: "12345 ", want: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := isSixDigitPayPassword(tt.password); got != tt.want {
				t.Fatalf("isSixDigitPayPassword(%q) = %v, want %v", tt.password, got, tt.want)
			}
		})
	}
}
