"""Writes the pictures' HTML from one sidebar, so the screens agree. Run: python3 build.py"""
import pathlib
H=pathlib.Path(__file__).parent
def page(body,title="brake-controller — Visual Studio Code",wb="wb: 2 need you · #42 answer · #44 accept"):
    return f'<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="kit.css"></head><body><div class="title">{title}</div><div class="act"><i>&#128196;</i><i>&#9095;</i><i class="on">&#128737;</i></div>{body}<div class="status"><span>&#9095; main</span><span class="y">{wb}</span><span>2 sessions running</span><span style="margin-left:auto">&#128737; a1b2c3d pinned</span></div></body></html>'
JOBS=[("Implement BRK-12: debounce over 3 samples","requirements/brake.md:42–43","o","not classed"),
      ("Fix: a stuck sensor is not flagged","src/brake/sensor.c:120–134","c","classed"),
      ("Refactor can_send()","src/can/tx.c:88–97","o","not classed")]
CHIPS=[("Needs you",2,"#e5a33a"),("Running",2,"#4ec169"),("Not started",1,"#9d9d9d"),("Waiting for a resource",1,"#58a6ff"),("Not read",1,"#f05454")]
def side(checked=(), jobs=JOBS, plan_row=False, full=False, sel=None):
    """The one sidebar. full=True adds the chips and the filter and the four rows of Agents' move, as main.png and trust.png show them."""
    s='<div class="side"><h1><span>WATCHBILL</span><span style="letter-spacing:8px">+ &#8635; &#9881;</span></h1>'
    if full:
        s+='<div class="chips">'+''.join(f'<span class="pill"><i style="background:{c}"></i>{t} <b>{n}</b></span>' for t,n,c in CHIPS)+'</div>'
        s+='<div class="filt"><span class="inp2">Filter by number, title or branch</span><span class="btn">What\'s blocking?</span></div>'
    s+=f'<div class="sec jobs"><span>&#8964; JOBS NOT PLANNED</span><span class="n">{len(jobs)}</span></div>'
    for i,(t,src,l,ln) in enumerate(jobs):
        on=i in checked
        s+=f'<div class="row"><span class="box{" on" if on else ""}">{"&#10003;" if on else ""}</span><div class="t"><b>{t}</b><div class="s"><span class="mono" style="font-size:11px">{src}</span><span class="lvl {l}">{ln}</span></div></div><span class="ico">&#9998;</span><span class="ico">&#10005;</span></div>'
    if jobs:
        n=len(checked)
        s+=f'<div style="padding:6px 16px 10px;display:flex;gap:8px"><span class="btn{" p" if n else ""}">Create plan from {n} selected…</span><span class="btn">Add to plan &#9662;</span></div>'
    if full:
        s+='<div class="sec you"><span>&#8964; YOUR MOVE</span><span class="n">2</span></div>'
        s+='<div class="row yr sel"><span class="arr">&#9660;</span><span class="chip y">BQ</span><div class="t"><b>#42 Debounce the brake pressure sensor input</b><div class="s"><span class="chip y">Answer 1 question</span> for 3h</div></div></div>'
        s+='<div class="row yr"><span class="arr">&#9654;</span><span class="chip y">PP</span><div class="t"><b>#44 A CAN timeout raises a fault code</b><div class="s"><span class="chip y">Accept the plan</span> for 25m</div></div></div>'
        s+='<div class="sec agents"><span>&#8964; AGENTS\' MOVE</span><span class="n">4</span></div>'
        for l,t,d,m in [("C","#39 Kick the watchdog from the idle task","coder round 1 running",34/50),("T","#47 Unit tests for the ring buffer","tester round 1 running",12/20)]:
            s+=f'<div class="row"><span class="arr">&#9654;</span><span class="chip g">{l}</span><div class="t"><b>{t}</b><div class="s">{d}</div><div class="meter"><i style="width:{m*100:.0f}%"></i><em>{"34m/50m" if l=="C" else "12m/20m"}</em></div></div></div>'
        s+='<div class="row"><span class="arr">&#9654;</span><span class="chip g">C</span><div class="t"><b>#51 Log the CAN bus errors to flash</b><div class="s"><span class="chip" style="background:#12304d;color:#7fb8f0">Waits for ollama-nuc &middot; next</span> for 9m</div></div></div>'
        s+='<div class="row"><span class="arr">&#9654;</span><span class="chip g">R</span><div class="t"><b>#36 Bootloader CRC over the whole image</b><div class="s"><span class="chip" style="background:#2b2b2b;color:#cccccc">Agents\' turn &middot; fixer not started</span> for 2h</div></div><span class="btn go">&#9654;</span></div>'
        s+='<div class="sec notread"><span>&#8964; NOT READ</span><span class="n">1</span></div>'
        s+='<div class="row"><span class="arr">&#9654;</span><span class="chip" style="border:1px solid #f05454;color:#f05454">**</span><div class="t"><b>#31 Flash wear levelling</b><div class="s"><span class="chip" style="background:#3a1a1a;color:#f08a8a">Not read: an unsigned commit</span></div></div></div></div>'
        return s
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

