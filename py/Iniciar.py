"""Local file server. Does not receive or store calendar entries."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import webbrowser,sys

HOST='127.0.0.1'
PORT=8787
from urllib.parse import unquote
from mimetypes import guess_type
ROOT=Path(__file__).resolve().parents[1]
FILES={}
for folder in ('html','js','css','images','json','.'):
    for asset in (ROOT/folder).iterdir():
        if asset.is_file() and (asset.suffix in ('.jpg','.png','.svg','.js','.html','.css') or asset.name=='manifest.json'):
            FILES[asset.relative_to(ROOT).as_posix()]={'.js':'text/javascript','.css':'text/css'}.get(asset.suffix) or guess_type(asset.name)[0]
class CalendarHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host')!=f'{HOST}:{PORT}':
            return self.send_error(403)
        key=self.path.split('?',1)[0][1:] or 'index.html'
        key=unquote(key)
        if key not in FILES:
            return self.send_error(404)
        content=(ROOT/key).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type',FILES[key]+'; charset=utf-8')
        self.send_header('Content-Length',str(len(content)))
        self.send_header('Cache-Control','no-cache')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('X-Frame-Options','DENY')
        self.end_headers()
        self.wfile.write(content)

if __name__=='__main__':
    url=f'http://{HOST}:{PORT}/html/agenda.html'
    with ThreadingHTTPServer((HOST,PORT),CalendarHandler) as app:
        print('Calendar at',url,' · Keep this window open. Press Ctrl+C to stop.',flush=True)
        if '--prueba' not in sys.argv:
            webbrowser.open(url)
        try: app.serve_forever()
        except KeyboardInterrupt: pass
