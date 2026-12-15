"""Interactive provisioning for Sampa Note's existing TOTP gate. Run on the host."""
import argparse
import base64
import getpass
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import stat
import struct
import subprocess
import sys
import tempfile
import time
from urllib.parse import quote, urlencode

NAME = "ADMIN_TOTP_SECRETS"
SETTING = re.compile(r"^[ \t]*(?:export[ \t]+)?" + NAME + r"[ \t]*=(.*)$")


def otp(secret, seconds):
    counter = struct.pack(">Q", int(seconds) // 30)
    digest = hmac.new(secret, counter, hashlib.sha1).digest()
    offset = digest[-1] & 15
    value = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7fffffff
    return str(value % 1000000).zfill(6)


def read_keys(lines):
    found = [(i, m.group(1).strip()) for i, line in enumerate(lines)
             if (m := SETTING.fullmatch(line))]
    if not found:
        return None, {}
    if len(found) != 1:
        raise SystemExit("Duplicate settings. No changes.")
    idx, raw = found[0]
    if raw.startswith("'") and raw.endswith("'"):
        raw = raw[1:-1]
    try:
        keys = json.loads(raw or "{}")
    except ValueError:
        raise SystemExit("Cannot safely parse existing keys. No changes.") from None
    if not isinstance(keys, dict) or not all(
        re.fullmatch(r"[a-z0-9._+%-]+@[a-z0-9.-]+", k) and
        isinstance(v, str) and re.fullmatch(r"[A-Z2-7]{32}", v)
        for k, v in keys.items()
    ):
        raise SystemExit("Unexpected existing key format. No changes.")
    return idx, keys


def store(path, original, info, lines, idx, keys):
    setting = NAME + "='" + json.dumps(keys, separators=(",", ":")) + "'"
    if idx is None:
        lines.append(setting)
    else:
        lines[idx] = setting
    newline = "\r\n" if b"\r\n" in original else "\n"
    data = (newline.join(lines) + newline).encode()
    fd, temp = tempfile.mkstemp(dir=path.parent, prefix=".env.enroll-")
    try:
        with os.fdopen(fd, "wb") as stream:
            if os.geteuid() == 0:
                os.fchown(fd, info.st_uid, info.st_gid)
            os.fchmod(fd, 0o600)
            stream.write(data)
            stream.flush()
            os.fsync(fd)
        if path.is_symlink() or not os.path.samestat(info, path.stat()) or path.read_bytes() != original:
            raise SystemExit("Configuration changed during setup. No changes.")
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", type=Path, default=Path(".env"))
    args = parser.parse_args()
    if not all(s.isatty() for s in (sys.stdin, sys.stdout, sys.stderr)):
        raise SystemExit("Use a private interactive terminal, without logging or redirection.")
    path = args.env_file
    if path.name != ".env" or path.is_symlink() or not path.is_file():
        raise SystemExit("Run in the application's directory with an existing regular .env file.")
    info = path.stat()
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or os.geteuid() not in (0, info.st_uid):
        raise SystemExit("Unsafe file or owner. No changes.")
    original = path.read_bytes()
    lines = original.decode("utf-8").splitlines()
    idx, keys = read_keys(lines)
    email = input("Existing administrator email: ").strip().lower()
    if not re.fullmatch(r"[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}", email):
        raise SystemExit("Invalid email. No changes.")
    if email in keys:
        raise SystemExit("This administrator already has a key. Kept the original.")
    secret = secrets.token_bytes(20)
    encoded = base64.b32encode(secret).decode()
    uri = "otpauth://totp/Sampa%20Note:" + quote(email, safe="") + "?" + urlencode({
        "secret": encoded, "issuer": "Sampa Note", "algorithm": "SHA1", "digits": 6, "period": 30
    })
    # Alternate screen keeps the key out of normal terminal scrollback.
    print("\033[?1049h\033[H", end="", flush=True)
    try:
        print("Sampa Note  |  " + email + "  |  Time based, SHA1, 6 digits, 30 seconds")
        if Path("/usr/bin/qrencode").is_file() and os.get_terminal_size().lines >= 38:
            subprocess.run(["/usr/bin/qrencode", "-t", "ANSIUTF8"], input=uri.encode(), check=False)
        print("Manual setup key:", encoded, flush=True)
        for _ in range(3):
            code = getpass.getpass("Enter the code from your authenticator here only: ").strip()
            if code.isdecimal() and len(code) == 6:
                code = "".join(str(int(c)) for c in code)
                if hmac.compare_digest(code, otp(secret, time.time())):
                    break
            print("Check the clock and enter the current code.")
        else:
            raise SystemExit("Verification failed. No changes.")
    finally:
        print("\033[2J\033[?1049l", end="", flush=True)
    keys[email] = encoded
    store(path, original, info, lines, idx, keys)
    print("Verified and saved. Deploy the security build and reload the service environment.")
    print("This command does not grant admin rights or restart the application.")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        raise SystemExit("Cancelled.") from None
    except (OSError, UnicodeError) as error:
        raise SystemExit("Cannot update the environment file safely (" + type(error).__name__ + ").") from None
