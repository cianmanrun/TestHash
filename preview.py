from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote,urlsplit
class Pages(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        name=unquote(urlsplit(path).path)
        base=Path('docs').resolve()
        if not name.startswith('/TestHash/'):return str(base/'missing')
        try:
            item=(base/name[10:]).resolve()
            if not item.is_relative_to(base):return str(base/'missing')
            return str(item)
        except (OSError,ValueError):return str(base/'missing')
    def do_GET(self):
        if self.path=='/':
            self.send_response(302)
            self.send_header('Location','/TestHash/')
            self.end_headers()
        else:super().do_GET()
    def log_message(self,*args):pass
if __name__=='__main__':
    print('http://127.0.0.1:8943/TestHash/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8943),Pages).serve_forever()

