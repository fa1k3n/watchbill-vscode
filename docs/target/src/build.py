"""Writes the pictures' HTML from one sidebar, so the screens agree. Run: python3 build.py"""
import pathlib
H=pathlib.Path(__file__).parent
# The counts of the strip of pills, as status-bar items beside the branch (#61): each a count of `wb status --format json`.
# They take the place of the "wb: ..." item and of "2 sessions running". Each is one item, VS Code's codicon and the text;
# Needs you is tinted amber and Not read red as a whole, only when they count one or more (2026-12-03, after 8f7e7db).
def cicon(body):
    return f'<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">{body}</svg>'
CODICON={
 "person":cicon('<circle cx="8" cy="5" r="2.6"/><path d="M3.2 14c0-2.7 2.1-4.6 4.8-4.6s4.8 1.9 4.8 4.6"/>'),
 "sync":cicon('<path d="M12.7 8a4.7 4.7 0 0 1-8.2 3.1"/><path d="M3.3 8a4.7 4.7 0 0 1 8.2-3.1"/><path d="M11.8 2.6v2.4H9.4"/><path d="M4.2 13.4V11h2.4"/>'),
 "circle-outline":cicon('<circle cx="8" cy="8" r="5.5"/>'),
 "error":cicon('<circle cx="8" cy="8" r="5.8"/><path d="M5.9 5.9l4.2 4.2M10.1 5.9l-4.2 4.2"/>'),
 "check":cicon('<path d="M3 8.6l3.2 3.1L13 4.8"/>'),
}
def counts(items):
    """items: (codicon, text, tint or None)."""
    return ''.join(f'<span class="sbi"{f" style=\"color:{c}\"" if c else ""}>{CODICON[i]}{t}</span>' for i,t,c in items)
COUNTS=counts([("person","2 need you","#e5a33a"),("sync","2 running",None),("circle-outline","2 not started",None),("error","1 not read","#f05454")])
PINNED='<span style="margin-left:auto">&#128737; a1b2c3d pinned</span>'
def page(body,title="brake-controller — Visual Studio Code",wb=COUNTS,branch="main",right=PINNED):
    return f'<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="kit.css"></head><body><div class="title">{title}</div><div class="act"><i>&#128196;</i><i>&#9095;</i><i class="on">&#128737;</i></div>{body}<div class="status"><span>&#9095; {branch}</span>{wb}{right}</div></body></html>'
JOBS=[("Implement BRK-12: debounce over 3 samples","requirements/brake.md:42–43","o","not classed"),
      ("Fix: a stuck sensor is not flagged","src/brake/sensor.c:120–134","c","classed"),
      ("Refactor can_send()","src/can/tx.c:88–97","o","not classed")]
# A job's row, as a row of the Extensions view (#61). Every field is a field of a plan's line of `wb status --format json`:
# line 1 its name (`number`, or its first job's name where it is named by its hash) and how long it has waited
# (`running[].since`, else its last round's `time`); line 2 what it waits for, in plain words (`person_move`, `questions`,
# `running[]`, `waits_for`, `not_read`); line 3 its `stage` and `branch`. The icon stands for the state; the letters of
# `wb status -s` are in the fold-out and for screen readers.
def svg(body,c,size=26):
    return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">{body}</svg>'
