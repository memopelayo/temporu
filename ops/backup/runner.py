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
    if source.is_symlink() or not source.is_dir(): raise ValueError("Frozen source directory required")
    m=load_json(source/"capture.json")
    if m.get("project_ref")!=QA_PROJECT or m.get("consistent") is not True or not uuid_ok(m.get("id")):
        raise ValueError("Only explicitly consistent QA capture is accepted")
    captured=dt.datetime.fromisoformat(m["captured_utc"])
    if captured.tzinfo is None or captured.utcoffset()!=dt.timedelta(0): raise ValueError("UTC capture time required")
    if m.get("kind")=="database":
        if not all((source/f).is_file() and not (source/f).is_symlink() for f in DB_FILES): raise ValueError("Incomplete DB export")
        if m.get("auth_exported") is not True or m.get("storage_inventory_complete") is not True:
            raise ValueError("Auth and Storage evidence required")
        deps=m.get("media_dependencies")
        if not isinstance(deps,list) or any(not isinstance(d,dict) or not uuid_ok(d.get("version")) or not sha_ok(d.get("sha256")) for d in deps) or len({d["version"] for d in deps})!=len(deps):
            raise ValueError("Complete active media dependency list required")
        # Inventory is a private, separately prepared, complete listing. Each legacy binary
        # belongs in this capture or has a separately verified dependency (future adapter).
        inv=load_json(source/"storage_inventory.json")
        if not isinstance(inv,list): raise ValueError("Invalid Storage inventory")
        seen=set()
        for item in inv:
            path=item.get("file") if isinstance(item,dict) else None
            if not isinstance(path,str) or not path.startswith("storage/") or ".." in Path(path).parts or Path(path).is_absolute() or "\\" in path or path in seen or not sha_ok(item.get("sha256")):
                raise ValueError("Invalid Storage inventory item")
            f=source/path
            if not f.is_file() or f.is_symlink() or sha_file(f)!=item["sha256"]:
                raise ValueError("Legacy Storage binary missing or changed")
            seen.add(path)
    elif m.get("kind")=="media":
        if not uuid_ok(m.get("version")) or m["id"]!=m["version"] or not uuid_ok(m.get("business_id")) or m.get("media_kind") not in ("logo","local") or not sha_ok(m.get("sha256")):
            raise ValueError("Invalid media identity")
        f=source/"image.webp"; cap=128000 if m["media_kind"]=="logo" else 300000
        if not f.is_file() or f.is_symlink() or not 0<f.stat().st_size<=cap or sha_file(f)!=m["sha256"]:
            raise ValueError("Media bytes differ from confirmed source")
        with f.open("rb") as inp:
            h=inp.read(12)
        if h[:4]!=b"RIFF" or h[8:12]!=b"WEBP": raise ValueError("Expected optimized WebP")
    else: raise ValueError("Invalid capture kind")
    return m

def identity(m): return hashlib.sha256(json_bytes([m["project_ref"],m["kind"],m["id"]])).hexdigest()
def scan(source):
    out={}
    for f in sorted(source.rglob("*")):
        if f.is_symlink(): raise ValueError("Symlinks prohibited")
        if f.is_dir(): continue
        if not f.is_file(): raise ValueError("Unexpected source file")
        out[f.relative_to(source).as_posix()]={"sha256":sha_file(f),"bytes":f.stat().st_size}
    return out