# 4. The page of a job: Overview (main.png) and Trust (trust.png), with Jobs not planned at the top of the sidebar
def jobpage(tab, inner):
    h=f'<div class="main"><div class="tabs"><div class="on">&#128737; #42 Debounce the brake</div><div>debounce.c</div></div><div class="page" style="padding-top:20px">'
    h+='<div class="jh"><div><h2>#42 Debounce the brake pressure sensor input</h2><div class="sub"><span class="mono">&#9095; issue-42-debounce</span> &nbsp; change #57 &middot; 0 not pushed</div></div><span class="chip y" style="padding:3px 10px;font-size:12.5px">Your move</span></div>'
    h+=f'<div class="jtabs"><div class="{"on" if tab=="o" else ""}">Overview</div><div class="{"on" if tab=="t" else ""}">Trust</div></div>'
    return h+inner+'</div></div>'
JOBS2=JOBS
def stage(n,name,sub,state):
    c={"done":'<div class="c done">&#10003;</div>',"on":f'<div class="c">{n}</div>',"no":f'<div class="c no">{n}</div>'}[state]
    return f'<div class="stg{" on" if state=="on" else ""}">{c}{name}<small>{sub}</small></div>'
def stageline(*stg):
    out=''
    for i,x in enumerate(stg):
        out+=x
        if i<len(stg)-1: out+=f'<div class="ln2{" no" if i>=4 else ""}"></div>'
    return out
ov='<div class="wait"><div><div class="k">WAITING ON YOU &middot; for 3h</div><div style="color:#e6e6e6;font-weight:600;margin-top:4px">Review round 1 asks review.q1</div><div class="sub" style="margin-top:2px">Is a 5 ms window enough at the lowest sample rate (100 Hz)?</div></div><span class="btn y" style="padding:8px 18px;font-size:13px">Answer...</span></div>'
ov+='<div class="card"><div class="stages">'+stageline(stage(1,"planned","1 round","done"),stage(2,"accepted","signed","done"),stage(3,"tested","1 round","done"),stage(4,"coded","2 rounds","done"),stage(5,"reviewed","1 round","on"),stage(6,"fixed","&mdash;","no"))+'</div>'
ov+='<div style="padding:4px 20px 0"><div style="color:#e6e6e6;padding:8px 0;border-top:1px solid #2d2d2d"><b>Reviewed &middot; review</b> <span class="note">&nbsp;1 round that counts, from the stamps on the job\'s ref</span></div>'
ov+='<div style="border:1px solid #333;border-radius:6px;margin-bottom:8px"><div style="display:flex;gap:16px;align-items:center;padding:10px 16px;color:#e6e6e6">&#9660; reviewer round 1 <span class="tag w" style="margin-left:8px">web</span> <span class="note" style="font-size:12.5px">claude-opus</span><span style="margin-left:40px;color:#cccccc">asked 1 question</span><span style="margin-left:auto" class="mono note">11-27 11:02</span></div>'
ov+='<div class="stamp"><div style="flex:1.2"><div class="sh">THE STAMP</div>'+''.join(f'<div class="kv"><span>{k}</span><span>{v}</span></div>' for k,v in [("model","claude-opus-5-5 &middot; effort high"),("ran","claude-opus-5-5 (the runner\'s model line)"),("runner","claude-opus &middot; web"),("prompt","wb 0.14.0 &middot; revision a1b2c3d &middot; the pinned revision"),("signed by","you &middot; key with start"),("ended","0 after 18m")])+'<div class="sh" style="padding-top:12px">PROMPT PARTS</div><div class="kv mono" style="font-size:11.5px"><span style="width:70px">2e87c7d&hellip;</span><span style="flex:1">.watchbill/revision/roles/reviewer.md</span><span class="chip g">pinned</span></div><div class="kv mono" style="font-size:11.5px"><span style="width:70px">2c87c4a&hellip;</span><span style="flex:1">.watchbill/project/reviewer.md</span><span class="chip g">pinned</span></div></div>'
ov+='<div style="flex:1"><div class="sh">ASKED AND ANSWERED</div><div class="q" style="border-left-color:#e5a33a;color:#e5a33a">Q &middot; Is a 5 ms window enough at the lowest sample rate (100 Hz)?</div><div style="color:#e5a33a;padding:4px 10px">not answered yet</div><div class="sh" style="padding-top:12px">FILES TOUCHED <span style="font-weight:400;letter-spacing:0">&nbsp;from the commits that came back &middot; notes count for nothing</span></div><div class="note" style="font-size:12.5px;padding:4px 0">A review commits nothing.</div><div class="note" style="font-size:12.5px">View: held 14 of 214 paths</div></div></div></div></div></div>'
TERM42='~/src/brake-controller (issue-42-debounce) $ wb status 42\n  typed here by the extension, run as you would run it: in the foreground,\n  in its view in bubblewrap when it starts a session. Ctrl-C reaches it.\n~/src/brake-controller (issue-42-debounce) $ &#9612;'
def jobshell(tab,inner,label="wb &middot; issue-42-debounce"):
    b=side(full=True)+jobpage(tab,inner)+term(TERM42,label)
    return page(b).replace('<span>&#9095; main</span>','<span>&#9095; issue-42-debounce</span>')
