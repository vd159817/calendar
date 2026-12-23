"""Local file server. Does not receive or store calendar entries."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import webbrowser,sys

HOST='127.0.0.1'
PORT=8787
ROOT=Path(__file__).resolve().parent
FILES={'agenda.html':'text/html','planificacion.html':'text/html','archivo.html':'text/html','calendario.js':'text/javascript','nube.js':'text/javascript','estilos.css':'text/css'}
from urllib.parse import unquote
for asset in ROOT.iterdir():
    if asset.suffix in ['.jpg','.png','.svg','.js','.html'] or asset.name=='manifest.json':
        FILES[asset.name]={'.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.js':'text/javascript','.html':'text/html','.json':'application/json'}[asset.suffix]
class CalendarHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host')!=f'{HOST}:{PORT}':
            return self.send_error(403)
        key=self.path.split('?',1)[0][1:] or 'agenda.html'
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
    url=f'http://{HOST}:{PORT}/agenda.html'
    with ThreadingHTTPServer((HOST,PORT),CalendarHandler) as app:
        print('Calendar at',url,' · Keep this window open. Press Ctrl+C to stop.',flush=True)
        if '--prueba' not in sys.argv:
            webbrowser.open(url)
        try: app.serve_forever()
        except KeyboardInterrupt: pass
