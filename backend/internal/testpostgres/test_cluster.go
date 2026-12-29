// Package testpostgres owns one disposable PostgreSQL cluster per check.
package testpostgres

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

// WithCluster keeps the database alive until the caller finishes, including
// across restarts of the HTTP process.
func WithCluster(run func(dir string) error) (err error) {
	dir, err := os.MkdirTemp("/tmp", "rodnik-")
	if err != nil {
		return err
	}
	data := filepath.Join(dir, "data")
	command := func(name string, args ...string) error {
		out, err := exec.Command(name, args...).CombinedOutput()
		if err != nil {
			return fmt.Errorf("%s: %w: %s", name, err, out)
		}
		return nil
	}
	if err = command("initdb", "-D", data, "--encoding=UTF8", "--auth-local=peer", "--auth-host=reject"); err != nil {
		return errors.Join(err, os.RemoveAll(dir))
	}
	defer func() {
		if _, statErr := os.Stat(filepath.Join(data, "postmaster.pid")); !os.IsNotExist(statErr) {
			if stopErr := command("pg_ctl", "-D", data, "-m", "fast", "-w", "stop"); stopErr != nil {
				err = errors.Join(err, stopErr)
				return
			}
		}
		if cleanupErr := os.RemoveAll(dir); cleanupErr != nil {
			err = errors.Join(err, cleanupErr)
		}
	}()
	opts := "-c listen_addresses='' -k " + dir + " -p 5432"
	if err = command("pg_ctl", "-D", data, "-l", filepath.Join(dir, "postgres.log"), "-o", opts, "-w", "start"); err != nil {
		return err
	}
	return run(dir)
}

func Open(dir string) (*sql.DB, error) {
	expected := filepath.Join(dir, "data")
	if !filepath.IsAbs(dir) {
		return nil, errors.New("expected an absolute Unix socket directory")
	}
	cfg, err := pgx.ParseConfig("dbname=postgres port=5432 sslmode=disable")
	if err != nil {
		return nil, err
	}
	cfg.Host = dir
	cfg.Fallbacks = nil
	// Validate every connection, including reconnects after the first ping.
	db := stdlib.OpenDB(*cfg, stdlib.OptionAfterConnect(func(ctx context.Context, conn *pgx.Conn) error {
		var actual string
		if err := conn.QueryRow(ctx, "SHOW data_directory").Scan(&actual); err != nil {
			conn.Close(ctx)
			return err
		}
		if actual != expected {
			conn.Close(ctx)
			return fmt.Errorf("unexpected PostgreSQL data_directory %q, expected %q", actual, expected)
		}
		return nil
	}))
	if err := db.Ping(); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}
