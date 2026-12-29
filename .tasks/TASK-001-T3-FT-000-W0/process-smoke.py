"""Run from repository root after the Go build."""
import json
from pathlib import Path
import subprocess as sp
import tempfile
import urllib.request

binary = Path("backend/rodnik").resolve()
off = sp.run([binary], capture_output=True, text=True)
assert off.returncode != 0 and "test server disabled" in off.stderr and not off.stdout
print("Without -local-test:", off.stderr.strip())
db = sp.Popen(["go", "-C", "backend", "run", "./cmd/testpostgres"],
               stdin=sp.PIPE, stdout=sp.PIPE, text=True)
try:
    directory = Path(db.stdout.readline().strip())
    assert directory.is_absolute() and directory.is_dir()
    print("Test DB:", directory)
    with tempfile.TemporaryDirectory() as root:
        page = Path(root, "frontend/dist/index.html")
        page.parent.mkdir(parents=True)
        page.write_text("test file")
        for cwd in [None, root]:
            server = sp.Popen([binary, "-local-test", directory],
                              cwd=cwd, stdout=sp.PIPE, text=True)
            try:
                url = server.stdout.readline().strip()
                assert url.startswith("http://127.0.0.1:")
                records = url+"/_test/records"
                if cwd is None:
                    req = urllib.request.Request(records, data=b'{"value":"sample"}',
                         headers={"Content-Type":"application/json","X-Rodnik":"1"})
                    with urllib.request.urlopen(req, timeout=5) as res:
                        saved = json.load(res)
                        assert res.status == 201 and saved["value"] == "sample"
                        print("Root launch", url, "POST", saved)
                else:
                    with urllib.request.urlopen(url, timeout=5) as res:
                        assert res.read() == b"test file"
                    with urllib.request.urlopen(records+"/"+saved["id"], timeout=5) as res:
                        assert json.load(res) == saved
                        print("Restart", url, "local page + GET match")
            finally:
                server.terminate()
                server.wait(timeout=5)
finally:
    db.stdin.close()
    assert db.wait(timeout=90) == 0
    assert not directory.exists()
    print("testpostgres exited cleanly; directory removed")
