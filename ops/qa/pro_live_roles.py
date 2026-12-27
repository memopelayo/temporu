#!/usr/bin/env python3
"""Read-only Pro QA live JWT contract. Requires operator-provisioned synthetic Auth users.
Never signs up, sends mail, books, uploads, changes permissions, or accesses production.
Passwords and bearer tokens stay in memory; no request/response payloads are logged.
"""
import argparse, datetime as dt, json, os, re, urllib.error, urllib.request, uuid
from pathlib import Path
ORIGIN="https://rtvtfhdwfemyjfqjpnrm.supabase.co"
ROLES=("owner","manager","local","outsider")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

class QAClient:
    def __init__(self,key):
        if not isinstance(key,str) or not key.startswith("sb_publishable_"):raise ValueError("QA publishable key required")
        self.key=key
        self.opener=urllib.request.build_opener(NoRedirect())
    def post(self,path,body,bearer=None):
        if path not in ("/auth/v1/token?grant_type=password","/auth/v1/logout?scope=local","/rest/v1/rpc/pro_scope","/rest/v1/rpc/pro_dashboard"):
            raise ValueError("Unexpected QA endpoint")
        headers={"apikey":self.key,"Content-Type":"application/json"}
        if bearer:headers["Authorization"]="Bearer "+bearer
        req=urllib.request.Request(ORIGIN+path,json.dumps(body).encode(),headers,method="POST")
        try:
            with self.opener.open(req,timeout=20) as response:
                raw=response.read(2_000_000);return response.status,json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            raw=e.read(100_000)
            try:parsed=json.loads(raw)
            except ValueError:parsed={}
            return e.code,parsed
    def signin(self,email,password,uid):
        status,body=self.post("/auth/v1/token?grant_type=password",{"email":email,"password":password})
        if status!=200 or not isinstance(body,dict) or body.get("user",{}).get("id")!=uid or body.get("user",{}).get("email")!=email or not body.get("access_token"):
            raise RuntimeError("Synthetic login or identity mismatch")
        return body["access_token"]
    def rpc(self,name,args,token,deny=False):
        status,data=self.post("/rest/v1/rpc/"+name,args,token)
        if deny:
            if status not in (401,403) or not isinstance(data,dict) or data.get("code")!="42501":raise RuntimeError("Expected permission denial not observed: "+name)
            return None
        if status!=200:raise RuntimeError("QA RPC failed: "+name+" HTTP "+str(status))
        return data
    def signout(self,token):
        status,_=self.post("/auth/v1/logout?scope=local",{},token)
        if status not in (200,204):raise RuntimeError("Synthetic logout failed")

def canonical_uuid(value):
    if not isinstance(value,str) or str(uuid.UUID(value))!=value:raise ValueError("Canonical UUID required")
    return value
def validate(m):
    if m.get("project_ref")!="rtvtfhdwfemyjfqjpnrm" or m.get("synthetic_only") is not True:
        raise ValueError("Explicit synthetic QA manifest required")
    ids=[canonical_uuid(m[k]) for k in ("brand","local","other_brand")]
    if len(set(ids))!=3:raise ValueError("Distinct brand and fixture IDs required")
    day=dt.date.fromisoformat(m["day"]).isoformat()
    if day!=m["day"]:raise ValueError("Canonical date required")
    if set(m.get("accounts",{}))!=set(ROLES):raise ValueError("All four synthetic roles required")
    seen=set()
    for role in ROLES:
        row=m["accounts"][role];uid=canonical_uuid(row["id"])
        if uid in seen or not re.fullmatch(r"qa-pro-[a-z0-9-]{8,80}@example\.invalid",row["email"]):raise ValueError("Distinct synthetic accounts required")
        seen.add(uid)
    if len(set(r["email"] for r in m["accounts"].values()))!=4:raise ValueError("Distinct emails required")
def assure(condition,label):
    if not condition:raise RuntimeError("QA assertion: "+label)
def run_contract(client,m,passwords,report=print):
    validate(m)
    if set(passwords)!=set(ROLES) or any(not isinstance(v,str) or len(v)<12 for v in passwords.values()):raise ValueError("Four test passwords required via protected input")
    b,l,o,d=(m[k] for k in ("brand","local","other_brand","day"))
    expected={"owner":("owner",{b,l}),"manager":("general_manager",{b,l}),"local":("local_admin",{l}),"outsider":(None,set())}
    def args(brand=b,local=None,export=False):
        return dict(p_brand=brand,p_from=d,p_to=d,p_local=local,p_export=export)
    for role in ROLES:
        row=m["accounts"][role];token=client.signin(row["email"],passwords[role],row["id"])
        try:
            scope=client.rpc("pro_scope",{},token)
            want,locs=expected[role]
            assure(isinstance(scope,list) and len(scope)==len(locs) and {s["local_id"] for s in scope}==locs and all(s["brand_id"]==b and s["role_name"]==want for s in scope),role+" exact scope")
            client.rpc("pro_dashboard",args(brand=o),token,deny=True)
            if role=="outsider":
                client.rpc("pro_dashboard",args(),token,deny=True)
            else:
                restricted=l if role=="local" else None
                result=client.rpc("pro_dashboard",args(local=restricted),token)
                assure(isinstance(result,dict) and len(result["locations"])==len(locs) and {x["id"] for x in result["locations"]}==locs,role+" report scope")
                finance=(role=="owner")
                assure(result.get("finance") is finance,role+" finance")
                def all_keys(node):
                    if isinstance(node,dict):
                        return set(node)|set().union(*(all_keys(v) for v in node.values()))
                    if isinstance(node,list):return set().union(*(all_keys(v) for v in node))
                    return set()
                keys=all_keys(result)
                assure(not (keys & {"client_email","client_name","whatsapp","phone"}),role+" PII projection")
                if not finance:assure(not(keys & {"value","previous_value"}),role+" no amounts")
                if role=="manager":client.rpc("pro_dashboard",args(export=True),token,deny=True)
                else:
                    exported=client.rpc("pro_dashboard",args(local=restricted,export=True),token)
                    assure(exported.get("finance") is finance and {x["id"] for x in exported["locations"]}==locs,role+" export scope")
                if role=="local":client.rpc("pro_dashboard",args(local=b),token,deny=True)
        finally:client.signout(token)
        report(role+": synthetic JWT scope and authorization PASS")
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("manifest",type=Path);a=parser.parse_args()
    manifest=json.loads(a.manifest.read_text())
    passwords={r:os.environ.get("PRO_QA_"+r.upper()+"_PASSWORD","") for r in ROLES}
    run_contract(QAClient(os.environ.get("QA_SUPABASE_PUBLISHABLE_KEY")),manifest,passwords)
if __name__=="__main__":main()