def stage(root,source,cert,fingerprint):
    m=capture_meta(source); key=identity(m); target=root/key
    if root.resolve().is_relative_to(source.resolve()) or source.resolve().is_relative_to(root.resolve()): raise ValueError("Source and private spool must be separate")
    if not sha_ok(fingerprint) or certificate_fingerprint(cert)!=fingerprint: raise ValueError("Certificate fingerprint mismatch")
    files=scan(source); source_hash=hashlib.sha256(json_bytes(files)).hexdigest()
    if target.exists():
        private_dir(target); old=load_json(target/"receipt.json")
        if old["source_sha256"]!=source_hash or old["id"]!=key or old["certificate"]!=fingerprint:
            raise ValueError("Immutable identity conflict")
        return key
    tmp=Path(tempfile.mkdtemp(prefix=".stage-",dir=root))
    try:
        archive=tmp/"payload.zip"; final=tmp/"payload.cms"
        package(source,archive); verify_archive(archive)
        with zipfile.ZipFile(archive) as z:
            if json.loads(z.read("MANIFEST.json"))["files"]!=files: raise ValueError("Capture changed during packaging")
        openssl("cms","-encrypt","-binary","-aes-256-gcm","-in",archive,"-outform","DER","-out",final,cert)
        archive.unlink();sync_file(final)
        record={"id":key,"kind":m["kind"],"capture_id":m["id"],"captured_utc":m["captured_utc"],"certificate":fingerprint,
                "source_sha256":source_hash,"cipher_sha256":sha_file(final),"bytes":final.stat().st_size,"verified":{},
                "dependencies":m.get("media_dependencies",[])}
        if m["kind"]=="media": record.update({"version":m["version"],"plain_sha256":m["sha256"]})
        write_record(tmp/"receipt.json",record)
        os.rename(tmp,target);fsync_dir(root)
    finally:
        if tmp.exists(): shutil.rmtree(tmp)
    return key

def validate_cloud_config(config,r2,drive):
    # The supplied config lives on the isolated runner, not in the repository.
    # Require deliberate QA destination names and distinct backend types.
    if config.is_symlink() or not config.is_file() or config.stat().st_mode & 0o077:
        raise ValueError("Private rclone config required")
    cfg=configparser.ConfigParser(interpolation=None);cfg.read(config)
    for dest in (r2,drive):
        if not REMOTE.fullmatch(dest) or not dest.split(":",1)[1].split("/")[0].lower().startswith("temporu-qa"):
            raise ValueError("Explicit QA-only remote prefix required")
    r=cfg[r2.split(":",1)[0]];d=cfg[drive.split(":",1)[0]]
    if r.get("type")!="s3" or r.get("provider","").lower()!="cloudflare" or not re.fullmatch(r"https://[a-fA-F0-9]+(?:\.eu)?\.r2\.cloudflarestorage\.com/?",r.get("endpoint","")) or d.get("type")!="drive":
        raise ValueError("Cloudflare R2 and Google Drive remotes required")
    return {"r2":Rclone(config,r2),"drive":Rclone(config,drive)}