Y,G,R="#e5a33a","#9d9d9d","#f08a8a"
ICON={
 "answer":svg('<path d="M4 5h16v11H11l-4 4v-4H4z"/><path d="M10 9a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1v.4"/><circle cx="12" cy="14.2" r=".4" fill="'+Y+'"/>',Y),
 "accept":svg('<circle cx="12" cy="12" r="8.5"/><path d="M8 12.2l2.7 2.7L16.2 9.4"/>',Y),
 "running":svg('<path d="M19 12a7 7 0 0 1-12.2 4.7"/><path d="M5 12a7 7 0 0 1 12.2-4.7"/><path d="M17.6 3.8v3.6H14"/><path d="M6.4 20.2v-3.6H10"/>',G),
 "next":svg('<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5v7l5.5-3.5z"/>',G),
 "notread":svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r=".4" fill="'+R+'"/>',R),
}
# VS Code's codicons (16 x 16): the gear of the Extensions view (`settings-gear`), and the fold-out icon (`chevron-down`, `chevron-up`)
GEAR='<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" clip-rule="evenodd" d="M9.1 4.4L8.6 2H7.4l-.5 2.4-.7.3-2-1.3-.9.8 1.3 2-.2.7-2.4.5v1.2l2.4.5.3.8-1.3 2 .8.8 2-1.3.8.3.4 2.3h1.2l.5-2.4.8-.3 2 1.3.8-.8-1.3-2 .3-.8 2.3-.4V7.4l-2.4-.5-.3-.8 1.3-2-.8-.8-2 1.3-.7-.2zM9.4 1l.5 2.4L12 2.1l2 2-1.4 2.1 2.4.4v2.8l-2.4.5L14 12l-2 2-2.1-1.4-.5 2.4H6.6l-.5-2.4L4 13.9l-2-2 1.4-2.1L1 9.4V6.6l2.4-.5L2.1 4l2-2 2.1 1.4.4-2.4h2.8zm.6 7c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zM8 9c.6 0 1-.4 1-1s-.4-1-1-1-1 .4-1 1 .4 1 1 1z"/></svg>'
DOWN='<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" clip-rule="evenodd" d="M7.976 10.072l4.357-4.357.62.618L8.284 11h-.618L3 6.333l.619-.618 4.357 4.357z"/></svg>'
# VS Code's codicon `copy`, beside each job's hash: the button that copies it, always shown (#67, the owner, 2026-12-03)
COPY='<span class="cp"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M3 5V12.73C2.4 12.38 2 11.74 2 11V5C2 2.79 3.79 1 6 1H9C9.74 1 10.38 1.4 10.73 2H6C4.35 2 3 3.35 3 5ZM11 15H6C4.897 15 4 14.103 4 13V5C4 3.897 4.897 3 6 3H11C12.103 3 13 3.897 13 5V13C13 14.103 12.103 15 11 15ZM12 5C12 4.448 11.552 4 11 4H6C5.448 4 5 4.448 5 5V13C5 13.552 5.448 14 6 14H11C11.552 14 12 13.552 12 13V5Z"/></svg></span>'
UP='<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" clip-rule="evenodd" d="M8.024 5.928l-4.357 4.357-.62-.618L7.716 5h.618L13 9.667l-.619.618-4.357-4.357z"/></svg>'
CLOCK=svg('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',"#9d9d9d",13)
def grp(name,n,open=True):
    return f'<div class="grp"><span class="tw">{"&#8964;" if open else "&#8250;"}</span><span>{name}</span><span class="cb">{n}</span></div>'
def xrow(name,icon,l2,age,stage,branch,cls="",act="",gear="",fold=""):
    """fold: the fold-out's HTML. With cls "open" it is in place (folded out by its icon); with "hov" it lies over the rows below."""
    a=(f'<span class="age">{CLOCK}{age}</span>' if age else '')+f'<span class="chev">{UP if "open" in cls else DOWN}</span>'
    st=f'{stage} &middot; ' if stage else ''
    b=f'<span class="act2">{act}</span>' if act else ''
    # The row's tone, the colour of its icon; the guide line of its fold-out is grey (#67, 2026-12-03).
    tone={"answer":" needs","accept":" needs","notread":" unread"}.get(icon,"")
    return (f'<div class="xr {cls}{tone}"><div class="ic">{ICON[icon]}</div><div class="tx"><div class="l1"><b>{name}</b>{a}</div>'
            f'<div class="l2">{l2}</div><div class="l3"><span class="br">{st}&#9095; {branch}</span><span class="end">{b}<span class="gear {gear}">{GEAR}</span></span></div></div>{fold}</div>')
