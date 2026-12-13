//go:build js && wasm

package main

import (
	"syscall/js"
	"time"
)

func main() {
	start := js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) != 4 || args[0].Type() != js.TypeNumber || args[1].Type() != js.TypeNumber || args[2].Type() != js.TypeFunction || args[3].Type() != js.TypeFunction {
			return false
		}
		n, workers := args[0].Int(), args[1].Int()
		if n < 1 || n > 100 || workers < 1 || workers > 16 {
			return false
		}
		progress, finished := args[2], args[3]
		go func() {
			elapsed := run(n, workers, 40*time.Millisecond, func(job int) {
				progress.Invoke(job)
			})
			finished.Invoke(float64(elapsed) / float64(time.Millisecond))
		}()
		return true
	})
	js.Global().Set("goRace", start)
	select {}
}
