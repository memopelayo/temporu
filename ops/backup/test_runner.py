import json, os, subprocess, tempfile, unittest, uuid
from pathlib import Path
from runner import Rclone, archive_evidence, capture_meta, certificate_fingerprint, identity, lock, sha_file, stage, sync, QA_PROJECT
from backup_envelope import verify_archive
from datetime import datetime,timezone
def utc(): return datetime.now(timezone.utc).isoformat()
class BackupTest(unittest.TestCase):
    def test_real_rclone_local_transfer_and_independent_restore(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp);cwd=Path.cwd(); os.chdir(root)
            try:
                cert=root/"cert.pem";key=root/"key.pem"
                subprocess.run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-subj","/CN=QA TEST ONLY","-days","1","-keyout",str(key),"-out",str(cert)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                cfg=root/"rclone.conf";cfg.write_text("[r2sim]\ntype=local\n[drivesim]\ntype=local\n");cfg.chmod(0o600)
                sp=root/"spool";sp.mkdir(mode=0o700)
                d={"r2":Rclone(cfg,"r2sim:remote-r2"),"drive":Rclone(cfg,"drivesim:remote-drive")}
                source=root/"media";source.mkdir(mode=0o700)
                version=str(uuid.uuid4());image=source/"image.webp"
                image.write_bytes(b"RIFF"+b"0000"+b"WEBP"+b"synthetic fixture")
                meta={"project_ref":QA_PROJECT,"id":version,"version":version,"business_id":str(uuid.uuid4()),"kind":"media","media_kind":"logo","sha256":sha_file(image),"consistent":True,"captured_utc":utc()}
                (source/"capture.json").write_text(json.dumps(meta));fp=certificate_fingerprint(cert)
                with lock(sp):
                    mid=stage(sp,source,cert,fp);before=sha_file(sp/mid/"payload.cms")
                    self.assertEqual(stage(sp,source,cert,fp),mid)
                    r=sync(sp,mid,d);self.assertEqual(set(r["verified"]),{"r2","drive"})
                    self.assertEqual(sha_file(sp/mid/"payload.cms"),before)
                    # Each destination can individually recover the same encrypted bytes.
                    for name in d:
                        recovered=root/(name+".cms")
                        self.assertTrue(d[name].retrieve(mid,before,r["bytes"],recovered))
                        archive=root/(name+".zip")
                        subprocess.run(["openssl","cms","-decrypt","-binary","-inform","DER","-in",str(recovered),"-recip",str(cert),"-inkey",str(key),"-out",str(archive)],check=True)
                        restored=root/(name+"-restored");verify_archive(archive,restored)
                        self.assertEqual((restored/"image.webp").read_bytes(),image.read_bytes())
                    # Simulate lost destination and local spool; repair exact ciphertext from remaining destination.
                    (root/"remote-drive"/mid[:2]/(mid+".cms")).unlink()
                    (sp/mid/"payload.cms").unlink()
                    repaired=sync(sp,mid,d,audit=True)
                    self.assertEqual(repaired["verified"]["drive"]["sha256"],before)
                    self.assertEqual(sha_file(root/"remote-drive"/mid[:2]/(mid+".cms")),before)
                    # Create database export fixture with a media pin; verify both and resolve dependency.
                    db=root/"database";db.mkdir(mode=0o700);sid=str(uuid.uuid4())
                    for f in ["roles.sql","schema.sql","data.sql","history_schema.sql","history_data.sql","code_revision.txt"]:(db/f).write_text("synthetic fixture only")
                    (db/"storage_inventory.json").write_text("[]")
                    (db/"capture.json").write_text(json.dumps({"project_ref":QA_PROJECT,"id":sid,"kind":"database","consistent":True,"captured_utc":utc(),"auth_exported":True,"storage_inventory_complete":True,"media_dependencies":[{"version":version,"sha256":meta["sha256"]}]}))
                    dbid=stage(sp,db,cert,fp)
                    with self.assertRaises(ValueError):archive_evidence(sp,dbid)
                    sync(sp,dbid,d)
                    pins=archive_evidence(sp,dbid)
                    self.assertEqual(len(pins["pins"]),1);self.assertEqual(pins["pins"][0]["cipher_sha"],before)
                    self.assertEqual(pins["registration"],"review_only")
                    # Existing mismatched bytes are never overwritten.
                    remote=root/"remote-r2"/mid[:2]/(mid+".cms");remote.write_bytes(b"corrupted")
                    with self.assertRaises(RuntimeError):sync(sp,mid,d,audit=True)
                    self.assertEqual(remote.read_bytes(),b"corrupted")
                    self.assertNotIn("r2",json.loads((sp/mid/"receipt.json").read_text())["verified"])
                    with self.assertRaises(ValueError):archive_evidence(sp,dbid)
            finally:os.chdir(cwd)
    def test_rejects_wrong_project_and_missing_exports(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);m={"project_ref":"production","id":str(uuid.uuid4()),"kind":"database","consistent":True,"captured_utc":utc()}
            (p/"capture.json").write_text(json.dumps(m))
            with self.assertRaises(ValueError):capture_meta(p)
            m["project_ref"]=QA_PROJECT;(p/"capture.json").write_text(json.dumps(m))
            with self.assertRaises(ValueError):capture_meta(p)
if __name__=="__main__":unittest.main()
