#!/usr/bin/env python3
"""Offline envelope only. No database connection, no network, no cloud writes."""
import argparse, hashlib, json, os, re, shutil, subprocess, tempfile, zipfile
from pathlib import Path, PurePosixPath
from datetime import datetime, timezone
MANIFEST = "MANIFEST.json"

def digest(f):
    h = hashlib.sha256()
    for block in iter(lambda: f.read(1024*1024), b""):
        h.update(block)
    return h.hexdigest()

def openssl(*args):
    subprocess.run(["openssl", *map(str,args)], check=True)

def certificate_fingerprint(cert):
    der = subprocess.check_output(["openssl","x509","-in",str(cert),"-outform","DER"])
    return hashlib.sha256(der).hexdigest()

def validate_name(name):
    p = PurePosixPath(name)
    if not name or p.is_absolute() or p.as_posix() != name or any(x in ("..", ".") for x in p.parts) or "\\" in name:
        raise ValueError("Invalid archive path")

def package(source, archive):
    entries = {}
    files = sorted(source.rglob("*"))
    with zipfile.ZipFile(archive, "x", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in files:
            if p.is_symlink(): raise ValueError("Symlinks not accepted")
            if p.is_dir(): continue
            if not p.is_file(): raise ValueError("Nonregular file")
            name = p.relative_to(source).as_posix()
            validate_name(name)
            if name == MANIFEST: raise ValueError("Reserved file name")
            # Read one file once to keep digest identical to archived contents.
            # Stream to support large database export files.
            h = hashlib.sha256(); size = 0
            with p.open("rb") as src, z.open(name,"w",force_zip64=True) as dst:
                for chunk in iter(lambda: src.read(1024*1024), b""):
                    h.update(chunk); size += len(chunk); dst.write(chunk)
            entries[name] = {"sha256":h.hexdigest(),"bytes":size}
        if not entries: raise ValueError("Empty source")
        z.writestr(MANIFEST,json.dumps({"version":1,"created_utc":datetime.now(timezone.utc).isoformat(),"files":entries},sort_keys=True))

def verify_archive(archive, destination=None):
    with zipfile.ZipFile(archive) as z:
        names=z.namelist()
        if len(set(names))!=len(names) or MANIFEST not in names: raise ValueError("Invalid manifest or duplicate paths")
        info=json.loads(z.read(MANIFEST))
        if info.get("version")!=1 or set(names)!=(set(info["files"]) | {MANIFEST}): raise ValueError("Manifest mismatch")
        for name, meta in info["files"].items():
            validate_name(name)
            if z.getinfo(name).file_size != meta["bytes"]: raise ValueError("Size mismatch")
            with z.open(name) as f:
                if digest(f)!=meta["sha256"]: raise ValueError("Digest mismatch")
        if destination is not None:
            # Caller must choose a fresh directory. No overwrite.
            destination.mkdir(mode=0o700, parents=False, exist_ok=False)
            for name in info["files"]:
                p=destination.joinpath(*PurePosixPath(name).parts)
                p.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                with z.open(name) as src, p.open("xb") as dst: shutil.copyfileobj(src,dst)
                p.chmod(0o600)
        return len(info["files"])

def main():
    os.umask(0o077)
    ap=argparse.ArgumentParser(description=__doc__)
    sub=ap.add_subparsers(dest="cmd",required=True)
    p=sub.add_parser("pack"); p.add_argument("source",type=Path); p.add_argument("output",type=Path); p.add_argument("--cert",required=True,type=Path); p.add_argument("--fingerprint",required=True)
    p=sub.add_parser("verify"); p.add_argument("input",type=Path); p.add_argument("--cert",required=True,type=Path); p.add_argument("--private-key",required=True,type=Path); p.add_argument("--sha256",required=True); p.add_argument("--restore-to",type=Path)
    a=ap.parse_args()
    if a.cmd=="pack":
        if not a.source.is_dir() or a.output.exists() or a.output.resolve().is_relative_to(a.source.resolve()): raise ValueError("Source directory and new output outside source required")
        if certificate_fingerprint(a.cert)!=a.fingerprint.lower(): raise ValueError("Recipient certificate fingerprint mismatch")
        with tempfile.TemporaryDirectory(prefix="temporu-envelope-",dir=a.output.parent) as tmp:
            archive=Path(tmp)/"payload.zip"; enc=Path(tmp)/"payload.cms"
            package(a.source,archive); n=verify_archive(archive)
            openssl("cms","-encrypt","-binary","-aes-256-gcm","-in",archive,"-outform","DER","-out",enc,a.cert)
            os.link(enc,a.output)
        with a.output.open("rb") as f: print(json.dumps({"files":n,"sha256":digest(f),"bytes":a.output.stat().st_size}))
    else:
        if not re.fullmatch(r"[A-Fa-f0-9]{64}",a.sha256): raise ValueError("Expected SHA-256 required")
        with a.input.open("rb") as f:
            if digest(f)!=a.sha256.lower(): raise ValueError("Encrypted file SHA-256 mismatch")
        with tempfile.TemporaryDirectory(prefix="temporu-verify-") as tmp:
            archive=Path(tmp)/"payload.zip"
            openssl("cms","-decrypt","-binary","-inform","DER","-in",a.input,"-recip",a.cert,"-inkey",a.private_key,"-out",archive)
            n=verify_archive(archive,a.restore_to)
        print(json.dumps({"verified_files":n,"restored":a.restore_to is not None}))
if __name__=="__main__": main()
