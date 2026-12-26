"""One synthetic-only cloud roundtrip using the existing V34 runner. No real capture or archive evidence."""
import configparser, datetime as dt, json, os, re, subprocess, sys, tempfile, urllib.request, uuid
from pathlib import Path
from runner import QA_PROJECT, lock, stage, sync, validate_cloud_config, sha_file, openssl, verify_archive, certificate_fingerprint

def account():
    value = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    if not value:
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args, **kwargs):
                return None
        req = urllib.request.Request("https://api.cloudflare.com/client/v4/accounts?per_page=2",
            headers={"Authorization":"Bearer "+os.environ["CLOUDFLARE_API_TOKEN"]})
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=20) as res:
            doc=json.load(res)
        rows=doc.get("result")
        if doc.get("success") is not True or not isinstance(rows,list) or len(rows)!=1 or doc.get("result_info",{}).get("total_count",1)!=1:
            raise ValueError("Ambiguous Cloudflare account")
        value=rows[0]["id"]
    if not re.fullmatch(r"[0-9a-f]{32}",value):
        raise ValueError("Bad account")
    return value

def private_config(path, account_id, raw, access, secret):
    parsed=configparser.ConfigParser(interpolation=None)
    parsed.read_string(raw)
    if parsed.defaults() or parsed.sections()!=["qaDrive"]:
        raise ValueError("Only dedicated qaDrive remote accepted")
    d=parsed["qaDrive"]
    allowed={"type","scope","token","client_id","client_secret","team_drive","root_folder_id"}
    if set(d)-allowed or d.get("type")!="drive" or d.get("scope")!="drive.file" or d.get("team_drive") or d.get("root_folder_id"):
        raise ValueError("Require Drive file-only scope and default root")
    token=json.loads(d["token"])
    if not isinstance(token,dict) or not token.get("refresh_token"):
        raise ValueError("Refresh token required")
    if not access or not secret or "\n" in access+secret:
        raise ValueError("Missing R2 credentials")
    cfg=configparser.ConfigParser(interpolation=None)
    cfg["qaDrive"]=dict(d)
    cfg["qaR2"]={"type":"s3","provider":"Cloudflare","access_key_id":access,"secret_access_key":secret,
                 "endpoint":"https://"+account_id+".r2.cloudflarestorage.com","no_check_bucket":"true"}
    with path.open("x") as out: cfg.write(out)
    path.chmod(0o600)

def main():
    if os.environ.get("GITHUB_REPOSITORY")!="memopelayo/temporu" or os.environ.get("GITHUB_REF")!="refs/heads/desarrollo/team-test":
        raise ValueError("QA branch only")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="temporu-dual-qa-") as t:
        root=Path(t);cfg=root/"rclone.conf";source=root/"synthetic";source.mkdir();spool=root/"spool"
        private_config(cfg,account(),os.environ["DRIVE_RCLONE_CONFIG"],os.environ["R2_BACKUP_ACCESS_KEY_ID"],os.environ["R2_BACKUP_SECRET_ACCESS_KEY"])
        # One explicitly synthetic QA fixture, separate from any real backup prefix.
        vid=str(uuid.uuid4());img=source/"image.webp"
        img.write_bytes(b"RIFF0000WEBPTemporu synthetic fixture; not a production image")
        (source/"capture.json").write_text(json.dumps({"project_ref":QA_PROJECT,"kind":"media","id":vid,"version":vid,
            "business_id":str(uuid.uuid4()),"media_kind":"logo","sha256":sha_file(img),"consistent":True,
            "captured_utc":dt.datetime.now(dt.timezone.utc).isoformat(),"synthetic_fixture":True}))
        cert=root/"cert.pem";key=root/"key.pem"
        subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-subj","/CN=Temporu synthetic QA only","-days","1","-keyout",str(key),"-out",str(cert)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        dest=validate_cloud_config(cfg,"qaR2:temporu-qa-backups/qa-checks/dual-fixture","qaDrive:Temporu-QA/Backups/qa-checks/dual-fixture")
        with lock(spool):
            ident=stage(spool,source,cert,certificate_fingerprint(cert))
            receipt=sync(spool,ident,dest)
            for name in ("r2","drive"):
                recovered=root/(name+".cms")
                if not dest[name].retrieve(ident,receipt["cipher_sha256"],receipt["bytes"],recovered):
                    raise RuntimeError("Recovery absent")
                archive=root/(name+".zip");restored=root/(name+"-restored")
                openssl("cms","-decrypt","-binary","-inform","DER","-in",recovered,"-recip",cert,"-inkey",key,"-out",archive)
                verify_archive(archive,restored)
                if sha_file(restored/"image.webp")!=sha_file(img):
                    raise RuntimeError("Restored fixture mismatch")
                print("PASS: "+name+" encrypted fixture recovered",flush=True)
        print("PASS both providers. Synthetic only; no real DB, no archive proof, no remote deletion.")

if __name__=="__main__":
    try: main()
    except Exception as exc:
        msg = str(exc) if isinstance(exc, (ValueError, RuntimeError)) and len(str(exc)) < 80 and not any(c in str(exc) for c in "={}[]\"'") else ""
        sys.exit(f"FAIL: QA dual cloud fixture not confirmed ({type(exc).__name__}{': ' + msg if msg else ''}); inspect configuration privately")
"
