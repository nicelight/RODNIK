package main

import (
	"database/sql"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"

	"rodnik/internal/localcheck"
	"rodnik/internal/testpostgres"
)

func main() {
	dir := flag.String("local-test", "", "private PostgreSQL directory printed by testpostgres")
	stage := flag.Bool("stage", false, "serve the stage build on port 8080")
	migrate := flag.Bool("migrate", false, "apply PostgreSQL migrations and exit")
	flag.Parse()
	if flag.NArg() != 0 || flag.NFlag() != 1 || (*dir == "" && !*stage && !*migrate) {
		log.Fatal("specify exactly one of -local-test <directory>, -stage or -migrate")
	}
	var err error
	if *dir != "" {
		err = serve(*dir)
	} else {
		err = runStage(*migrate)
	}
	if err != nil {
		log.Fatal(err)
	}
}

func serve(dir string) error {
	db, err := testpostgres.Open(dir)
	if err != nil {
		return err
	}
	defer db.Close()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	fmt.Printf("http://%s\n", listener.Addr())
	return http.Serve(listener, routes(db, "frontend/dist"))
}

func routes(db *sql.DB, static string) *http.ServeMux {
	mux := http.NewServeMux()
	if db != nil {
		localcheck.Register(mux, db)
		mux.Handle("GET /", http.FileServer(http.Dir(static)))
	}
	return mux
}
