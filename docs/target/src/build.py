"""Writes the pictures' HTML from one sidebar, so the screens agree. Run: python3 build.py"""
import pathlib
H=pathlib.Path(__file__).parent
def page(body,title="brake-controller — Visual Studio Code",wb="wb: 2 need you · #42 answer · #44 accept"):
    return f'<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="kit.css"></head><body><div class="title">{title}</div><div class="act"><i>&#128196;</i><i>&#9095;</i><i class="on">&#128737;</i></div>{body}<div class="status"><span>&#9095; main</span><span class="y">{wb}</span><span>2 sessions running</span><span style="margin-left:auto">&#128737; a1b2c3d pinned</span></div></body></html>'
JOBS=[("Implement BRK-12: debounce over 3 samples","requirements/brake.md:42–43","o","not classed"),
      ("Fix: a stuck sensor is not flagged","src/brake/sensor.c:120–134","c","classed"),
      ("Refactor can_send()","src/can/tx.c:88–97","o","not classed")]
def side(checked=(), jobs=JOBS, plan_row=False):
    s='<div class="side"><h1><span>WATCHBILL</span><span style="letter-spacing:8px">+ &#8635; &#9881;</span></h1>'
    s+=f'<div class="sec jobs"><span>&#8964; JOBS NOT PLANNED</span><span class="n">{len(jobs)}</span></div>'
    for i,(t,src,l,ln) in enumerate(jobs):
        on=i in checked
        s+=f'<div class="row"><span class="box{" on" if on else ""}">{"&#10003;" if on else ""}</span><div class="t"><b>{t}</b><div class="s"><span class="mono" style="font-size:11px">{src}</span><span class="lvl {l}">{ln}</span></div></div><span class="ico">&#9998;</span><span class="ico">&#10005;</span></div>'
    if jobs:
        n=len(checked)
        s+=f'<div style="padding:6px 16px 10px;display:flex;gap:8px"><span class="btn{" p" if n else ""}">Create plan from {n} selected…</span><span class="btn">Add to plan &#9662;</span></div>'
    s+='<div class="sec you"><span>&#8964; YOUR MOVE</span><span class="n">2</span></div>'
    s+='<div class="row"><span class="chip y">BQ</span><div class="t"><b>#42 Debounce the brake pressure sensor input</b><div class="s"><span class="chip y">Answer 1 question</span> for 3h</div></div></div>'
    if plan_row:
        s+='<div class="row sel"><span class="chip y">PP</span><div class="t"><b>brake-sensor · 2 jobs</b><div class="s"><span class="chip y">Accept the plan</span> 1 conflict · for 4m</div></div></div>'
    else:
        s+='<div class="row"><span class="chip y">PP</span><div class="t"><b>#44 A CAN timeout raises a fault code</b><div class="s"><span class="chip y">Accept the plan</span> for 25m</div></div></div>'
    s+='<div class="sec agents"><span>&#8964; AGENTS\' MOVE</span><span class="n">2</span></div>'
    s+='<div class="row"><span class="chip g">C</span><div class="t"><b>#39 Kick the watchdog from the idle task</b><div class="s">coder round 1 running · 34m/50m</div></div></div>'
    s+='<div class="row"><span class="chip g">T</span><div class="t"><b>#47 Unit tests for the ring buffer</b><div class="s">tester round 1 running · 12m/20m</div></div></div>'
    s+='<div class="sec notread"><span>&#8964; NOT READ</span><span class="n">1</span></div>'
    s+='<div class="row"><span class="chip" style="border:1px solid #f05454;color:#f05454">**</span><div class="t"><b>#31 Flash wear levelling</b><div class="s" style="color:#f05454">Not read: an unsigned commit</div></div></div></div>'
    return s
def term(lines,label="wb"):
    return f'<div class="panel"><div class="ph"><span>PROBLEMS</span><span>OUTPUT</span><span class="on">TERMINAL</span><span style="margin-left:auto">{label}</span></div><pre class="mono">{lines}</pre></div>'
