//go:build !linux

package pi

import "errors"

func openLED([3]int, bool) (lines, error) {
	return nil, errors.New("status light: GPIO needs Linux")
}
