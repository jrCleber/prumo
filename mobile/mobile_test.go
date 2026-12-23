package mobile_test

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"

	"prumo.local/prumo/mobile"
)

func TestBridgeVersionMoneyAndPersistence(t *testing.T) {
	path := filepath.Join(t.TempDir(), "bridge.sqlite")
	bridge, err := mobile.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	input := `{"v":1,"data":{"id":"expense","kind":"expense","amount":"123456789","account":"wallet","category":"food","due":"2026-12-23","settled":"2026-12-23"}}`
	for _, bad := range []string{strings.Replace(input, `"v":1`, `"v":2`, 1), strings.Replace(input, `"123456789"`, `123456789`, 1), input + " {}"} {
		if _, err = bridge.Create(bad); err == nil {
			t.Fatalf("accepted %q", bad)
		}
	}
	for range 2 {
		if _, err = bridge.Create(input); err != nil {
			t.Fatal(err)
		}
	}
	if err = bridge.Close(); err != nil {
		t.Fatal(err)
	}
	reopened, err := mobile.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	result, err := reopened.List(`{"v":1,"data":{}}`)
	if err != nil {
		t.Fatal(err)
	}
	var envelope struct {
		Version int `json:"v"`
		Data    struct {
			Rows []struct {
				Amount string `json:"amount"`
			} `json:"rows"`
		} `json:"data"`
	}
	if json.Unmarshal([]byte(result), &envelope) != nil || envelope.Version != 1 || len(envelope.Data.Rows) != 1 || envelope.Data.Rows[0].Amount != "123456789" {
		t.Fatal(result)
	}
}
