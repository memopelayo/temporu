#!/usr/bin/env python3
"""Real SQL + encrypted dual-copy recovery rehearsal, LOCAL SYNTHETIC ONLY.
No external DB, remote credentials, actual user data, production network or cloud writes.
Three fresh local Postgres clusters make source and both recovery destinations independent.
"""
import base64, contextlib, datetime, json, os, pathlib, shutil, subprocess, tempfile, uuid
from backup_envelope import certificate_fingerprint, verify_archive
from runner import Rclone, archive_evidence, lock, sha_file, stage, sync, QA_PROJECT

def run(args, **kwargs):
    return subprocess.run([str(x) for x in args], check=True, **kwargs)

@contextlib.contextmanager
def cluster(root, bindir):
    root.mkdir(mode=0o700)
    socket=root/"sock";socket.mkdir(mode=0o700)
    data=root/"data"
    env={k:v for k,v in os.environ.items() if not k.startswith("PG")}
    env.update(PGHOST=str(socket), PGPORT="5432", PGUSER="postgres", PGDATABASE="postgres")
    run([bindir/"initdb","-D",data,"--username=postgres","--auth-local=trust","--auth-host=reject","--no-locale","--encoding=UTF8"],env=env,stdout=subprocess.DEVNULL)
    run([bindir/"pg_ctl","-D",data,"-l",root/"server.log","-o",f"-k {socket} -h '' -p 5432","-w","start"],env=env,stdout=subprocess.DEVNULL)
    try:
        yield env
    finally:
        run([bindir/"pg_ctl","-D",data,"-m","fast","-w","stop"],env=env,stdout=subprocess.DEVNULL)

def psql(bindir, env, *args, **kwargs):
    return run([bindir/"psql","-X","-v","ON_ERROR_STOP=1",*args],env=env,**kwargs)

def inventory(bindir, env):
    sql="""select jsonb_build_object(
      'users',(select jsonb_agg(to_jsonb(t) order by id) from auth.users t),
      'businesses',(select jsonb_agg(to_jsonb(t) order by id) from public.businesses t),
      'locations',(select jsonb_agg(to_jsonb(t) order by id) from temporu_pro.locations t),
      'appointments',(select jsonb_agg(to_jsonb(t) order by id) from public.appointments t),
      'media',(select jsonb_agg(to_jsonb(t) order by id) from storage.objects t),
      'history',(select jsonb_agg(to_jsonb(t) order by version) from supabase_migrations.schema_migrations t),
      'rls',(select relrowsecurity from pg_class where oid='temporu_pro.locations'::regclass),
      'anon_read',has_table_privilege('anon','temporu_pro.locations','SELECT'),
      'auth_read',has_table_privilege('authenticated','temporu_pro.locations','SELECT'),
      'anon_rpc',has_function_privilege('anon','public.pro_public_locations()','EXECUTE')
    );"""
    return json.loads(psql(bindir,env,"-At","-c",sql,capture_output=True,text=True).stdout)

def restore_from(remote, receipt, cert, key, output):
    output.mkdir(mode=0o700)
    cipher=output/"payload.cms"; archive=output/"payload.zip"
    assert remote.retrieve(receipt["id"],receipt["cipher_sha256"],receipt["bytes"],cipher)
    run(["openssl","cms","-decrypt","-binary","-inform","DER","-in",cipher,"-recip",cert,"-inkey",key,"-out",archive],stdout=subprocess.DEVNULL)
    files=output/"files";verify_archive(archive,files)
    return files

