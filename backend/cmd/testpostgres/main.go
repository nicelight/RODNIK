// Command testpostgres keeps a temporary database alive while stdin stays open.
package main

import (
	"fmt"
	"io"
	"log"
	"os"

	"rodnik/internal/testpostgres"
)

func main() {
	err := testpostgres.WithCluster(func(dir string) error {
		if err := testpostgres.Migrate(dir); err != nil {
			return err
		}
		fmt.Println(dir)
		_, err := io.Copy(io.Discard, os.Stdin)
		return err
	})
	if err != nil {
		log.Fatal(err)
	}
}
