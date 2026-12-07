package config

import (
	"strings"
	"testing"
)

func TestParseDefaults(t *testing.T) {
	got, err := Parse(nil, "amd64")
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	want := Config{HAL: HALSim, DataDir: "./.data", Addr: ":8443"}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}

	arm, err := Parse(nil, "arm64")
	if err != nil {
		t.Fatalf("Parse arm64: %v", err)
	}
	if arm.HAL != HALPi {
		t.Fatalf("arm64 default HAL = %q, want %q", arm.HAL, HALPi)
	}
}

func TestParseFlags(t *testing.T) {
	got, err := Parse([]string{"--hal=pi", "--data=/tmp/a b", "--addr=127.0.0.1:9000"}, "amd64")
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	want := Config{HAL: HALPi, DataDir: "/tmp/a b", Addr: "127.0.0.1:9000"}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestParseRejectsUnknownHAL(t *testing.T) {
	_, err := Parse([]string{"--hal=gpio"}, "amd64")
	if err == nil {
		t.Fatal("expected an error for --hal=gpio")
	}
	for _, s := range []string{"sim", "pi"} {
		if !strings.Contains(err.Error(), s) {
			t.Errorf("error %q does not mention %q", err, s)
		}
	}
}

func TestParseRejectsEmptyData(t *testing.T) {
	if _, err := Parse([]string{"--data="}, "amd64"); err == nil {
		t.Fatal("expected an error for empty --data")
	}
}

func TestParsePiFlags(t *testing.T) {
	got, err := Parse([]string{
		"--hal=pi", "--data=/srv/cloudbox", "--backup=/srv/cloudbox-backup",
		"--external=/srv/cloudbox-external", "--led=17,27,22", "--led-active-low",
	}, "arm64")
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	want := Config{
		HAL: HALPi, DataDir: "/srv/cloudbox", Addr: ":8443",
		BackupDir: "/srv/cloudbox-backup", ExternalDir: "/srv/cloudbox-external",
		LED: LED{Pins: [3]int{17, 27, 22}, Set: true, ActiveLow: true},
	}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestParseRejectsBadLED(t *testing.T) {
	for _, v := range []string{"17,27", "17,27,x", "17,27,22,5", "-1,2,3", "1,1,2", "17,27,28"} {
		if _, err := Parse([]string{"--led=" + v}, "arm64"); err == nil {
			t.Errorf("--led=%s: expected an error", v)
		}
	}
}

func TestParseRejectsBackupInsideData(t *testing.T) {
	for _, b := range []string{"/srv/cloudbox", "/srv/cloudbox/backup"} {
		if _, err := Parse([]string{"--data=/srv/cloudbox", "--backup=" + b}, "arm64"); err == nil {
			t.Errorf("--backup=%s: expected an error", b)
		}
	}
}
