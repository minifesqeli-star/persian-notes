"""Loopback-only test server with a controlled clock, never a production entry point."""
import pathlib, sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[2]/'server'))
from study_server import Store, StudyHTTPServer
db,clock=sys.argv[1:3]
s=Store(db,clock=lambda:int(pathlib.Path(clock).read_text()))
with StudyHTTPServer(('127.0.0.1',0),s) as http:
 print(http.server_port,flush=True)
 http.serve_forever()
