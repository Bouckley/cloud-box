package pi

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/hal"
)

// The Pi 5's power button is a Linux input device named pwr_button that
// sends KEY_POWER. systemd-logind must ignore short presses (deploy/pi
// installs a logind drop-in), or each press would shut the Pi down.
const (
	buttonName = "pwr_button"
	evKey      = 1
	keyPower   = 116
	longPress  = 5 * time.Second // logind's long press, which powers off
	eventSize  = 24              // struct input_event on 64-bit Linux
)

type button struct{ presses chan hal.PressEvent }

func (b *button) Presses() <-chan hal.PressEvent { return b.presses }

// findButton returns the /dev/input path of the Pi 5's power button.
func findButton(sysRoot string) (string, error) {
	names, _ := filepath.Glob(filepath.Join(sysRoot, "sys/class/input/event*/device/name"))
	for _, n := range names {
		b, err := os.ReadFile(n)
		if err == nil && strings.TrimSpace(string(b)) == buttonName {
			ev := filepath.Base(filepath.Dir(filepath.Dir(n)))
			return filepath.Join("/dev/input", ev), nil
		}
	}
	return "", errors.New("the Pi 5 power button (pwr_button) was not found")
}

// readPresses turns KEY_POWER press and release events into presses until r
// ends, then closes out. Held for longPress or more is a long press.
func readPresses(r io.Reader, now func() time.Time, out chan<- hal.PressEvent) {
	defer close(out)
	var buf [eventSize]byte
	var down time.Time
	var held bool
	for {
		if _, err := io.ReadFull(r, buf[:]); err != nil {
			return
		}
		typ := binary.LittleEndian.Uint16(buf[16:])
		code := binary.LittleEndian.Uint16(buf[18:])
		value := int32(binary.LittleEndian.Uint32(buf[20:])) //nolint:gosec // the kernel's s32
		if typ != evKey || code != keyPower {
			continue
		}
		sec := int64(binary.LittleEndian.Uint64(buf[0:]))  //nolint:gosec // timeval
		usec := int64(binary.LittleEndian.Uint64(buf[8:])) //nolint:gosec // timeval
		at := time.Unix(sec, usec*1000)
		switch value {
		case 1:
			down, held = at, true
		case 0:
			if !held {
				continue
			}
			held = false
			kind := hal.ShortPress
			if at.Sub(down) >= longPress {
				kind = hal.LongPress
			}
			select {
			case out <- hal.PressEvent{Kind: kind, At: now()}:
			default: // nobody listening and the buffer is full: drop it
			}
		}
	}
}

// openButton starts reading the power button; with no button the channel
// never sends.
func openButton(sysRoot string, now func() time.Time) (*button, io.Closer, error) {
	b := &button{presses: make(chan hal.PressEvent, 8)}
	path, err := findButton(sysRoot)
	if err != nil {
		return nil, nil, err
	}
	f, err := os.Open(path) //nolint:gosec // a path under /dev/input
	if err != nil {
		return nil, nil, fmt.Errorf("power button: %w", err)
	}
	go readPresses(f, now, b.presses)
	return b, f, nil
}
