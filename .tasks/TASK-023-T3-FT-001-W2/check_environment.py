"""Run from repository root. Never read an existing .env or launch a container."""
from pathlib import Path
import json
import os
import secrets
import subprocess
import tempfile

def check(*args, **kwargs):
    return subprocess.check_output(args, **kwargs)

assert check('git','check-ignore','.env').strip() == b'.env'
assert not check('git','ls-files','.env','*/.env')
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    settings = {key:secrets.token_hex() for key in
                ('ADMIN_LOGIN','ADMIN_STAGE_PASSWORD','ADMIN_PROD_PASSWORD','PGPASSWORD','POSTGRES_PASSWORD')}
    envfile = root / '.env'
    envfile.write_text(''.join(f'{k}={v}\n' for k,v in settings.items()))
    config = check('docker','compose','-f','deploy/compose.yaml','--env-file',str(envfile),'config','--format','json',
                   env={'RELEASE':'local','PATH':os.environ['PATH']})
    services = json.loads(config)['services']
    app = services['rodnik-stage']['environment']
    assert app['ADMIN_LOGIN'] == settings['ADMIN_LOGIN']
    assert app['ADMIN_PASSWORD'] == settings['ADMIN_STAGE_PASSWORD']
    assert settings['ADMIN_PROD_PASSWORD'].encode() not in config
    assert not any(k.startswith('ADMIN_') for k in services['db']['environment'])
    env = dict(os.environ, **settings, ADMIN_PASSWORD=settings['ADMIN_STAGE_PASSWORD'])
    check('npm','--prefix','frontend','run','build:stage',env=env)
    check('go','-C','backend','build','-trimpath','-o',str(root / 'rodnik'),'./cmd/rodnik',env=env)
    for path in [root / 'rodnik', *Path('frontend/dist-stage').rglob('*'), *Path('backend/migrations').rglob('*')]:
        if path.is_file():
            assert path.name != '.env'
            data = path.read_bytes()
            assert not any(value.encode() in data for value in settings.values())
print('.env ignored and untracked, stage only, no credentials in Vue / Go / migrations')
