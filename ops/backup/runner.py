#!/usr/bin/env python3
"""QA backup runner. Inputs are frozen exports; never connects to the source DB or deletes cloud objects."""
from __future__ import annotations
import argparse, configparser, contextlib, datetime as dt, fcntl, hashlib, json, os, re, shutil, subprocess, tempfile, uuid, zipfile
from pathlib import Path
from backup_envelope import package, verify_archive, certificate_fingerprint, digest, openssl

QA_PROJECT = "rtvtfhdwfemyjfqjpnrm"
SHA = re.compile(r"^[0-9a-f]{64}$")
REMOTE = re.compile(r"^[A-Za-z0-9_-]+:[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*$")
DB_FILES = {"roles.sql","schema.sql","data.sql","history_schema.sql","history_data.sql","storage_inventory.json","code_revision.txt"}
NAMES = ("r2","drive")

def now(): return dt.datetime.now(dt.timezone.utc).isoformat()
def sha_file(p):
    with p.open("rb") as f: return digest(f)
def json_bytes(x): return json.dumps(x,sort_keys=True,separators=(",",":")).encode()
def uuid_ok(x):
    try: return isinstance(x,str) and str(uuid.UUID(x)) == x
    except (ValueError, AttributeError): return False
def sha_ok(x): return isinstance(x,str) and SHA.fullmatch(x) is not None
def private_dir(p):
    p.mkdir(mode=0o700,parents=True,exist_ok=True)
    if p.is_symlink() or not p.is_dir() or p.stat().st_mode & 0o077: raise ValueError("Private directory required")
def load_json(p):
    if p.is_symlink() or not p.is_file(): raise ValueError("Private record unavailable")
    return json.loads(p.read_text())
def fsync_dir(p):
    fd=os.open(p,os.O_RDONLY|os.O_DIRECTORY)
    try: os.fsync(fd)
    finally: os.close(fd)
def sync_file(p):
    with p.open("rb") as f: os.fsync(f.fileno())
def write_record(p, data):
    fd,tmp=tempfile.mkstemp(prefix=".record-",dir=p.parent)
    try:
        with os.fdopen(fd,"wb") as out:
            out.write(json_bytes(data));out.flush();os.fsync(out.fileno())
        os.replace(tmp,p);fsync_dir(p.parent)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
@contextlib.contextmanager
def lock(root):
    private_dir(root)
    with (root/".lock").open("a") as f:
        fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
        yield

def capture_meta(source):
    if source.is_symlink() or not source.is_dir(): raise ValueError("Frozen source directory r













































