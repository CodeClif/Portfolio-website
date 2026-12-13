//go:build !js

package main

import (
	"fmt"
	"time"
)

func main() {
	const jobs = 40
	const delay = 40 * time.Millisecond
	for _, workers := range []int{1, 8} {
		elapsed := run(jobs, workers, delay, nil)
		fmt.Printf("%d jobs, %d workers: %v\n", jobs, workers, elapsed)
	}
}
