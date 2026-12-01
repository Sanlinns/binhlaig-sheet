"""Start the packaged local backend hidden, without printing credentials."""
import os
import subprocess
import socket
from pathlib import Path
backend = Path("../pos_project/backend_spring_boot/spring_pos_api").resolve()
jar = backend / "target/pos-0.0.1-SNAPSHOT.jar"
java = Path("C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot/bin/java.exe")
if not jar.is_file() or not java.is_file(): raise RuntimeError("Packaged backend or JDK is missing")
env = os.environ.copy()
for filename in [".env", ".env.office"]:
    for line in (backend / filename).read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line: continue
        name, value = line.split("=", 1)
        name = name.removeprefix("export ").strip()
        if name.replace("_", "").isalnum() and name.upper() == name:
            env[name] = value.strip().strip('"').strip("'")
with socket.socket() as listener_check:
    if listener_check.connect_ex(("127.0.0.1", 8080)) == 0:
        raise RuntimeError("Port 8080 is already in use; no additional backend was started")
with (backend / "office-jwt-local-runtime.log").open("ab") as log:
    child = subprocess.Popen([str(java), "-jar", str(jar)], cwd=backend, env=env,
        stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
        creationflags=subprocess.CREATE_NO_WINDOW)
print("Started packaged local backend PID:", child.pid)
