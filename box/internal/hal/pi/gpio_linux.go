//go:build linux

package pi

import (
	"fmt"

	"github.com/warthog618/go-gpiocdev"
)

// rp1Label is the Pi 5's GPIO controller (the RP1 chip), whose line N is
// header GPIO N. Its gpiochip number differs between kernels, so it is found
// by label.
const rp1Label = "pinctrl-rp1"

// openLED claims the LED's three lines as outputs, off.
func openLED(pins [3]int, activeLow bool) (lines, error) {
	chip := ""
	for _, name := range gpiocdev.Chips() {
		c, err := gpiocdev.NewChip(name)
		if err != nil {
			continue
		}
		label := c.Label
		_ = c.Close()
		if label == rp1Label {
			chip = name
			break
		}
	}
	if chip == "" {
		return nil, fmt.Errorf("status light: no %s GPIO chip (is this a Pi 5?)", rp1Label)
	}
	level := gpiocdev.AsActiveHigh
	if activeLow {
		level = gpiocdev.AsActiveLow
	}
	l, err := gpiocdev.RequestLines(chip, pins[:], gpiocdev.WithConsumer("cloudbox"), level, gpiocdev.AsOutput(0, 0, 0))
	if err != nil {
		return nil, fmt.Errorf("status light: %w", err)
	}
	return l, nil
}
