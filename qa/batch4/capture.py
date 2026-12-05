#!/usr/bin/env python3
"""Batch 4 screenshot walk.

Runs walk.mjs (Playwright + @sparticuz/chromium) against the local dev server
(BASE, default http://127.0.0.1:3010) and Django API, signed in as the QA
buyer, manager and printer. It saves qa/screenshots/batch4/<PREFIX>-*.png at
1440 and 390 px, and writes <PREFIX>-report.json with overflow, console
errors, status/owner/code text and the BUG-008 reload check.

  python3 qa/batch4/capture.py before   # with app/ at eba7df0
  python3 qa/batch4/capture.py after

Needs playwright-core and @sparticuz/chromium installed where h.mjs runs
(the QA machine used /home/user/qa/node_modules).
"""
import os
import subprocess
import sys

here = os.path.dirname(os.path.abspath(__file__))
prefix = sys.argv[1] if len(sys.argv) > 1 else "after"
env = {**os.environ, "PREFIX": prefix}
sys.exit(subprocess.call(["node", os.path.join(here, "walk.mjs")], env=env, cwd=here))