# The rows of the made-up data, by group. Each: name, icon, line 2, waited, stage, branch, the main action of the person.
YOU=[("42-debounce","answer","Needs you: answer 1 question","3h","built","issue-42-debounce","Answer&hellip;"),
     ("44-can-timeout","accept","Needs you: accept the plan","25m","planned","issue-44-can-timeout","Accept")]
AGENTS=[("39-watchdog","running","Running: coder, round 1","34m","tested","issue-39-watchdog",""),
        ("47-ringbuf","running","Running: tester, round 1","12m","accepted","issue-47-ringbuf",""),
        ("51-can-log","next","Next: coder, not started","9m","tested","issue-51-can-log",""),
        ("36-crc","next","Next: fixer, not started","2h","reviewed","issue-36-crc","")]
NOTREAD=[("31-flash-wear","notread","Not read: refs/watchbill/plans/31-flash-wear is not as wb writes it: its commit 9e1f0a2 is a stamp or a marker, and unsigned, and .watchbill/signers of main is there","",None,"issue-31-flash-wear","")]
# The fold-out of a row (#61): every line a field of the plan's line of `wb status --format json`: the letters of
# `wb status -s` (`stage`, `person_move`), the `stage` and `rounds[]` by role, `branch` and `unpushed`, `jobs[]` (name, hash),
# the last of `rounds[]` (role, round, model, time), and the command the row's action types, as a link to a terminal.
FOLD={
 "42-debounce":("BQ","built, waits for your answer",("built","planner 1, tester 1, coder 2, reviewer 1"),"issue-42-debounce","debounce <code>3f9a1c2b7e01</code>"+COPY,("reviewer round 1","claude-opus-5-5","11-27 11:02"),"wb answer 42-debounce --show"),
 "44-can-timeout":("PP","planned, waits for your acceptance",("planned","planner 1"),"issue-44-can-timeout","can-timeout <code>a41f3c07be92</code>"+COPY,("planner round 1","claude-opus-5-5","11-27 10:37"),"wb accept 44-can-timeout"),
}
# A value of parts breaks only between its parts, each a unit that does not break, the dot held to the part before it (#67).
def parts(*ps):
    return ' '.join(f'<span class="p">{x}{"&nbsp;&middot;" if i<len(ps)-1 else ""}</span>' for i,x in enumerate(ps))
# Rounds break only between roles, each comma held to the role before it; a job's name is kept with its hash; the Next
# command breaks only between its words (#67, the review of PR #68).
def commas(text):
    ps=text.split(", ")
    return ' '.join(f'<span class="p">{x}{"," if i<len(ps)-1 else ""}</span>' for i,x in enumerate(ps))
def fold(name,over=False):
    l,why,stg,br,jobs,last,cmd=FOLD[name]
    kv=lambda k,v:f'<div><span class="k">{k}</span><span class="v">{v}</span></div>'
    return (f'<div class="fold{" over" if over else ""}"><div class="hs"><code>{l}</code> <span class="note">&nbsp;{why}</span></div>'
            f'<div class="hs">{kv("Stage",stg[0])}{kv("Rounds",commas(stg[1]))}{kv("Branch",parts("&#9095; "+br,"0 not pushed"))}{kv("Jobs",f'<span class="u">{jobs}</span>')}</div>'
            f'<div class="hs">{kv("Last session",parts(*last))}{kv("Next","<a>"+" ".join(f'<span class="p">{w}</span>' for w in cmd.split(" "))+"</a>")}</div></div>')
def rows(lst,sel=None,hov=None,gear=None,open_=()):
    out=''
    for n,i,l2,a,s,b,act in lst:
        cls=("sel" if n==sel else "hov" if n==hov else "")+(" open" if n in open_ else "")
        f=fold(n) if n in open_ else fold(n,over=True) if n==hov else ""
        out+=xrow(n,i,l2,a,s,b,cls,act,("on" if n==gear else ""),f)
    return out
