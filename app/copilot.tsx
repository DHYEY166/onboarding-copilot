"use client";
import { useCallback, useMemo, useState } from "react";
import AgentPanel from "./agent-panel";
import { MODEL } from "@/lib/config";
import { EXAMPLES } from "@/lib/sample-data";
import { Discovery, Mapping, MappingProposal, TARGET_FIELDS, Terms, TargetRow } from "@/lib/schema";
import { THRESHOLD, applyMappings, flagReasons, parseData, profile, renderCode } from "@/lib/transform";

type Fixtures = { step1: Discovery; step2: { mappings: Mapping[] }; step3: Terms };
type Status = "idle" | "loading" | "done" | "error";
type SchemaFile = { name: string; fields: { name: string; type: string; required: boolean }[] };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Saved mode returns the fixture; live mode calls the API route (errors surface per step). */
type TraceInfo = { model: string; ms: number; inputTokens?: number; outputTokens?: number; fallbackUsed: boolean } | null;
const k = (n?: number) => (n == null ? "?" : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const traceText = (t: TraceInfo) => (t ? `Live · ${t.model}${t.fallbackUsed ? " (fallback)" : ""} · ${(t.ms / 1000).toFixed(1)}s · ${k(t.inputTokens)} in / ${k(t.outputTokens)} out` : "Saved result · no AI call");

async function run<T>(saved: boolean, fixture: T, url: string, body: unknown, parse: (x: unknown) => T, onTrace?: (t: TraceInfo) => void): Promise<T> {
  if (saved) { await wait(400); onTrace?.(null); return fixture; }
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  const out = parse(json); onTrace?.(json._trace ?? null); return out;
}

function StepHeader(p: { n: number; title: string; saved: boolean; setSaved: (v: boolean) => void; status: Status; error?: string; onRun: () => void; runLabel: string; disabled?: boolean }) {
  return (
    <div className="stephead">
      <h2><span className="num">{p.n}</span>{p.title}</h2>
      <div className="row">
        <label className="toggle"><input type="checkbox" checked={p.saved} onChange={(e) => p.setSaved(e.target.checked)} /> Use saved result</label>
        <button onClick={p.onRun} disabled={p.status === "loading" || p.disabled}>{p.status === "loading" ? "Working…" : p.runLabel}</button>
      </div>
      {p.status === "error" && <p className="error">Failed: {p.error}. Tick “Use saved result” to continue the demo.</p>}
    </div>
  );
}

export default function Copilot({ transcript, csv, schema, fixtures }: { transcript: string; csv: string; schema: SchemaFile; fixtures: Fixtures }) {
  const [text, setText] = useState(transcript);
  const [data, setData] = useState({ name: "ridgeline_export.csv (sample)", text: csv });
  const sampleText = text === transcript, sampleData = data.text === csv;
  const parsedData = useMemo(() => { try { return { rows: parseData(data.text), error: "" }; } catch (e) { return { rows: [], error: (e as Error).message }; } }, [data.text]);
  const rows = parsedData.rows;
  const prof = useMemo(() => profile(rows), [rows]);
  const lines = text.split("\n");
  const readFile = (f: File | undefined, done: (t: string) => void) => { if (f) void f.text().then(done); };

  // Step 1
  const [s1Saved, setS1Saved] = useState(true);
  const [t1, setT1] = useState<TraceInfo | undefined>(undefined);
  // Customer answers to ambiguity questions (client-only, no AI call).
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Record<string, boolean>>({});
  const [t3, setT3] = useState<TraceInfo | undefined>(undefined);
  const [s1, setS1] = useState<{ status: Status; data?: Discovery; error?: string }>({ status: "idle" });
  const runStep1 = async () => {
    setS1({ status: "loading" });
    try { setS1({ status: "done", data: await run(s1Saved && sampleText, fixtures.step1, "/api/discovery", { transcript: text }, (x) => Discovery.parse(x), setT1) }); }
    catch (e) { setS1({ status: "error", error: (e as Error).message }); }
  };

  // Step 2
  const [s2Saved, setS2Saved] = useState(true);
  const [s2, setS2] = useState<{ status: Status; mappings?: Mapping[]; error?: string }>({ status: "idle" });
  const [approved, setApproved] = useState<Record<number, boolean>>({});
  type Applied = ReturnType<typeof applyMappings> & { ranIn: "sandbox" | "in-process" | "browser"; fallbackReason?: string; ms?: number };
  const [applied, setApplied] = useState<Applied | null>(null);
  const [applying, setApplying] = useState(false);
  /** Transform runs server-side in Vercel Sandbox; falls back to in-process, then to the browser. */
  const applyNow = async () => {
    setApplying(true);
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 35_000);
      const res = await fetch("/api/transform", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mappings: s2.mappings, data: sampleData ? undefined : data.text }), signal: ctl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setApplied(await res.json());
    } catch (e) {
      setApplied({ ...applyMappings(rows, s2.mappings!), ranIn: "browser", fallbackReason: (e as Error).message });
    } finally { setApplying(false); }
  };
  const runStep2 = async () => {
    setS2({ status: "loading" }); setApproved({}); setApplied(null);
    try {
      const data = await run(s2Saved, fixtures.step2, "/api/mapping", { csv, schema }, (x) => MappingProposal.parse(x));
      setS2({ status: "done", mappings: data.mappings });
    } catch (e) { setS2({ status: "error", error: (e as Error).message }); }
  };
  const onAgentMappings = useCallback((mappings: Mapping[]) => { setS2({ status: "done", mappings }); setApproved({}); setApplied(null); }, []);
  const onAgentError = useCallback((error: string) => setS2((s) => (s.mappings ? s : { status: "error", error: `eve agent: ${error}` })), []);
  const flags = (s2.mappings ?? []).map((m) => flagReasons(m, prof.find((p) => p.column === m.source)));
  const pending = flags.filter((f, i) => f.length && !approved[i]).length;
  const edit = (i: number, m: Mapping) => {
    setS2((s) => ({ ...s, mappings: s.mappings!.map((x, j) => (j === i ? m : x)) }));
    setApproved((a) => ({ ...a, [i]: true })); setApplied(null);
  };

  // Step 3
  const [s3Saved, setS3Saved] = useState(true);
  const [s3, setS3] = useState<{ status: Status; terms?: Terms; error?: string }>({ status: "idle" });
  const runStep3 = async () => {
    setS3({ status: "loading" });
    try { setS3({ status: "done", terms: await run(s3Saved && sampleText, fixtures.step3, "/api/terms", { transcript: text, discovery: s1.data ?? fixtures.step1 }, (x) => Terms.parse(x), setT3) }); }
    catch (e) { setS3({ status: "error", error: (e as Error).message }); }
  };
  // Wizard: one step on screen at a time; every step stays mounted so state is preserved.
  const [view, setView] = useState(1);
  const go = (n: number) => { setView(n); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); };
  const Nav = ({ back, next, nextLabel, ready, hint }: { back?: number; next?: number; nextLabel?: string; ready?: boolean; hint?: string }) => (
    <div className="wizardnav">
      {back ? <button className="ghost" onClick={() => go(back)}>← Back</button> : <span />}
      {next ? <div className="navright">{!ready && hint && <span className="muted small">{hint}</span>}<button className={`cta${ready ? " ready" : ""}`} disabled={!ready} onClick={() => go(next)}>{nextLabel} →</button></div> : <span />}
    </div>
  );
  const valid = (applied?.results ?? []).filter((r) => !r.errors.length).map((r) => r.after as TargetRow);

  return (
    <main>
      <header className="hero">
        <div className="eyebrow">Forward deployed engineering · Build Before Dark</div>
        <h1>Customer Onboarding Copilot</h1>
        <p className="tagline">From a messy customer call to a working demo. The AI does the grunt work; a human approves anything it isn&apos;t sure about.</p>
        <div className="chips">{["eve agent", "AI Gateway · Claude Opus 5.5", "Vercel Sandbox", "Next.js on Vercel"].map((c) => <span className="chip" key={c}>{c}</span>)}</div>
        <ol className="stepper">
          {[
            { n: 1, label: "Discovery", sub: "Gaps & questions", done: !!s1.data, busy: s1.status === "loading" },
            { n: 2, label: "Integration", sub: s2.mappings && !applied ? (pending ? `${pending} awaiting approval` : "Ready to apply") : "Map & validate", done: !!applied, busy: s2.status === "loading" || applying },
            { n: 3, label: "Dashboard", sub: "In their language", done: !!(applied && s3.terms), busy: s3.status === "loading" },
          ].map((st, i, all) => {
            void all; void i;
            return <li key={st.n} role="button" tabIndex={0} onClick={() => go(st.n)} onKeyDown={(e) => { if (e.key === "Enter") go(st.n); }} className={[st.done ? "done" : "", view === st.n ? "active" : ""].join(" ")}>
              <span className="dot">{st.done ? "✓" : st.n}</span>
              <span><b>{st.label}</b><small>{st.busy ? "Working…" : st.done ? "Complete" : st.sub}</small></span>
            </li>;
          })}
        </ol>
      </header>

      <section className={`screen${view === 1 ? " on" : ""}`}>
        <StepHeader n={1} title="Discovery: gap finder" saved={s1Saved} setSaved={setS1Saved} status={s1.status} error={s1.error} onRun={runStep1} runLabel="Find gaps" />
        <div className="row">
          <button className="small" onClick={() => { setText(transcript); setS1({ status: "idle" }); }}>Load sample transcript</button>
          <select className="small" value="" onChange={(e) => { const ex = EXAMPLES.find((x) => x.id === e.target.value); if (ex) { setText(ex.text.trimEnd()); setS1({ status: "idle" }); } }}>
            <option value="">Load example…</option>
            {EXAMPLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
          <label className="small">Upload .txt / .md: <input type="file" accept=".txt,.md,text/plain,text/markdown" onChange={(e) => readFile(e.target.files?.[0], (t) => { setText(t); setS1({ status: "idle" }); })} /></label>
          <span className="muted small">{sampleText ? "Using the sample transcript" : "Using your transcript"} ({lines.length} lines)</span>
        </div>
        <textarea className="input" rows={8} value={text} onChange={(e) => { setText(e.target.value); setS1({ status: "idle" }); }} placeholder="Paste a call transcript or requirements spec" />
        {s1Saved && !sampleText && <p className="note">Saved results only match the sample transcript, so your transcript will be analyzed live by the AI.</p>}
        {s1.data && (
          <div className="grid3">
            <div><h3>Requirements</h3>{s1.data.requirements.map((r) => (
              <div className="card" key={r.id}><b>{r.id}</b> <span className={`pill ${r.priority}`}>{r.priority}</span> {r.description} <span className="cite">L{r.lines.join(", L")}</span></div>))}
              {s1.data.ambiguities.filter((a) => answers[a.id]).map((a, i) => (
                <div className="card confirmed" key={`c-${a.id}`}><b>R-C{i + 1}</b> <span className="pill confirmedPill">confirmed</span> {answers[a.id]} <span className="cite">customer answer to {a.id}</span></div>))}</div>
            <div><h3>Ambiguities → questions</h3>
              <div className="answeredCount">{s1.data.ambiguities.filter((a) => answers[a.id]).length} of {s1.data.ambiguities.length} questions answered</div>
              {s1.data.ambiguities.map((a) => (
              <div className={`card ${a.type}${answers[a.id] ? " resolved" : ""}`} key={a.id}><b>{a.id}</b> <span className="pill">{a.type.replace("_", " ")}</span> {a.point}
                <div className="muted">Why: {a.why_it_matters}</div><div className="q">Ask: “{a.question}”</div> <span className="cite">L{a.lines.join(", L")}</span>
                {answers[a.id] && !editing[a.id] ? (
                  <div className="answer"><span className="tag approved">✓ Resolved</span> <span>{answers[a.id]}</span> <a href="#" className="editLink" onClick={(e) => { e.preventDefault(); setDrafts((d) => ({ ...d, [a.id]: answers[a.id] })); setEditing((x) => ({ ...x, [a.id]: true })); }}>Edit</a></div>
                ) : (
                  <div className="answerForm">
                    <textarea className="input answerInput" rows={2} placeholder="Add customer answer" aria-label={`Customer answer to ${a.id}`} value={drafts[a.id] ?? ""} onChange={(e) => setDrafts((d) => ({ ...d, [a.id]: e.target.value }))} />
                    <button className="small" disabled={!(drafts[a.id] ?? "").trim()} onClick={() => { setAnswers((x) => ({ ...x, [a.id]: (drafts[a.id] ?? "").trim() })); setEditing((x) => ({ ...x, [a.id]: false })); }}>Save answer</button>
                  </div>
                )}
              </div>))}</div>
            <div><h3>Risks</h3>{s1.data.risks.map((k) => (
              <div className="card" key={k.id}><b>{k.id}</b> <span className={`pill sev-${k.severity}`}>{k.severity}</span> {k.description} <span className="cite">L{k.lines.join(", L")}</span></div>))}</div>
          </div>
        )}
        {s1.status === "done" && t1 !== undefined && <div className="trace">{traceText(t1)}</div>}
        <Nav next={2} nextLabel="Continue to Integration" ready={!!s1.data} hint="Run “Find gaps” first, or jump ahead with the steps above." />
      </section>

      <section className={`screen${view === 2 ? " on" : ""}`}>
        <StepHeader n={2} title="Integration: schema mapper" saved={s2Saved} setSaved={(v) => { setS2Saved(v); setS2({ status: "idle" }); setApplied(null); }} status={s2.status} error={s2.error} onRun={runStep2} runLabel="Propose mapping" disabled={!s2Saved || !sampleData} />
        {(!s2Saved || !sampleData) && rows.length > 0 && <AgentPanel key={data.text.length + data.name} data={sampleData ? undefined : data.text} onMappings={onAgentMappings} onError={onAgentError} />}
        <div className="row">
          <button className="small" onClick={() => { setData({ name: "ridgeline_export.csv (sample)", text: csv }); setS2({ status: "idle" }); setApplied(null); }}>Load sample data</button>
          <label className="small">Upload CSV / JSON: <input type="file" accept=".csv,.json,text/csv,application/json" onChange={(e) => { const f = e.target.files?.[0]; readFile(f, (t) => { setData({ name: f!.name, text: t }); setS2({ status: "idle" }); setApplied(null); }); }} /></label>
        </div>
        {parsedData.error && <p className="error">Could not read {data.name}: {parsedData.error}</p>}
        {s2Saved && !sampleData && <p className="note">Saved results only match the sample data, so the eve agent will map your file live.</p>}
        <p className="muted">Input: <code>{data.name}</code> ({rows.length} rows, {prof.length} columns) → target <code>{schema.name}</code> ({schema.fields.length} fields). Flag rule (code): confidence &lt; <b>{THRESHOLD}</b>, &gt;10% empty, or nested JSON.</p>
        {s2.mappings && (<>
          <div className="scroll"><table className="maptable">
            <thead><tr><th>Source</th><th>Target</th><th>Transform</th><th>Confidence</th><th>Reason</th><th>Review</th></tr></thead>
            <tbody>{s2.mappings.map((m, i) => (
              <tr key={i} className={flags[i].length ? (approved[i] ? "ok" : "flag") : ""}>
                <td><code>{m.source}</code>{flags[i].length > 0 && !approved[i] && <div><span className="tag flagged">⚑ flagged</span></div>}</td>
                <td>{flags[i].length ? (
                  <select value={m.target ?? ""} onChange={(e) => edit(i, { ...m, target: (e.target.value || null) as Mapping["target"] })}>
                    <option value="">(drop)</option>{TARGET_FIELDS.map((f) => <option key={f}>{f}</option>)}
                  </select>) : <code>{m.target ?? "(drop)"}</code>}</td>
                <td>{m.description}
                  {flags[i].length > 0 && m.transform.op === "parse_weight" && (
                    <div>Unitless values are: <select value={m.transform.default_unit} onChange={(e) => edit(i, { ...m, transform: { op: "parse_weight", default_unit: e.target.value as "lb" | "kg" } })}><option>lb</option><option>kg</option></select></div>)}
                  {flags[i].length > 0 && m.transform.op === "parse_money" && (
                    <div>CAD→USD rate: <input type="number" step="0.01" placeholder="none" value={m.transform.cad_to_usd ?? ""} onChange={(e) => edit(i, { ...m, transform: { op: "parse_money", cad_to_usd: e.target.value ? Number(e.target.value) : null } })} /></div>)}
                </td>
                <td><div className="conf"><b>{m.confidence.toFixed(2)}</b><span className="bar"><i style={{ width: `${Math.round(m.confidence * 100)}%` }} className={m.confidence < THRESHOLD ? "low" : m.confidence < 0.9 ? "mid" : "high"} /></span></div></td>
                <td className="small">{m.reason}{flags[i].length > 0 && <div className="flagtxt">⚑ {flags[i].join("; ")}</div>}</td>
                <td>{flags[i].length ? (approved[i] ? <span className="tag approved">✓ approved</span> : <button className="small" onClick={() => setApproved((a) => ({ ...a, [i]: true }))}>Approve</button>) : <span className="tag auto">auto</span>}</td>
              </tr>))}</tbody>
          </table></div>
          <details><summary>Transform code (runs as code, not by the AI)</summary><pre>{renderCode(s2.mappings)}</pre></details>
          <div className="row applybar">
            <button className="primary" disabled={pending > 0 || applying} onClick={applyNow}>{applying ? "Running transform…" : `Apply mapping to ${rows.length} rows`}</button>
            <span className={pending ? "flagtxt" : "okTxt"}>{pending ? `${pending} flagged mapping(s) waiting for approval` : "All flagged mappings approved"}</span>
          </div>
        </>)}
        {applied && (<>
          <p>{applied.ranIn === "sandbox"
            ? <span className="badge sb">Ran in Vercel Sandbox{applied.ms ? ` · ${(applied.ms / 1000).toFixed(1)}s` : ""}</span>
            : <span className="badge fb" title={applied.fallbackReason}>Ran {applied.ranIn} (fallback{applied.fallbackReason ? `: ${applied.fallbackReason.slice(0, 80)}` : ""})</span>}</p>
          <p className="result"><b className="okNum">{rows.length - applied.failed}</b> rows valid, <b className="flagtxt">{applied.failed}</b> rows fail validation.</p>
          {applied.topReasons.length > 0 && <ul className="small">{applied.topReasons.map(([r, n]) => <li key={r}>{n} × {r}</li>)}</ul>}
          <h3>Before / after (first 5 rows)</h3>
          <div className="scroll"><table className="small">
            <thead><tr><th>Before (raw)</th><th>After (target)</th><th>Errors</th></tr></thead>
            <tbody>{applied.results.slice(0, 5).map((r, i) => (
              <tr key={i}><td><pre>{JSON.stringify(r.before, null, 1)}</pre></td><td><pre>{JSON.stringify(r.after, null, 1)}</pre></td><td>{r.errors.length ? <span className="errTxt">{r.errors.join("; ")}</span> : <span className="tag approved">✓ valid</span>}</td></tr>))}</tbody>
          </table></div>
        </>)}
        {s2.mappings && <div className="trace">{s2Saved && sampleData ? "Saved result · no AI call" : `Live · eve agent · ${MODEL}`}{applied ? ` · transform ran ${applied.ranIn === "sandbox" ? "in Vercel Sandbox" : applied.ranIn} · ${((applied.ms ?? 0) / 1000).toFixed(1)}s` : ""}</div>}
        <Nav back={1} next={3} nextLabel="Continue to Dashboard" ready={!!applied} hint="Approve the flagged mappings and apply them first." />
      </section>

      <section className={`screen${view === 3 ? " on" : ""}`}>
        <StepHeader n={3} title="Demo: customer dashboard" saved={s3Saved} setSaved={setS3Saved} status={s3.status} error={s3.error} onRun={runStep3} runLabel="Build dashboard" disabled={!applied} />
        {!applied && <p className="muted">Apply the approved mapping in Step 2 first.</p>}
        {applied && s3.terms && <Dashboard rows={valid} terms={s3.terms} />}
        {applied && s3.terms && t3 !== undefined && <div className="trace">{traceText(t3)}</div>}
        <Nav back={2} />
      </section>
    </main>
  );
}