# the three jobs not planned, none picked
(H/'main.html').write_text(jobshell("o",ov))
TR=[("50cdfb2","plan add","the plan taken in","you","accept"),("aa35841","stamp","planner round 1","you","start"),("557cf15","acceptance","the plan accepted","you","accept"),("724ec66","stamp","tester round 1","you","start"),("4e31edd","questions","tester.q1","you","start"),("935492a","answers","tester.q1 &gt; tester","you","answer"),("763d36a","stamp","coder round 1","build-server","start"),("cd52452","stamp","coder round 2","build-server","start"),("3d88d3f","stamp","reviewer round 1","you","start"),("d720ad5","questions","review.q1","you","start")]
tr='<div class="card" style="margin-top:16px"><div style="display:flex;align-items:center;padding:14px 16px;gap:12px"><span class="ok2" style="font-size:16px;border:2px solid #4ec169;border-radius:50%;width:22px;height:22px;line-height:18px;text-align:center;display:inline-block">&#10003;</span><b style="color:#e6e6e6">The ref is as wb writes it</b><span class="note" style="font-size:12.5px">10 commits &middot; each signed by a key that .watchbill/signers on main holds with the role it needs</span><span class="btn p" style="margin-left:auto">Verify again</span></div>'
for h,k,w,who,role in TR:
    tr+=f'<div class="line" style="padding:5px 16px"><span style="width:18px"><i class="dot" style="margin:0"></i></span><span class="mono note" style="width:90px">{h}</span><span style="width:120px;color:#e6e6e6;font-weight:600">{k}</span><span style="flex:1;color:#cccccc">{w}</span><span style="width:210px;color:#9d9d9d">{who} &middot; {role}</span><span class="ok3" style="width:90px;text-align:right">&#10003; counts</span></div>'
tr+='<div style="padding:12px 16px 14px;border-top:1px solid #2d2d2d" class="note">wb checks each signature itself, with <span class="mono">ssh-keygen -Y verify</span>, against <span class="mono">.watchbill/signers</span> on the default branch, and the role each kind of commit needs. git alone checks no role. To check the same without wb, make an allowed-signers file from that file (drop the <span class="mono">roles</span> option from each line), then run <span class="mono">ssh-keygen -Y verify</span> on the signature of each commit.</div></div>'
(H/'trust.html').write_text(jobshell("t",tr))

# 5. Settings: one shell for every page
SNAV=[("Setup",""),("Checks",'<span class="f">1 fault</span>'),("Runners",'<span class="n">3</span>'),("Trust",""),("Your settings","")]
def settings(active,inner):
    nav=''.join(f'<div class="{"on" if n==active else ""}"><span>{n}</span>{x}</div>' for n,x in SNAV)
    b=f'<div class="stabs"><div>#42 Debounce sensor input</div><div class="on">&#9881; Watchbill: Settings</div></div><div class="snav">{nav}</div><div class="sbody">{inner}</div>'
    return page(b).replace('<div class="act"><i>&#128196;</i><i>&#9095;</i><i class="on">&#128737;</i></div>','')
# Checks: what wb doctor prints today (0.12.0), in its order, and the one planned check
CK=[("ok","bubblewrap","/usr/bin/bwrap is there"),("ok","user namespaces","bubblewrap makes a sandbox here"),("ok","git","/usr/bin/git"),
 ("fault","tools","jq, called by issue_comments, is on no folder of PATH. Install it, or change the pattern"),
 ("ok","organisation","/etc/watchbill/organisation.yml is there and reads"),
 ("ok","default runner","claude-opus: the program of its start, claude, is on PATH and in what the sandbox holds"),
 ("ok","binds","each bind of claude-opus is there, and none holds a login of the code host"),
 ("ok","hooks","no hook of the runner's settings needs a program the sandbox lacks"),
 ("ok","reach","api.anthropic.com:443, reached through wb's proxy"),
 ("warning","needs","sh tools/needs watchbill.yml ended with 1. needs is for the team's own language and may refuse this file"),
 ("ok","ports","22 (sshd) and 631 (cupsd) listen; a session in a view has a network of its own and does not reach them")]