def side(checked=(), jobs=JOBS, plan_row=False, full=False, sel=None, hov=None, gear=None, jobs_open=True, agents=None, open_=()):
    """The one sidebar. full=True adds the filter and the four rows of Agents' move, as main.png and trust.png show them.
    The counts of the old strip of pills are in the status bar (#61)."""
    s='<div class="side"><h1><span>WATCHBILL</span><span style="letter-spacing:8px">+ &#8635; &#9881;</span></h1>'
    if full:
        s+='<div class="filt"><span class="inp2">Filter by number, title or branch</span><span class="btn">What\'s blocking?</span></div>'
    s+=grp("Jobs not planned",len(jobs),jobs_open)
    if jobs_open:
        for i,(t,src,l,ln) in enumerate(jobs):
            on=i in checked
            s+=f'<div class="row"><span class="box{" on" if on else ""}">{"&#10003;" if on else ""}</span><div class="t"><b>{t}</b><div class="s"><span class="mono" style="font-size:11px">{src}</span><span class="lvl {l}">{ln}</span></div></div><span class="ico">&#9998;</span><span class="ico">&#10005;</span></div>'
        if jobs:
            n=len(checked)
            s+=f'<div style="padding:6px 16px 10px;display:flex;gap:8px"><span class="btn{" p" if n else ""}">Create plan from {n} selected…</span><span class="btn">Add to plan &#9662;</span></div>'
    you=YOU if not plan_row else [YOU[0],("brake-sensor","accept","Needs you: accept the plan &middot; 2 jobs","4m","planned","issue-brake-sensor","Accept")]
    if agents is None:
        agents=AGENTS if full else AGENTS[:2]
    s+=grp("Your move",len(you))+rows(you,sel,hov,gear,open_)
    s+=grp("Agents' move",len(agents))+rows(agents,sel,hov,gear,open_)
    s+=grp("Not read",len(NOTREAD))+rows(NOTREAD,sel,hov,gear,open_)
    return s+'</div>'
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
b=side(jobs=JOBS[2:],plan_row=True,sel="brake-sensor")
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
(H/'plan.html').write_text(page(b))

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
TERM42='~/src/brake-controller (issue-42-debounce) $ wb status 42-debounce\n  typed here by the extension, run as you would run it: in the foreground,\n  in its view in bubblewrap when it starts a session. Ctrl-C reaches it.\n~/src/brake-controller (issue-42-debounce) $ &#9612;'
def jobshell(tab,inner,label="wb &middot; issue-42-debounce",extra="",hov=None,open_=()):
    b=side(full=True,sel="42-debounce",hov=hov,jobs_open=False,open_=open_)+jobpage(tab,inner)+term(TERM42,label)+extra
    return page(b,branch="issue-42-debounce")
# the three jobs not planned, none picked
# the selected row folded out by its icon, in place (#61)
(H/'main.html').write_text(jobshell("o",ov,open_=("42-debounce",)))
TR=[("50cdfb2","plan add","the plan taken in","you","accept"),("aa35841","stamp","planner round 1","you","start"),("557cf15","acceptance","the plan accepted","you","accept"),("724ec66","stamp","tester round 1","you","start"),("4e31edd","questions","tester.q1","you","start"),("935492a","answers","tester.q1 &gt; tester","you","answer"),("763d36a","stamp","coder round 1","build-server","start"),("cd52452","stamp","coder round 2","build-server","start"),("3d88d3f","stamp","reviewer round 1","you","start"),("d720ad5","questions","review.q1","you","start")]
tr='<div class="card" style="margin-top:16px"><div style="display:flex;align-items:center;padding:14px 16px;gap:12px"><span class="ok2" style="font-size:16px;border:2px solid #4ec169;border-radius:50%;width:22px;height:22px;line-height:18px;text-align:center;display:inline-block">&#10003;</span><b style="color:#e6e6e6">The ref is as wb writes it</b><span class="note" style="font-size:12.5px">10 commits &middot; each signed by a key that .watchbill/signers on main holds with the role it needs</span><span class="btn p" style="margin-left:auto">Verify again</span></div>'
for h,k,w,who,role in TR:
    tr+=f'<div class="line" style="padding:5px 16px"><span style="width:18px"><i class="dot" style="margin:0"></i></span><span class="mono note" style="width:90px">{h}</span><span style="width:120px;color:#e6e6e6;font-weight:600">{k}</span><span style="flex:1;color:#cccccc">{w}</span><span style="width:210px;color:#9d9d9d">{who} &middot; {role}</span><span class="ok3" style="width:90px;text-align:right">&#10003; counts</span></div>'
