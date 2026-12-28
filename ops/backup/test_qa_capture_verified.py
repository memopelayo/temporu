import json, tempfile, unittest, uuid
from pathlib import Path
from qa_capture_verified import check_capture, COPY_TABLES, TABLES, FORMAT
from runner import QA_PROJECT, sha_file

def write(p,x):
    p.write_text(json.dumps(x));p.chmod(0o600)

class CaptureTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        root=Path(self.tmp.name);self.source=root/"source";self.source.mkdir(mode=0o700)
        self.media=root/"media";self.media.mkdir(mode=0o700)
        self.before=root/"before.json";self.after=root/"after.json"
        self.v=str(uuid.uuid4());self.b=str(uuid.uuid4())
        self.mdir=self.media/self.v;self.mdir.mkdir(mode=0o700)
        img=self.mdir/"image.webp";img.write_bytes(b"RIFF0000WEBPsynthetic")
        h=sha_file(img)
        write(self.mdir/"capture.json",{"project_ref":QA_PROJECT,"kind":"media","id":self.v,"version":self.v,
            "business_id":self.b,"media_kind":"logo","sha256":h,"consistent":True,"captured_utc":"2026-12-27T00:00:00+00:00"})
        (self.source/"storage").mkdir();f=self.source/"storage"/"bucket";f.mkdir();f=f/"one.png";f.write_bytes(b"synthetic file")
        write(self.source/"storage_inventory.json",[{"file":"storage/bucket/one.png","sha256":sha_file(f)}])
        self.inv={"format":FORMAT,"tables":{k:{"count":1,"sha256":"a"*64} for k in TABLES},
            "media":[{"version":self.v,"business_id":self.b,"media_kind":"logo","sha256":h,"bytes":img.stat().st_size,"confirmed":True}],
            "storage":[{"file":"storage/bucket/one.png"}],"vault_secret_count":0}
        for p in (self.before,self.after,self.source/"source_inventory_before.json",self.source/"source_inventory_after.json"):write(p,self.inv)
        self.meta={"project_ref":QA_PROJECT,"kind":"database","capture_class":"live_qa_reviewed","id":str(uuid.uuid4()),"captured_utc":"2026-12-27T00:00:00+00:00","consistent":True,"auth_exported":True,"storage_inventory_complete":True,"media_dependencies":[{"version":self.v,"sha256":h}],"source_inventory_sha256_before":sha_file(self.before),"source_inventory_sha256_after":sha_file(self.after)}
        write(self.source/"capture.json",self.meta)
        for f in ("roles.sql","schema.sql","history_schema.sql","code_revision.txt"):(self.source/f).write_text("synthetic")
        def copy(table): return "COPY "+table+" (id) FROM stdin;\n1\n\\.\n"
        (self.source/"data.sql").write_text("".join(copy(t) for t in COPY_TABLES if COPY_TABLES[t]!="migrations"))
        (self.source/"history_data.sql").write_text(copy("supabase_migrations.schema_migrations"))
    def check(self):return check_capture(self.source,self.media,self.before,self.after)
    def test_accept(self):self.assertEqual(self.check()[1],[self.v])
    def test_drift(self):self.inv["tables"]["appointments"]["count"]=2;write(self.after,self.inv);self.assertRaises(ValueError,self.check)
    def test_missing_media(self):self.meta["media_dependencies"]=[];write(self.source/"capture.json",self.meta);self.assertRaises(ValueError,self.check)
    def test_wrong_project(self):self.meta["project_ref"]="production";write(self.source/"capture.json",self.meta);self.assertRaises(ValueError,self.check)
    def test_tampered_media(self):(self.mdir/"image.webp").write_bytes(b"wrong");self.assertRaises(ValueError,self.check)
    def test_missing_storage(self):write(self.source/"storage_inventory.json",[]);self.assertRaises(ValueError,self.check)
    def test_missing_auth_copy(self):(self.source/"data.sql").write_text("COPY public.businesses (id) FROM stdin;\n1\n\\.\n");self.assertRaises(ValueError,self.check)
    def test_lost_inventory(self):(self.source/"source_inventory_before.json").unlink();self.assertRaises(ValueError,self.check)
    def test_manifest_not_live(self):self.meta.pop("capture_class");write(self.source/"capture.json",self.meta);self.assertRaises(ValueError,self.check)
    def test_missing_pro_preferences_copy(self):
        p=self.source/"data.sql";p.write_text(p.read_text().replace("COPY temporu_pro.alert_preferences (id) FROM stdin;\n1\n\\.\n",""));self.assertRaises(ValueError,self.check)
    def test_copy_count(self):p=self.source/"data.sql";p.write_text(p.read_text().replace("\n1\n","\n1\n2\n",1));self.assertRaises(ValueError,self.check)

if __name__=="__main__":unittest.main()