ck='<div style="display:flex;justify-content:space-between"><div><h2>Checks</h2><div class="sub">What <span class="mono">wb doctor</span> finds. Run again when the repository or this machine changes.</div></div><span class="btn p" style="align-self:flex-start;padding:7px 14px">Run wb doctor</span></div>'
ck+='<div style="margin-top:16px"><span class="cnt o">9 ok</span><span class="cnt w">1 warning</span><span class="cnt f">1 fault</span></div>'
ck+='<div style="background:#252526;border:1px solid #333;border-radius:6px;margin-top:16px;overflow:hidden">'
for st,n,m in CK:
    ck+=f'<div class="ck {st}"><span class="s">{st}</span><span class="n">{n}</span><span class="m">{m}</span></div>'
ck+='<div class="ck planned"><span class="s">planned</span><span class="n">local runner</span><span class="m">goose-local (uses gpu-local, reaches 127.0.0.1:11434) <span class="plan-tag">planned: fa1k3n/watchbill#390</span></span></div></div>'
ck+='<div class="note" style="margin-top:12px">One line to a check, in the order <span class="mono">wb doctor</span> prints them. The dimmed line is a check that is planned, and is not counted.</div>'
(H/'settings-checks.html').write_text(settings("Checks",ck))
# Runners: what wb doctor lists, from the organisation's file
RN=[("goose-local",'<span class="blue">your runner</span>',"l","ollama &middot; qwen3-8b","127.0.0.1:11434<span class=\"note\" style=\"display:block\">this machine only</span>",["coder","fixer"]),
    ("claude-opus",'<span class="blue" style="color:#9d9d9d">default</span>',"w","claude-opus-5-5","api.anthropic.com:443",["planner","reviewer"]),
    ("claude-sonnet","","w","claude-sonnet-5-5","api.anthropic.com:443",["tester"])]
rn='<h2>Runners</h2><div class="sub">The runners <span class="mono">wb doctor</span> lists. Read only: a runner is changed in the organisation\'s file, <span class="mono">/etc/watchbill/organisation.yml</span>, which the organisation lays out on each machine by its own means.</div>'
rn+='<table class="t2"><tr><th>RUNNER</th><th>WHERE</th><th>MODEL</th><th>REACHES</th><th>ROLES</th></tr>'
for n,x,w,m,r,roles in RN:
    rn+=f'<tr><td><b>{n}</b>{x}</td><td><span class="tag {w}">{"local" if w=="l" else "web"}</span></td><td class="mono">{m}</td><td class="note" style="font-size:12.5px;color:#cccccc">{r}</td><td>{"".join(f"<span class=role>{q}</span>" for q in roles)}</td></tr>'
rn+='</table><div class="note" style="margin-top:12px">Where: local where every resource a runner uses is local and every endpoint it reaches is on this machine, otherwise web (fa1k3n/watchbill#389). Roles: what the rule table gives each runner. A role it gives none runs on the most restrictive: a local runner, and no reach beyond this machine.</div>'
(H/'settings-runners.html').write_text(settings("Runners",rn))
# Trust: the pinned revision, and how to check it without wb
st='<h2>Trust</h2><div class="sub">What the agents are told. wb decides; this page shows what it says.</div>'
st+='<div style="display:flex;gap:16px;margin-top:16px"><div class="cardw" style="flex:1"><h3>THE PINNED REVISION</h3><div style="color:#fff;font-weight:600;font-size:14px;margin-bottom:10px">0.14.0 &middot; a1b2c3d4e5f6&hellip;</div><div class="ok3" style="padding:3px 0">&#10003; <span style="margin-left:8px;color:#9fdca8">Every file under .watchbill/revision/ matches its manifest</span></div><div class="ok3" style="padding:3px 0 12px">&#10003; <span style="margin-left:8px;color:#9fdca8">The installed wb, 0.14.0 from the RPM, is that revision</span></div><span class="btn p">wb check</span> <span class="btn">Compare with another revision...</span></div>'
st+='<div class="cardw" style="flex:1"><h3>CHECK IT WITHOUT WB</h3><div class="note" style="font-size:12.5px">The files of the revision hold against their manifest with sha256sum:</div><div class="codeblk mono">cd .watchbill &amp;&amp; sha256sum -c revision.sha256</div><div class="note" style="font-size:12.5px;margin-top:10px">The signatures are checked by wb, with the role each needs. Without it, make an allowed-signers file from <span class="mono">.watchbill/signers</span> (drop the <span class="mono">roles</span> option) and run <span class="mono">ssh-keygen -Y verify</span> on each signature. git alone checks no role.</div></div></div>'
(H/'settings-trust.html').write_text(settings("Trust",st))

print("written")