class Rclone:
    def __init__(self, config, prefix):
        if not REMOTE.fullmatch(prefix) or any(x in (".","..") for x in prefix.split(":",1)[1].split("/")):
            raise ValueError("Explicit remote prefix required")
        self.config=str(config);self.prefix=prefix
    def cmd(self,*args):
        return ["rclone","--config",self.config,"--retries","1","--low-level-retries","2","--contimeout","15s","--timeout","60s",*args]
    def dest(self,key):
        if not sha_ok(key): raise ValueError("Invalid backup ID")
        return f"{self.prefix}/{key[:2]}/{key}.cms"
    def listing(self,key):
        folder=f"{self.prefix}/{key[:2]}";name=key+".cms"
        p=subprocess.run(self.cmd("lsjson",folder,"--files-only","--max-depth","1","--include","/"+name),capture_output=True,timeout=180)
        if p.returncode==3: return None # directory not found (not an arbitrary network error)
        if p.returncode: raise RuntimeError("Destination listing unavailable")
        matches=[x for x in json.loads(p.stdout) if x.get("Name")==name and not x.get("IsDir")]
        if len(matches)>1: raise RuntimeError("Duplicate immutable destination identity")
        return matches[0] if matches else None
    def retrieve(self,key,expected,size,out=None):
        item=self.listing(key)
        if item is None: return False
        if item.get("Size")!=size: raise RuntimeError("Remote size conflict")
        # Copy the encrypted file to a private temporary file; verify full bytes, no ETag assumptions.
        if out is None:
            with tempfile.TemporaryDirectory(prefix="temporu-readback-") as tmp:
                return self.retrieve(key,expected,size,Path(tmp)/"readback.cms")
        p=subprocess.run(self.cmd("copyto",self.dest(key),str(out),"--immutable"),capture_output=True,timeout=900)
        if p.returncode or not out.is_file() or out.stat().st_size!=size or sha_file(out)!=expected:
            raise RuntimeError("Remote readback integrity failure")
        return True
    def ensure(self,key,local,expected,size):
        exists=self.listing(key)
        if exists is None:
            if local.stat().st_size!=size or sha_file(local)!=expected: raise RuntimeError("Local cipher mismatch")
            p=subprocess.run(self.cmd("copyto",str(local),self.dest(key),"--immutable"),capture_output=True,timeout=900)
            if p.returncode:
                err = p.stderr.decode("utf-8", "ignore")
                tags = [k for k in ("AccessDenied","SignatureDoesNotMatch","InvalidAccessKeyId","NoSuchBucket","invalid_grant","invalid_client","403","401","400","404","unknown flag","not found","timeout") if k in err]
                raise RuntimeError(f"Upload failed {self.prefix.split(':')[0]} rc {p.returncode} {','.join(tags) or 'other'}")
        if not self.retrieve(key,expected,size): raise RuntimeError("Destination missing after upload")
        return {"ref":self.dest(key),"sha256":expected,"verified_utc":now()}

def sync(root,key,destinations,*,audit=False):
    if not sha_ok(key) or set(destinations)!=set(NAMES) or destinations["r2"].prefix.split(":")[0]==destinations["drive"].prefix.split(":")[0]:
        raise ValueError("Two distinct named remotes required")
    target=root/key;private_dir(target);meta=target/"receipt.json";r=load_json(meta)
    if r.get("id")!=key or not sha_ok(r.get("cipher_sha256")) or not isinstance(r.get("bytes"),int) or r["bytes"]<1: raise ValueError("Invalid receipt")
    local=target/"payload.cms"; expected=r["cipher_sha256"];size=r["bytes"]
    # Bound to the exact original destinations. Changing a remote needs an explicit migration.
    refs={n:destinations[n].dest(key) for n in NAMES}
    if r.get("destinations") not in (None,refs): raise ValueError("Destination mapping changed")
    r["destinations"]=refs;write_record(meta,r)
    for name in NAMES:
        prior=r["verified"].get(name)
        if prior and not audit: continue
        d=destinations[name]
        # Audit invalidates stale proof before checking. On failure, do not report both OK.
        if prior: r["verified"].pop(name);write_record(meta,r)
        if not local.is_file():
            # Repair only from exact, independently verified bytes; never re-encrypt this identity.
            recovered=False
            for other in NAMES:
                if other==name: continue
                tmp=target/".repair.cms"
                try:
                    if destinations[other].retrieve(key,expected,size,tmp):
                        sync_file(tmp);os.replace(tmp,local);fsync_dir(target);recovered=True;break
                finally:
                    if tmp.exists(): tmp.unlink()
            # It may still exist on the requested destination itself.
            if not recovered:
                if d.retrieve(key,expected,size):
                    r["verified"][name]={"ref":refs[name],"sha256":expected,"verified_utc":now()};write_record(meta,r);continue
                raise RuntimeError("No recoverable ciphertext")
        r["verified"][name]=d.ensure(key,local,expected,size);write_record(meta,r)
    return r

