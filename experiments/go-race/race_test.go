package main

import (
	"testing"
	"time"
)

func TestEveryJobExactlyOnce(t *testing.T) {
	for _, workers := range []int{1, 4, 16} {
		seen := make(map[int]int)
		run(12, workers, time.Millisecond, func(job int) { seen[job]++ })
		if len(seen) != 12 {
			t.Fatalf("workers=%d: got %d unique jobs", workers, len(seen))
		}
		for i := 0; i < 12; i++ {
			if seen[i] != 1 {
				t.Fatalf("job %d completed %d times", i, seen[i])
			}
		}
	}
}

func TestEmptyInput(t *testing.T) {
	if run(0, 1, time.Millisecond, nil) != 0 || run(1, 0, time.Millisecond, nil) != 0 {
		t.Fatal("invalid input should return immediately")
	}
}