tr+='<div style="padding:12px 16px 14px;border-top:1px solid #2d2d2d" class="note">wb checks each signature itself, with <span class="mono">ssh-keygen -Y verify</span>, against <span class="mono">.watchbill/signers</span> on the default branch, and the role each kind of commit needs. git alone checks no role. To check the same without wb, make an allowed-signers file from that file (drop the <span class="mono">roles</span> option from each line), then run <span class="mono">ssh-keygen -Y verify</span> on the signature of each commit.</div></div>'
# a row under the pointer: its fold-out over the rows below, which do not move (#61)
(H/'trust.html').write_text(jobshell("t",tr,hov="44-can-timeout"))

# 4b. Nothing needs you (calm.png), drawn here since #61: the rows of Agents' move, and the gear of a row open
CALMAG=[AGENTS[0],AGENTS[1],AGENTS[2]]
b='<div class="side"><h1><span>WATCHBILL</span><span style="letter-spacing:8px">+ &#8635; &#9881;</span></h1>'
# the panel starts with the filter box, as every panel does since the counts left it for the status bar (#61)
b+='<div class="filt"><span class="inp2">Filter by number, title or branch</span><span class="btn">What\'s blocking?</span></div>'
b+='<div style="margin:4px 12px 10px;border:1px solid #2f4f37;border-radius:6px;background:#17201a;padding:10px 14px"><div style="color:#e6e6e6;font-weight:600"><span style="color:#4ec169">&#10003;</span>&nbsp; Nothing needs you</div><div class="note" style="font-size:12px;margin-top:3px">Next thing that may need you: 47-ringbuf\'s tester, in about 8 minutes.</div></div>'
b+=grp("Agents' move",3)+rows(CALMAG,gear="39-watchdog")
b+='<div class="grp"><span class="tw">&#8964;</span><span>Since this morning</span></div>'
for t,w in [("11:02","42-debounce reviewer round 1 came back &middot; 1 question"),("09:20","51-can-log tester round 1 came back"),("08:12","you answered 42-debounce.tester.q1")]:
    b+=f'<div style="display:flex;gap:14px;padding:4px 18px;font-size:12.5px"><span class="mono note">{t}</span><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{w}</span></div>'
