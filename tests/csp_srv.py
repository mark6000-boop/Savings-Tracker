import http.server,sys,os,re
root=sys.argv[1]; os.chdir(root)
hdrs=[l.strip().split(": ",1) for l in open("_headers") if l.startswith("  ") and ": " in l and "Cache-Control" not in l]
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        for k,v in hdrs: self.send_header(k,v)
        super().end_headers()
http.server.ThreadingHTTPServer(("",8123),H).serve_forever()
