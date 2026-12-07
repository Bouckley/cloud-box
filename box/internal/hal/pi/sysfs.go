package pi

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// onboardLEDs is where Linux puts the Pi 5's built-in LED: one red and
// green LED, as two LEDs, PWR (red) and ACT (green). The installer's udev
// rule lets the cloudbox group write them.
const onboardLEDs = "/sys/class/leds"

// sysfsLEDs drives LEDs through /sys/class/leds. While boxd runs it takes
// them from their kernel triggers (ACT normally flickers with SD card
// activity) and gives the triggers back on Close.
type sysfsLEDs struct {
	dirs     []string
	triggers []string // what each had before
}

// openSysfsLEDs takes the named LEDs under root, in value order.
func openSysfsLEDs(root string, names ...string) (*sysfsLEDs, error) {
	l := &sysfsLEDs{}
	for _, n := range names {
		dir := filepath.Join(root, n)
		b, err := os.ReadFile(filepath.Join(dir, "trigger"))
		if err != nil {
			return nil, fmt.Errorf("status light %s: %w", n, err)
		}
		l.dirs = append(l.dirs, dir)
		l.triggers = append(l.triggers, current(string(b)))
	}
	for _, d := range l.dirs {
		if err := write(d, "trigger", "none"); err != nil {
			_ = l.Close()
			return nil, err
		}
	}
	return l, nil
}

// current is the selected trigger in sysfs's list ("none [mmc0] timer").
func current(list string) string {
	for _, f := range strings.Fields(list) {
		if strings.HasPrefix(f, "[") && strings.HasSuffix(f, "]") {
			return strings.Trim(f, "[]")
		}
	}
	return "none"
}

func write(dir, file, v string) error {
	if err := os.WriteFile(filepath.Join(dir, file), []byte(v), 0); err != nil {
		return fmt.Errorf("status light %s: %w", filepath.Base(dir), err)
	}
	return nil
}

func (l *sysfsLEDs) SetValues(v []int) error {
	var err error
	for i, d := range l.dirs {
		b := "0"
		if i < len(v) && v[i] != 0 {
			b = "1"
		}
		err = errors.Join(err, write(d, "brightness", b))
	}
	return err
}

// Close gives each LED back to its kernel trigger.
func (l *sysfsLEDs) Close() error {
	var err error
	for i, d := range l.dirs {
		if i < len(l.triggers) {
			err = errors.Join(err, write(d, "trigger", l.triggers[i]))
		}
	}
	return err
}
