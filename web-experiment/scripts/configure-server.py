"""Configure only the independent Web Lab project, never the production backend."""
import json, os, re
from pathlib import Path
root=Path(__file__).resolve().parents[1]
url=os.environ.get('WEB_LAB_SUPABASE_URL','').strip().rstrip('/')
key=os.environ.get('WEB_LAB_SUPABASE_PUBLISHABLE_KEY','').strip()
prod=os.environ.get('EXPO_PUBLIC_SUPABASE_URL','').strip().rstrip('/')
if url or key:
    if not re.fullmatch(r'https://[a-z0-9]{20}\.supabase\.co',url) or not re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]+',key):
        raise SystemExit('Web Lab: invalid test project URL or public key')
    if not prod or not re.fullmatch(r'https://[a-z0-9]{20}\.supabase\.co',prod) or prod.lower()==url.lower():
        raise SystemExit('Web Lab: separate test project required; production URL must be known and distinct')
    html=root/'site/index.html'
    text=html.read_text(encoding='utf-8')
    assert "connect-src 'none'" in text
    html.write_text(text.replace("connect-src 'none'","connect-src "+url+" "+url.replace("https://","wss://")),encoding='utf-8')
(root/'site/server-config.mjs').write_text('export const SERVER_CONFIG=Object.freeze('+json.dumps({'url':url,'key':key})+');\n',encoding='utf-8')
# Gradle reads the allowlisted host; no token or secret is passed to native code.
(root/'mobile/web-lab-host.txt').write_text(url.removeprefix('https://'),encoding='utf-8')
print('Web Lab: test project configured' if url else 'Web Lab: offline demo only')