def archive_evidence(root,key):
    """Candidate, not auto-registered. Pins DB snapshots to all their exact media receipts."""
    record=load_json(root/key/"receipt.json")
    def verified(r):
        return set(r.get("verified",{}))==set(NAMES) and all(r["verified"][n]["sha256"]==r["cipher_sha256"] for n in NAMES)
    if record.get("kind")!="database" or not verified(record): raise ValueError("DB snapshot not verified twice")
    rows=[]
    for d in record["dependencies"]:
        key2=identity({"project_ref":QA_PROJECT,"kind":"media","id":d["version"]})
        m=load_json(root/key2/"receipt.json")
        if m.get("version")!=d["version"] or m.get("plain_sha256")!=d["sha256"] or not verified(m): raise ValueError("Unverified media dependency")
        rows.append({"version":d["version"],"manifest_id":record["id"],"r2_ref":m["verified"]["r2"]["ref"],"drive_ref":m["verified"]["drive"]["ref"],"plain_sha":d["sha256"],"cipher_sha":m["cipher_sha256"]})
    return {"snapshot":record["id"],"pins":rows,"registration":"review_only"}

def main():
    os.umask(0o077)
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--spool",required=True,type=Path)
    sub=p.add_subparsers(dest="cmd",required=True)
    s=sub.add_parser("stage");s.add_argument("source",type=Path);s.add_argument("--cert",required=True,type=Path);s.add_argument("--fingerprint",required=True)
    s=sub.add_parser("sync");s.add_argument("id");s.add_argument("--config",required=True,type=Path);s.add_argument("--r2",required=True);s.add_argument("--drive",required=True);s.add_argument("--audit",action="store_true")
    s=sub.add_parser("evidence");s.add_argument("id")
    s=sub.add_parser("fetch");s.add_argument("id");s.add_argument("--config",required=True,type=Path);s.add_argument("--r2",required=True);s.add_argument("--drive",required=True);s.add_argument("--from",dest="from_dest",choices=NAMES,required=True);s.add_argument("--receipt",required=True,type=Path);s.add_argument("--output",required=True,type=Path)

    a=p.parse_args()
    try:
        with lock(a.spool):
            if a.cmd=="stage": print(json.dumps({"id":stage(a.spool,a.source,a.cert,a.fingerprint)}))
            elif a.cmd=="sync":
                r=sync(a.spool,a.id,validate_cloud_config(a.config,a.r2,a.drive),audit=a.audit)
                print(json.dumps({"id":a.id,"both_verified":set(r["verified"])==set(NAMES)}))
            elif a.cmd=="fetch":
                # Receipt must be obtained from the independently authenticated recovery ledger.
                remote=validate_cloud_config(a.config,a.r2,a.drive)[a.from_dest]
                r=load_json(a.receipt)
                if not sha_ok(a.id) or r.get("id")!=a.id or not sha_ok(r.get("cipher_sha256")) or not isinstance(r.get("bytes"),int) or r["bytes"]<1 or r.get("destinations",{}).get(a.from_dest)!=remote.dest(a.id):
                    raise ValueError("Authenticated receipt mismatch")
                if a.output.exists() or a.output.is_symlink(): raise ValueError("New output required")
                with tempfile.TemporaryDirectory(prefix=".fetch-",dir=a.output.parent) as tmp:
                    out=Path(tmp)/"cipher.cms"
                    if not remote.retrieve(a.id,r["cipher_sha256"],r["bytes"],out): raise RuntimeError("Backup absent")
                    os.link(out,a.output)
                print(json.dumps({"id":a.id,"verified":True}))
            else:
                if not sha_ok(a.id): raise ValueError("Invalid backup ID")
                # Private local receipt; never print object refs into automated logs.
                evidence=archive_evidence(a.spool,a.id);write_record(a.spool/a.id/"pins.review.json",evidence)
                print(json.dumps({"id":a.id,"pins":len(evidence["pins"]),"registration":"review_only"}))
    except Exception:
        # Underlying provider output may contain credentials or private paths. Keep logs generic.
        print("Backup not confirmed; inspect private runner state.",file=__import__("sys").stderr);raise SystemExit(1)
if __name__=="__main__": main()