b+='</div>'
b+='''<div class="menu" style="left:376px;top:282px;min-width:300px"><div class="on">Open wb status for this job in a Terminal</div></div>'''
b+='''<div class="main" style="z-index:-1"><div class="tabs"><div class="on">&#128737; Watchbill: Flowing</div><div>debounce.c</div></div><div class="page">
<h2>Flowing</h2><div class="sub">Nothing needs you. Here is what is moving, and when something may need you next.</div>
<div class="card" style="border-color:#2f4f37;background:#17201a;padding:14px 20px;display:flex;gap:16px;align-items:center"><span style="color:#4ec169;font-size:20px">&#9719;</span><div><div style="color:#e6e6e6;font-weight:600">Next thing that may need you: in about 8 minutes</div><div class="note" style="font-size:12.5px;margin-top:2px">The tester of 47-ringbuf ends then; it may ask a question. The coder of 39-watchdog ends in about 16 minutes, and 51-can-log takes ollama-nuc after it.</div></div></div>
<div class="card" style="padding:4px 18px 14px"><h3 style="padding:12px 0 8px">RUNNING</h3>'''
for n,w,m,t in [("39-watchdog coder round 1","l",34/50,"34m / ~50m"),("47-ringbuf tester round 1","w",12/20,"12m / ~20m")]:
    b+=f'<div style="display:flex;align-items:center;gap:16px;padding:6px 0"><span style="width:210px;color:#e6e6e6">{n}</span><span class="tag {w}">{"local" if w=="l" else "web"}</span><div style="flex:1;height:6px;background:#333;border-radius:3px"><div style="width:{m*100:.0f}%;height:6px;background:#4ec169;border-radius:3px"></div></div><span class="mono note" style="width:90px;text-align:right">{t}</span></div>'
b+='''</div><div class="card" style="padding:4px 18px 14px"><h3 style="padding:12px 0 8px">WAITING, AND FINE</h3><div>51-can-log coder waits for ollama-nuc, next in the queue, about 16 minutes.</div></div></div></div>'''
b+=term('~/src/brake-controller (main) $ wb status 39-watchdog\n  typed here by the extension, as the gear of the row asks: a terminal of its own.\n~/src/brake-controller (main) $ &#9612;',"wb &middot; 39-watchdog")
(H/'calm.html').write_text(page(b,wb=counts([("check","nothing needs you",None),("sync","2 running",None),("circle-outline","1 not started",None)])))

# 4c. The sidebar alone, for the pictures of 2026-11-28 that have no source (answer, start, blocking, resources):
# paste.py lays it and the status bar over theirs, so that every picture shows the same rows and counts (#61)
(H/'side-42.html').write_text(page(side(full=True,sel="42-debounce",jobs_open=False),branch="issue-42-debounce"))
(H/'side-36.html').write_text(page(side(full=True,sel="36-crc",jobs_open=False),branch="issue-36-crc"))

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

# 6. A repository not set up (welcome.png, #59): the view's welcome content, as Source Control's "Initialize Repository"
# in a folder with no git repository: VS Code's `viewsWelcome`, the text, then a link on a line of its own, which VS Code
# draws as the full-width primary button. Nothing of wb in the status bar, as Git shows nothing there with no repository.
# Two states (the owner, 2026-12-10, #59, choice 3): before Initialise wb, in the sidebar; and after it, laid beside it
# in the editor's place, while .watchbill/ is written but not committed: its own text, no button, and a refresh (the
# codicon `refresh`) in the view's title bar, as the jobs panel has, since the watchers do not see a commit.
# The view's title as VS Code draws it, "Watchbill", not in capitals (the review of PR #100, f4).
BEFORE=('<p>wb is not set up in this repository. Initialise wb, then commit .watchbill/, and the jobs panel takes this view\'s place.</p>'
        '<div class="wvb">Initialise wb</div>'
        '<p>It asks first, then runs wb init --yes.</p>')
AFTER=('<p>wb init wrote .watchbill/. wb reads it only once it is committed.</p>'
       '<p>Commit .watchbill/ in Source Control, then read wb again with \u21bb above. The jobs panel then takes this view\'s place.</p>')
b='<div class="side"><h1><span>Watchbill</span></h1><div class="wv">'+BEFORE+'</div></div>'
b+='<div class="main"><div class="wcap">Before Initialise wb: the sidebar. After it, until .watchbill/ is committed:</div>'
b+='<div class="wside"><h1><span>Watchbill</span><span>&#8635;</span></h1><div class="wv">'+AFTER+'</div></div></div>'
(H/'welcome.html').write_text(page(b,wb="",right=""))

print("written")