REQ=["# Brake pressure","","Requirements of the brake pressure input. Each row is one","requirement, and its ID names it in tests and commits.","",
 "| ID     | Requirement                                              |","|--------|----------------------------------------------------------|",
 "| BRK-10 | The pressure is read every 10 ms.                        |","| BRK-11 | A reading outside 0–250 bar raises SENSOR_RANGE.         |",
 "| BRK-12 | A reading counts only when 3 samples in a row agree,     |","|        | within 2 bar, at every sample rate down to 100 Hz.       |",
 "| BRK-13 | A reading that does not change for 500 ms raises         |","|        | SENSOR_STUCK.                                            |","",
 "## Fault codes","","SENSOR_RANGE and SENSOR_STUCK are logged to flash (#51) and","sent on the CAN bus within one cycle."]
def editor(lines,first,hl):
    out='<div class="ed">'
    for i,l in enumerate(lines):
        n=first+i
        out+=f'<div class="{"hl" if n in hl else ""}"><span class="ln">{n}</span>{l.replace("<","&lt;")}</div>'
    return out+'</div>'
# 1. Send to wb
b=side()
b+='<div class="main"><div class="tabs"><div class="on">brake.md</div><div>sensor.c</div></div>'+editor(REQ,33,{42,43})+'</div>'
b+=term('~/src/brake-controller (main) $ &#9612;',"wb")
b+='''<div class="dlg" style="left:640px;top:120px;width:640px;padding:18px 20px">
<div style="font-size:14px;color:#e6e6e6;font-weight:600">Send to wb</div>
<div class="note" style="margin-top:10px">What should be done?</div>
<div class="inp" style="margin-top:4px">Implement<span style="float:right;color:#9d9d9d">&#9662; Implement · Fix · Refactor · your own words</span></div>
<div class="note" style="margin-top:12px">From <span class="mono">requirements/brake.md</span>, lines 42–43, commit <span class="mono">1a2b3c4</span> · requirement <b style="color:#e6e6e6">BRK-12</b></div>
<div class="q mono" style="margin-top:6px;line-height:18px">| BRK-12 | A reading counts only when 3 samples in a row agree,<br>|        | within 2 bar, at every sample rate down to 100 Hz.</div>
<div class="note" style="margin-top:12px">Level: <span class="lvl o" style="margin:0">not classed</span> <code class="mono">requirements/</code> is not classed. <code class="mono">wb</code> decides the level when it takes the job in.</div>
<div class="note" style="margin-top:12px">Types in the terminal:</div>
<div class="mono" style="margin-top:4px;background:#181818;border:1px solid #333;border-radius:3px;padding:8px;color:#e6e6e6;line-height:18px">wb add -m 'Implement BRK-12: debounce over 3 samples' \\<br>&nbsp;&nbsp;--source requirements/brake.md:42-43@1a2b3c4</div>
<div style="margin-top:14px;text-align:right"><span class="btn">Cancel</span> <span class="btn p">Add job</span></div></div>'''
(H/'send.html').write_text(page(b))
# 2. Jobs not planned, a plan made of the jobs picked
b=side(checked=(0,1))
SEN=["/* Brake pressure sensor: sampling and faults. */","","static uint8_t same_count;","static uint16_t last_bar;","static uint32_t unchanged_ms;","",
 "void sensor_sample(uint16_t bar, uint32_t dt_ms)","{","    if (bar > 250u) {","        fault_raise(SENSOR_RANGE);","        return;","    }",
 "    if (bar == last_bar) {","        unchanged_ms += dt_ms;   /* never compared with 500 */","    } else {","        unchanged_ms = 0u;","    }","    last_bar = bar;","}"]
