// Package config parses boxd's command-line flags.
package config

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"path/filepath"
	"strconv"
	"strings"
)

// HALKind selects the hardware abstraction implementation.
type HALKind string

const (
	HALSim HALKind = "sim" // laptop simulation
	HALPi  HALKind = "pi"  // Raspberry Pi 5 drivers
)

// Config is boxd's runtime configuration.
type Config struct {
	HAL     HALKind
	DataDir string
	Addr    string
	// BackupDir and ExternalDir are where the pi HAL expects the backup
	// drive and an external USB drive to be mounted ("" for none). The sim
	// HAL ignores them (ADR 0017).
	BackupDir   string
	ExternalDir string
	// LED is the status light's wiring (pi HAL only).
	LED LED
}

// LED is an RGB status light on three GPIO lines of the Pi's header.
type LED struct {
	Pins      [3]int // red, green, blue (BCM numbers)
	Set       bool   // false: no light wired
	ActiveLow bool   // common-anode LED: a line driven low lights it
}

// Parse reads boxd flags from args. goarch decides the default HAL:
// "pi" on arm64, "sim" everywhere else (docs/06-hardware-abstraction.md).
func Parse(args []string, goarch string) (Config, error) {
	defaultHAL := HALSim
	if goarch == "arm64" {
		defaultHAL = HALPi
	}

	fs := flag.NewFlagSet("boxd", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	hal := fs.String("hal", string(defaultHAL), "hardware implementation: sim or pi")
	data := fs.String("data", "./.data", "data directory")
	addr := fs.String("addr", ":8443", "HTTPS listen address")
	backup := fs.String("backup", "", "where the backup drive is mounted (pi)")
	external := fs.String("external", "", "where an external USB drive is mounted (pi)")
	led := fs.String("led", "", "status light GPIO pins as R,G,B (pi)")
	activeLow := fs.Bool("led-active-low", false, "the status light is common-anode (pi)")
	if err := fs.Parse(args); err != nil {
		return Config{}, err
	}

	cfg := Config{
		HAL: HALKind(*hal), DataDir: *data, Addr: *addr,
		BackupDir: *backup, ExternalDir: *external,
	}
	if *led != "" {
		pins, err := parseLED(*led)
		if err != nil {
			return Config{}, err
		}
		cfg.LED = LED{Pins: pins, Set: true, ActiveLow: *activeLow}
	}
	switch cfg.HAL {
	case HALSim, HALPi:
	default:
		return Config{}, fmt.Errorf("unknown --hal %q: use %q or %q", *hal, HALSim, HALPi)
	}
	if cfg.DataDir == "" {
		return Config{}, errors.New("--data must not be empty")
	}
	for _, d := range []struct{ flag, dir string }{{"--backup", cfg.BackupDir}, {"--external", cfg.ExternalDir}} {
		if d.dir != "" && within(cfg.DataDir, d.dir) {
			return Config{}, fmt.Errorf("%s must be a different drive from --data, not inside it", d.flag)
		}
	}
	return cfg, nil
}

// parseLED reads "R,G,B": three different BCM GPIO numbers on the header (0-27).
func parseLED(v string) ([3]int, error) {
	var pins [3]int
	parts := strings.Split(v, ",")
	if len(parts) != 3 {
		return pins, fmt.Errorf("--led %q: want three GPIO numbers, R,G,B", v)
	}
	for i, p := range parts {
		n, err := strconv.Atoi(strings.TrimSpace(p))
		if err != nil || n < 0 || n > 27 {
			return pins, fmt.Errorf("--led %q: %q is not a header GPIO number (0-27)", v, p)
		}
		for _, prev := range pins[:i] {
			if prev == n {
				return pins, fmt.Errorf("--led %q: GPIO %d is used twice", v, n)
			}
		}
		pins[i] = n
	}
	return pins, nil
}

// within reports whether dir is base or a folder inside it.
func within(base, dir string) bool {
	rel, err := filepath.Rel(filepath.Clean(base), filepath.Clean(dir))
	return err == nil && (rel == "." || (rel != ".." && !strings.HasPrefix(rel, "../")))
}
