package main

import (
	"sync"
	"time"
)

// run schedules n independent simulated I/O jobs using a bounded worker pool.
// report runs on the collecting goroutine, not on the workers.
func run(n, workers int, delay time.Duration, report func(int)) time.Duration {
	if n < 1 || workers < 1 {
		return 0
	}
	if workers > n {
		workers = n
	}
	start := time.Now()
	jobs := make(chan int, n)
	done := make(chan int, n)
	for i := 0; i < n; i++ {
		jobs <- i
	}
	close(jobs)

	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs {
				time.Sleep(delay)
				done <- job
			}
		}()
	}
	go func() {
		wg.Wait()
		close(done)
	}()
	for job := range done {
		if report != nil {
			report(job)
		}
	}
	return time.Since(start)
}
