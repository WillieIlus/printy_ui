"""Tiny API client for batch-2 verification (local Django :8000)."""
import json, urllib.request, urllib.error, os, sys
BASE = "http://127.0.0.1:8000/api"
ACC = {"buyer": ("wanjiku.qa@example.com", "Wanjiku#2026"), "manager": ("otieno.mgr.qa@example.com", "Otieno#2026"), "printer": ("kamau.print.qa@example.com", "Kamau#2026x")}
_tok = {}
def call(method, path, body=None, who=None, raw=False):
    url = path if path.startswith("http") else BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"content-type": "application/json"})
    if who: req.add_header("Authorization", "Bearer " + token(who))
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            txt = r.read().decode(); code = r.status
    except urllib.error.HTTPError as e:
        txt = e.read().decode(); code = e.code
    try: out = json.loads(txt)
    except Exception: out = txt[:300]
    return code, out
def token(who):
    if who not in _tok:
        c, d = call("POST", "/auth/login/", {"email": ACC[who][0], "password": ACC[who][1]})
        _tok[who] = d.get("access") or d["tokens"]["access"]
    return _tok[who]
def callback(checkout_id, code, amount=None, receipt="QA" ):
    item = {"CallbackMetadata": {"Item": [{"Name": "Amount", "Value": float(amount)}, {"Name": "MpesaReceiptNumber", "Value": receipt}, {"Name": "PhoneNumber", "Value": 254712345678}]}} if code == 0 else {}
    body = {"Body": {"stkCallback": {"MerchantRequestID": "m-" + checkout_id, "CheckoutRequestID": checkout_id, "ResultCode": code, "ResultDesc": {0: "The service request is processed successfully.", 1032: "Request cancelled by user", 2001: "The initiator information is invalid.", 1037: "DS timeout user cannot be reached"}.get(code, "failed"), **item}}}
    return call("POST", "/payments/mpesa-callback/", body)
