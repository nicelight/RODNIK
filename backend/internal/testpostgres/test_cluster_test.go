package testpostgres

import (
	"errors"
	"os"
	"strings"
	"testing"
)

func TestIsolation(t *testing.T) {
	for _, fail := range []bool{false, true} {
		var path string
		crash := errors.New("test failed")
		err := WithCluster(func(dir string) error {
			path = dir
			st, err := os.Stat(dir)
			if err != nil {
				return err
			}
			if st.Mode().Perm() != 0700 {
				t.Errorf("directory permissions: %v", st.Mode())
			}
			db, err := Open(dir)
			if err != nil {
				return err
			}
			defer db.Close()
			var listen, socket string
			if err := db.QueryRow("SELECT current_setting('listen_addresses'), current_setting('unix_socket_directories')").Scan(&listen, &socket); err != nil {
				return err
			}
			if listen != "" || socket != dir {
				t.Fatalf("listen=%s, socket=%s", listen, socket)
			}
			// Reach the same private socket under a different expected data path.
			alias := dir + "/alias"
			if err := os.Symlink(dir, alias); err != nil {
				return err
			}
			if err := Migrate(alias); err == nil || !strings.Contains(err.Error(), "data_directory") {
				t.Fatalf("expected data_directory refusal before migration, got %v", err)
			} else {
				t.Log(err)
			}
			var empty bool
			if err := db.QueryRow("SELECT to_regclass('goose_db_version') IS NULL AND to_regclass('probe_records') IS NULL").Scan(&empty); err != nil {
				return err
			}
			if !empty {
				t.Error("unexpected migration")
			}
			if fail {
				return crash
			}
			return nil
		})
		if (fail && err != crash) || (!fail && err != nil) {
			t.Fatalf("run: %v", err)
		}
		if _, err := os.Stat(path); !os.IsNotExist(err) {
			t.Fatalf("cluster directory left behind: %v", err)
		}
		t.Logf("failure=%t, cluster stopped and removed: %s", fail, path)
	}
}
