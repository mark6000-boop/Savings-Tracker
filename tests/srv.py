import http.server,sys,os
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control","no-store"); super().end_headers()
os.chdir(sys.argv[1]); http.server.ThreadingHTTPServer(("",8123),H).serve_forever()
