from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote,urlsplit
class Pages(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        name=unquote(urlsplit(path).path)
        base=Path('docs').resolve()
        if not name.startswith('/'):return str(base/'missing')
        try:
            item=(base/name.lstrip('/')).resolve()
            if not item.is_relative_to(base):return str(base/'missing')
            return str(item)
        except (OSError,ValueError):return str(base/'missing')
    def log_message(self,*args):pass
if __name__=='__main__':
    print('http://127.0.0.1:8943/',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8943),Pages).serve_forever()

