import unittest,uuid
from pro_live_roles import ROLES,run_contract,validate

def fixture():
    ids=[str(uuid.uuid4()) for _ in range(7)]
    return {"project_ref":"rtvtfhdwfemyjfqjpnrm","synthetic_only":True,"brand":ids[0],"local":ids[1],"other_brand":ids[2],
      "day":"2026-12-26","accounts":{r:{"id":ids[i+3],"email":"qa-pro-"+r+"-fixture@example.invalid"} for i,r in enumerate(ROLES)}}

class FakeClient:
    def __init__(self,m,leak=False):self.m=m;self.leak=leak;self.logouts=[];self.denials=[]
    def signin(self,email,password,uid):
        return next(r for r,v in self.m["accounts"].items() if v["email"]==email and v["id"]==uid)
    def rpc(self,name,args,role,deny=False):
        b,l,o=(self.m[k] for k in ("brand","local","other_brand"))
        locs=[] if role=="outsider" else [l] if role=="local" else [b,l]
        if name=="pro_scope":
            role_name={"owner":"owner","manager":"general_manager","local":"local_admin","outsider":None}[role]
            return [{"brand_id":b,"local_id":i,"role_name":role_name} for i in locs]
        forbidden=args["p_brand"]==o or role=="outsider" or (role=="manager" and args["p_export"]) or (role=="local" and args["p_local"]==b)
        if forbidden!=deny:raise AssertionError("Incorrect expected denial")
        if deny:self.denials.append(role);return None
        result={"finance":role=="owner","locations":[{"id":i} for i in locs]}
        if self.leak and role=="manager":result["locations"][0]["value"]=5
        return result
    def signout(self,role):self.logouts.append(role)
class ContractTest(unittest.TestCase):
    def test_role_contract(self):
        m=fixture();c=FakeClient(m);run_contract(c,m,{r:"synthetic-pass" for r in ROLES},report=lambda _:None)
        self.assertEqual(c.logouts,list(ROLES));self.assertEqual(len(c.denials),7)
    def test_reject_wrong_manifest(self):
        m=fixture();m["project_ref"]="akykvhposjgtfuferewp"
        with self.assertRaises(ValueError):validate(m)
        m=fixture();m["accounts"]["owner"]["email"]="real@example.com"
        with self.assertRaises(ValueError):validate(m)
    def test_financial_leak_fails_and_logs_out(self):
        m=fixture();c=FakeClient(m,leak=True)
        with self.assertRaises(RuntimeError):run_contract(c,m,{r:"synthetic-pass" for r in ROLES},report=lambda _:None)
        self.assertEqual(c.logouts,["owner","manager"])
if __name__=="__main__":unittest.main()
