import sys; sys.argv=['x']
import importlib.util, pathlib
spec=importlib.util.spec_from_file_location("b","build.py"); b=importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
H=pathlib.Path('.')
rows=[
 ("planner","1","local","small · medium → qwen3-coder-30b (small), medium","18","412 k","96 k","9 k","6m 40s"),
 ("tester","1","local","small · medium → qwen3-coder-480b (medium), medium <span class=\"high\">&#8593; higher, by you</span>","31","1.9 M","not known","22 k","14m 05s"),
 ("coder","1","local","medium · high → qwen3-coder-30b (small), high <span class=\"low\">&#8595; lower, by the organisation</span>","64","5.8 M","not known","41 k","31m 20s"),
 ("coder","2","local","medium · high → qwen3-coder-30b (small), high <span class=\"low\">&#8595; lower, by the organisation</span>","27","2.2 M","not known","15 k","12m 50s"),
 ("reviewer","1","hosted","large · high → claude-sonnet-5-5 (medium), high <span class=\"low\">&#8595; lower, by you</span>","22","1.1 M","180 k","12 k","9m 10s"),
]
def tr(r,cls=""):
    cells="".join(f'<td class="{"nk" if c=="not known" else ""}">{c}</td>' for c in r)
    return f'<tr class="{cls}">{cells}</tr>'
table='<table class="u"><tr><th>Role</th><th>Round</th><th>Provider</th><th>Asked (tier · effort) → mapped (model, effort)</th><th>Turns</th><th>Sent</th><th>New</th><th>Written</th><th>Seconds</th></tr>'
table+="".join(tr(r) for r in rows)
table+='</table>'
sums='''<table class="u"><tr><th>By model</th><th>Sessions</th><th>Turns</th><th>Sent</th><th>New</th><th>Written</th><th>Seconds</th></tr>
<tr><td>qwen3-coder-30b · local</td><td>3</td><td>109</td><td>8.4 M</td><td class="nk">not known for 2</td><td>65 k</td><td>50m 50s</td></tr>
<tr><td>qwen3-coder-480b · local</td><td>1</td><td>31</td><td>1.9 M</td><td class="nk">not known</td><td>22 k</td><td>14m 05s</td></tr>
<tr><td>claude-sonnet-5-5 · hosted</td><td>1</td><td>22</td><td>1.1 M</td><td>180 k</td><td>12 k</td><td>9m 10s</td></tr>
<tr class="tot"><td>The job</td><td>5</td><td>162</td><td class="nk">by model only</td><td class="nk">by model only</td><td class="nk">by model only</td><td>1h 14m 05s</td></tr></table>'''
css='''<style>
table.u{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:4px}
table.u th{text-align:left;color:#9d9d9d;font-weight:400;padding:6px 10px;border-bottom:1px solid #333;font-size:11.5px}
table.u td{padding:6px 10px;border-bottom:1px solid #2d2d2d;color:#e6e6e6;font-variant-numeric:tabular-nums}
table.u td:nth-child(n+5){white-space:nowrap}
table.u .low,table.u .high{white-space:nowrap}
table.u .high{background:#0f3a3a;color:#7fd6c8;border-radius:3px;padding:0 5px;margin-left:6px;font-size:11px}
table.u td.nk{color:#9d9d9d;font-style:italic}
table.u .low{background:#4a3a10;color:#f0c674;border-radius:3px;padding:0 5px;margin-left:6px;font-size:11px}
table.u tr.tot td{border-top:1px solid #555;font-weight:600}
.seg{display:flex;gap:0;margin:14px 0 0}.seg span{padding:5px 12px;border:1px solid #3c3c3c;color:#9d9d9d;font-size:12px}.seg span.on{background:#04395e;color:#fff;border-color:#0078d4}
</style>'''
bd=b.side()
bd+=css+'''<div class="main"><div class="tabs"><div class="on">&#128737; #42 Debounce the brake pressure sensor input</div></div><div class="page">
<div style="display:flex;justify-content:space-between"><h2>#42 Debounce the brake pressure sensor input</h2><span class="chip y" style="padding:3px 10px;font-size:12.5px">Your move</span></div>
<div class="sub">plan brake-sensor · planned, accepted, tested, coded 2 rounds, reviewed · waiting on you: 1 question</div>
<div class="seg"><span>Stages</span><span>Stamps</span><span class="on">What it used</span><span>Trust</span></div>
<div class="card"><h3>EACH SESSION · FROM ITS END STAMP (fa1k3n/watchbill#459)</h3>'''+table+'''</div>
<div class="card"><h3>THE JOB · SUMMED BY wb log 42</h3>'''+sums+'''
<div class="note" style="padding:8px 16px 12px">Tokens are counted as each model counts them, so they are summed only within one model; turns and seconds are summed across. "not known": the runner could not count it, never 0. Seconds leave out the time a session waited for you. No price: what a token costs is the organisation's. &#8595; and &#8593; mark a round run on a lower or higher tier than its role asks, and who decided it: the organisation's file, or you with --runner (fa1k3n/watchbill#463).</div></div>
</div></div>'''
bd+=b.term("~/src/brake-controller (main) $ wb log 42 --format json | head -2\n{\"format\":1,\"session\":\"5d1e…\",\"role\":\"reviewer\",\"round\":1,\"provider\":\"hosted\",\"model\":\"claude-sonnet-5-5\",\"turns\":22,\"sent\":1104332,...}\n{\"format\":1,\"job\":\"42\",\"total\":{\"sessions\":5,\"turns\":162,\"seconds\":4445}}\n~/src/brake-controller (main) $ &#9612;")
(H/'usage.html').write_text(b.page(bd))
