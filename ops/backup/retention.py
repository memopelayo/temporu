"""Pure calendar-based DB backup retention preview. Never deletes or uploads."""
from datetime import date, timedelta

def preview(generations, today):
    """Rows: id, local_day (YYYY-MM-DD Puebla), both_verified, protected.
    Each retained bucket uses its newest verified generation. Weekly buckets are
    completed Mon-Sun weeks; monthly are completed months. No expired action.
    Missing periods are reported; any incomplete or failed record blocks cleanup.
    """
    if not isinstance(today,date): raise ValueError("today must be a date")
    rows = {}
    for row in generations:
        uid = row["id"]
        d = date.fromisoformat(row["local_day"])
        if uid in rows or d>today: raise ValueError("Duplicate ID or future day")
        rows[uid] = dict(row, day=d)
    verified=sorted((r for r in rows.values() if r["both_verified"] is True),key=lambda r:(r["day"],r["id"]),reverse=True)
    selected={}
    gaps=[]
    def pick(label, predicate):
        r=next((r for r in verified if predicate(r["day"])),None)
        if r is None: gaps.append(label)
        else: selected.setdefault(r["id"],[]).append(label)
    for i in range(7):
        d=today-timedelta(days=i)
        pick("daily:"+str(d),lambda x,d=d:x==d)
    monday=today-timedelta(days=today.weekday())
    for i in range(1,5):
        start=monday-timedelta(weeks=i); end=start+timedelta(days=6)
        pick("weekly:"+str(end),lambda x,s=start,e=end:s<=x<=e)
    end=today.replace(day=1)-timedelta(days=1)
    for _ in range(2):
        start=end.replace(day=1)
        pick("monthly:"+start.strftime("%Y-%m"),lambda x,s=start,e=end:s<=x<=e)
        end=start-timedelta(days=1)
    for uid,r in rows.items():
        if r.get("protected",False) or r["both_verified"] is not True:
            selected.setdefault(uid,[]).append("protected_or_unverified")
    candidates=sorted(set(rows)-set(selected))
    # This is only a list for review, not authorization to erase. No candidates
    # while a scheduled period is missing or any generation not fully verified.
    if gaps or any(r["both_verified"] is not True for r in rows.values()):
        candidates=[]
    return {"retained":selected,"missing_periods":gaps,"review_only_candidates":candidates}