b+='<div class="main"><div class="tabs"><div>brake.md</div><div class="on">sensor.c</div></div>'+editor(SEN,116,set())+'</div>'
b+=term("~/src/brake-controller (main) $ wb add -m 'Implement BRK-12: debounce over 3 samples' --source requirements/brake.md:42-43@1a2b3c4\nadded job 3f9a1c2b7e01 (not classed)\n~/src/brake-controller (main) $ wb add -m 'Fix: a stuck sensor is not flagged' --source src/brake/sensor.c:120-134@1a2b3c4\nadded job 8d02e6aa41f3 (classed: src/brake is classed)\n~/src/brake-controller (main) $ &#9612;")
b+='''<div class="dlg" style="left:600px;top:44px;width:620px;padding:10px">
<div class="inp">brake-sensor</div>
<div class="note" style="padding:8px 4px 2px">Name the plan, or leave it empty to name it by its hash. Enter makes it.</div>
<div class="note" style="padding:2px 4px">2 jobs: Implement BRK-12 · Fix: a stuck sensor is not flagged</div>
<div class="note" style="padding:2px 4px">The plan is classed, as its classed job is: its planner runs on a local runner.</div>
<div class="mono" style="margin:6px 4px 2px;color:#e6e6e6">wb plan 3f9a1c2b7e01 8d02e6aa41f3 -b brake-sensor</div></div>'''
(H/'jobs.html').write_text(page(b))
# 3. A plan before acceptance
b=side(jobs=JOBS[2:],plan_row=True)
def ln(k,v,x=True,extra=""):
    return f'<div class="line"><span class="k">{k}</span><span class="v">{v}</span>{extra}<span class="x">{"&#10005;" if x else ""}</span></div>'
b+='''<div class="main"><div class="tabs"><div class="on">&#128737; Plan brake-sensor</div><div>sensor.c</div></div><div class="page" style="padding-bottom:0">
<div style="display:flex;justify-content:space-between"><h2>Plan brake-sensor</h2><span class="chip y" style="padding:3px 10px;font-size:12.5px">Your move</span></div>
<div class="sub">written by the planner, round 1 · not accepted · classed · <span style="color:#e5a33a">1 conflict</span></div>
<div class="card"><h3>JOBS · &#10005; takes one out (wb rm), and the planner runs again</h3>'''
b+=ln("3f9a1c2b7e01",'Implement BRK-12: debounce over 3 samples <span class="mono note">requirements/brake.md:42–43</span>')
b+=ln("8d02e6aa41f3",'Fix: a stuck sensor is not flagged <span class="mono note">src/brake/sensor.c:120–134</span> <span class="lvl c">classed</span>')
b+='</div><div class="card"><h3>THE PLAN\'S FILE · &#10005; takes one row out (wb plan edit --drop)</h3>'
b+=ln("Requirement","BRK-12 A reading counts only when 3 samples in a row agree, within 2 bar")
b+=ln("Requirement",'BRK-13 A reading that does not change for 500 ms raises SENSOR_STUCK')
b+=ln("Requirement",'BRK-14 SENSOR_STUCK clears after 3 samples that differ <span class="chip" style="background:#2b2b2b;color:#9d9d9d">added by the planner</span>')
b+=ln("Test","a reading counts after 3 agreeing samples, at 100 Hz and 1 kHz")
b+=ln("Test",'<span style="color:#e5a33a">conflict, line 30:</span> the stuck time is measured from the last change <i>or</i> from the first equal sample',extra='<span class="btn" style="margin-right:8px">Resolve</span>')
b+=ln("Changes",'<span class="mono">src/brake/sensor.c</span> · <span class="mono">src/brake/sensor.h</span>')
b+=ln("Reads",'<span class="mono">requirements/brake.md</span>')
b+='''</div><div style="margin-top:14px;display:flex;gap:8px"><span class="btn">Edit the plan</span><span class="btn">Check (accept -n)</span><span class="btn" style="opacity:.45">Accept</span><span class="note" style="align-self:center;margin-left:8px">Accept waits until the check holds.</span></div></div></div>'''
b+=term("~/src/brake-controller (main) $ wb plan accept brake-sensor -n\nwould refuse: 1 conflict remains, line 30\nok: needs (make test) finds what the lists name\nok: classed: src/brake/sensor.c runs on a local runner (goose-local)\nok: signer: you, with the role accept\n~/src/brake-controller (main) $ &#9612;")
(H/'plan.html').write_text(page(b,wb='wb: 2 need you · #42 answer · brake-sensor accept'))
print("written")