def main():
    os.umask(0o077)
    bindir=pathlib.Path(subprocess.check_output(["pg_config","--bindir"],text=True).strip())
    if not (bindir/"initdb").is_file():
        candidates=sorted(pathlib.Path("/usr/lib/postgresql").glob("*/bin/initdb"),key=lambda p:int(p.parent.parent.name),reverse=True)
        if candidates: bindir=candidates[0].parent
    for exe in ("initdb","pg_ctl","psql","pg_dump"):
        if not (bindir/exe).is_file(): raise RuntimeError("Local PostgreSQL server tools required")
    with tempfile.TemporaryDirectory(prefix="temporu-pg-drill-") as tmp:
        root=pathlib.Path(tmp)
        cwd=pathlib.Path.cwd();os.chdir(root)
        try:
            cert=root/"cert.pem";key=root/"key.pem"
            run(["openssl","req","-x509","-newkey","rsa:2048","-nodes","-subj","/CN=TEMPORU SYNTHETIC RECOVERY","-days","1","-keyout",key,"-out",cert],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            cfg=root/"rclone.conf";cfg.write_text("[r2sim]\ntype=local\n[drivesim]\ntype=local\n");cfg.chmod(0o600)
            spool=root/"spool";spool.mkdir(mode=0o700)
            mirrors={"r2":Rclone(cfg,"r2sim:remote-r2"),"drive":Rclone(cfg,"drivesim:remote-drive")}
            capture=root/"capture";capture.mkdir(mode=0o700)
            media=root/"media";media.mkdir(mode=0o700)
            version=str(uuid.uuid4());business=str(uuid.uuid4());owner=str(uuid.uuid4())
            # Known 1x1 WebP and PNG byte fixtures; no personal media.
            (media/"image.webp").write_bytes(base64.b64decode("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA"))
            (capture/"storage").mkdir(mode=0o700)
            legacy=capture/"storage"/"legacy.png"
            legacy.write_bytes(base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhX8AAAAASUVORK5CYII="))
            media_hash=sha_file(media/"image.webp");storage_hash=sha_file(legacy)
            utc=datetime.datetime.now(datetime.timezone.utc).isoformat()
            (media/"capture.json").write_text(json.dumps({"project_ref":QA_PROJECT,"kind":"media","id":version,"version":version,"business_id":business,"media_kind":"logo","sha256":media_hash,"consistent":True,"captured_utc":utc}))
            (capture/"capture.json").write_text(json.dumps({"project_ref":QA_PROJECT,"kind":"database","id":str(uuid.uuid4()),"consistent":True,"captured_utc":utc,"auth_exported":True,"storage_inventory_complete":True,"media_dependencies":[{"version":version,"sha256":media_hash}]}))
            (capture/"storage_inventory.json").write_text(json.dumps([{"file":"storage/legacy.png","sha256":storage_hash}]))
            (capture/"code_revision.txt").write_text("synthetic-recovery-drill:"+os.environ.get("GITHUB_SHA","local"))
            roles="create role anon nologin; create role authenticated nologin;\n";(capture/"roles.sql").write_text(roles)
            with cluster(root/"source",bindir) as env:
                psql(bindir,env,"-f",capture/"roles.sql",stdout=subprocess.DEVNULL)
                # Deliberately small equivalent graph. This is not a dump of Temporu-Test.
                sql=f"""
                create schema auth; create schema storage; create schema temporu_pro; create schema supabase_migrations;
                create table auth.users(id uuid primary key,email text not null);
                create table public.businesses(id uuid primary key, owner uuid not null references auth.users(id), name text not null);
                create table temporu_pro.locations(id uuid primary key,brand_id uuid not null references public.businesses(id),name text not null);
                create table public.appointments(id uuid primary key,location_id uuid not null references temporu_pro.locations(id),price int not null,status text not null);
                create table storage.objects(id uuid primary key,business_id uuid references public.businesses(id),media_version uuid not null,sha256 text not null,legacy_sha256 text not null);
                create table supabase_migrations.schema_migrations(version text primary key);
                alter table temporu_pro.locations enable row level security;
                revoke all on temporu_pro.locations from public,anon,authenticated;
                create function public.pro_public_locations() returns table(name text) language sql stable security definer set search_path='' as $$ select name from temporu_pro.locations $$;
                revoke all on function public.pro_public_locations() from public; grant execute on function public.pro_public_locations() to anon,authenticated;
                insert into auth.users values('{owner}','synthetic@example.invalid');
                insert into public.businesses values('{business}','{owner}','QA synthetic business');
                insert into temporu_pro.locations values('{business}','{business}','Principal'),('{uuid.uuid4()}','{business}','Centro');
                insert into public.appointments select gen_random_uuid(),id,350,'confirmada' from temporu_pro.locations;
                insert into storage.objects values('{uuid.uuid4()}','{business}','{version}','{media_hash}','{storage_hash}');
                insert into supabase_migrations.schema_migrations values('synthetic-v1');
                """
                psql(bindir,env,"-c",sql,stdout=subprocess.DEVNULL)
                before=inventory(bindir,env)
                assert len(before["appointments"])==2 and before["rls"] and not before["anon_read"] and not before["auth_read"] and before["anon_rpc"]
                for name,flags in [("schema.sql",["--schema-only","--exclude-schema=supabase_migrations"]),("data.sql",["--data-only","--exclude-schema=supabase_migrations"]),("history_schema.sql",["--schema-only","--schema=supabase_migrations"]),("history_data.sql",["--data-only","--schema=supabase_migrations"])]:
                    run([bindir/"pg_dump","--no-owner","--format=plain",*flags,"--file",capture/name,"postgres"],env=env)
            fp=certificate_fingerprint(cert)
            with lock(spool):
                mid=stage(spool,media,cert,fp);mr=sync(spool,mid,mirrors)
                bid=stage(spool,capture,cert,fp);br=sync(spool,bid,mirrors)
                assert set(mr["verified"])==set(br["verified"])=={"r2","drive"}
                pins=archive_evidence(spool,bid);assert len(pins["pins"])==1
            # Both recovery paths use only remote copies + trusted receipts and offline test key.
            # Remove only our local synthetic capture/spool, to prove independence.
            shutil.rmtree(capture);shutil.rmtree(media);shutil.rmtree(spool);shutil.rmtree(root/"source")
            for name,remote in mirrors.items():
                out=root/("restore-"+name);out.mkdir(mode=0o700)
                dbfiles=restore_from(remote,br,cert,key,out/"db")
                mediafiles=restore_from(remote,mr,cert,key,out/"media")
                assert sha_file(dbfiles/"storage"/"legacy.png")==storage_hash
                assert sha_file(mediafiles/"image.webp")==media_hash
                with cluster(root/("pg-"+name),bindir) as env:
                    for f in ("roles.sql","schema.sql","data.sql","history_schema.sql","history_data.sql"):
                        psql(bindir,env,"-1","-f",dbfiles/f,stdout=subprocess.DEVNULL)
                    after=inventory(bindir,env)
                    assert after==before, "Synthetic database data/schema/ACL recovery differs"
                    assert after["media"][0]["sha256"]==sha_file(mediafiles/"image.webp")
                    assert after["media"][0]["legacy_sha256"]==sha_file(dbfiles/"storage"/"legacy.png")
                    rpc=psql(bindir,env,"-At","-c","set role anon; select count(*) from public.pro_public_locations();",capture_output=True,text=True).stdout
                    assert rpc.strip().splitlines()[-1]=="2"
                print(f"Independent {name} simulated mirror: real pg_dump / psql SQL restore + media + ACL PASS")
            print("SYNTHETIC LOCAL POSTGRES RECOVERY PASS; no live QA or production backup claimed.")
        finally:os.chdir(cwd)

if __name__=="__main__":main()
