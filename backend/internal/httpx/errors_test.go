package httpx

import (
	"reflect"
	"testing"
)

func TestTrustedProxies(t *testing.T) {
	cases := map[string][]string{
		"":                                nil,
		"   ":                             nil,
		",,":                              nil,
		"127.0.0.1":                       {"127.0.0.1"},
		" 127.0.0.1 , ::1 ,, 10.0.0.0/8 ": {"127.0.0.1", "::1", "10.0.0.0/8"},
	}
	for in, want := range cases {
		if got := TrustedProxies(in); !reflect.DeepEqual(got, want) {
			t.Errorf("TrustedProxies(%q) = %v, want %v", in, got, want)
		}
	}
}