function Dashboard({ rows, terms }: { rows: TargetRow[]; terms: Terms }) {
  const lanes = new Map<string, { n: number; spend: number }>();
  for (const r of rows) {
    const k = `${r.origin_city} → ${r.destination_city}`;
    const v = lanes.get(k) ?? { n: 0, spend: 0 };
    lanes.set(k, { n: v.n + 1, spend: v.spend + r.freight_cost_usd });
  }
  const top = [...lanes.entries()].sort((a, b) => b[1].spend - a[1].spend).slice(0, 8);
  const max = Math.max(1, ...top.map(([, v]) => v.spend));
  const byStatus = rows.reduce<Record<string, number>>((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {});
  const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  return (
    <div className="dash">
      <h3>{terms.title}</h3>
      <div className="row">{Object.entries(byStatus).map(([s, n]) => <div className="kpi" key={s}><b>{n}</b><span>{terms.status_labels[s] ?? s} {terms.entity}</span></div>)}</div>
      <h4>{terms.spend} by {terms.lane} (top 8)</h4>
      <svg width="100%" viewBox={`0 0 600 ${top.length * 28}`} role="img" aria-label="spend by lane" className="chart">
        <defs><linearGradient id="barg" x1="0" x2="1"><stop offset="0" stopColor="#3b82f6" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient></defs>
        {top.map(([k, v], i) => (<g key={k} transform={`translate(0 ${i * 28})`}>
          <text x="0" y="17" fontSize="12" fill="#a1a1aa">{k}</text>
          <rect x="190" y="4" height="18" width={(v.spend / max) * 330} fill="url(#barg)" rx="4" />
          <text x={196 + (v.spend / max) * 330} y="17" fontSize="12" fill="#ededed" fontWeight="600">{usd(v.spend)}</text></g>))}
      </svg>
      <table className="small"><thead><tr><th>{terms.lane}</th><th>{terms.entity}</th><th>{terms.spend}</th></tr></thead>
        <tbody>{[...lanes.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v.n}</td><td>{usd(v.spend)}</td></tr>)}</tbody></table>
      <p className="muted small">Built only from the {rows.length} {terms.entity.toLowerCase()} that passed validation.</p>
    </div>
  );
}
