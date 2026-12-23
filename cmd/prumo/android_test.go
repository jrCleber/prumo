package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestAndroidArtifactsUseVersionedChannelPaths(t *testing.T) {
	config := filepath.Join(t.TempDir(), "prumo.config.json")
	if err := os.WriteFile(config, []byte(`{"versionCode":7,"versionName":"0.4.0-beta.1"}`), 0600); err != nil {
		t.Fatal(err)
	}
	identity, err := readAndroidIdentity(config)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		artifact androidArtifact
		channel  string
		file     string
	}{
		{debugAPK, "debug", "prumo-0.4.0-beta.1.apk"},
		{debugAAB, "debug", "prumo-0.4.0-beta.1.aab"},
		{releaseAPK, "production", "prumo-0.4.0-beta.1.apk"},
		{releaseAAB, "production", "prumo-0.4.0-beta.1.aab"},
		{testReleaseAPK, "release-debug-key", "prumo-0.4.0-beta.1.apk"},
		{testReleaseAAB, "release-debug-key", "prumo-0.4.0-beta.1.aab"},
		{unsignedAAB, "unsigned", "prumo-0.4.0-beta.1.aab"},
	} {
		want := filepath.Join("dist", "android", tc.channel, tc.file)
		if got := tc.artifact.path(identity.VersionName); got != want {
			t.Errorf("artifact path = %q, want %q", got, want)
		}
	}
}

func TestAndroidVersionRejectsUnsafeNames(t *testing.T) {
	config := filepath.Join(t.TempDir(), "prumo.config.json")
	for _, data := range []string{`{}`, `{"versionName":"../prumo"}`, `{"versionName":"0.3.0/other"}`, `{"versionName":"0.3.0 "}`, `{"versionName":"0.3.0."}`} {
		if err := os.WriteFile(config, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := readAndroidIdentity(config); err == nil {
			t.Errorf("expected error for %s", data)
		}
	}
}
