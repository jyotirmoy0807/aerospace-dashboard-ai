import { useState, useRef, useCallback } from "react";

/* ═══════════════════════════════════════════════════
   PHYSICS ENGINE
═══════════════════════════════════════════════════ */
const G0 = 9.80665;
const OF_OPT = 2.56;

function computeMetrics(f) {
  const total = f.dryMass + f.propellantMass;
  const isp   = 358 * Math.exp(-1.8 * ((f.fuelRatio - OF_OPT) / OF_OPT) ** 2);
  const dv    = total > f.dryMass && f.dryMass > 0
                  ? isp * G0 * Math.log(total / f.dryMass) : 0;
  const theta  = f.launchAngle * Math.PI / 180;
  const range  = (dv ** 2 * Math.sin(2 * theta)) / G0 / 1000;
  const alt    = Math.min((dv ** 2) / (2 * G0) / 1000, 36000);
  const twr    = (f.thrust * 1000) / (total * G0);
  const fat    = Math.min((0.08 * f.thrust + 12 * f.gimbalAngle) / 180 * 100, 100);
  return { isp, dv, range, alt, twr, fat, total };
}

/* ═══════════════════════════════════════════════════
   SHARED STYLE TOKENS
═══════════════════════════════════════════════════ */
const C = {
  navy:   "#1e3a8a",
  blue:   "#2563eb",
  slate:  "#64748b",
  border: "#e2e8f0",
  bg:     "#f8fafc",
  card:   "#ffffff",
  text:   "#0f172a",
  muted:  "#94a3b8",
  green:  "#16a34a",
  amber:  "#d97706",
  red:    "#dc2626",
  orange: "#ea580c",
};

const inputCss = {
  width: "100%", padding: "8px 10px",
  border: `1px solid ${C.border}`, borderRadius: 5,
  fontSize: 13, color: C.text, background: C.card,
  fontFamily: "'IBM Plex Mono', monospace",
  boxSizing: "border-box", transition: "border-color .15s",
};

/* ═══════════════════════════════════════════════════
   SMALL COMPONENTS
═══════════════════════════════════════════════════ */
function Field({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: "#374151", marginBottom: 4, letterSpacing: ".04em", textTransform: "uppercase" }}>
        {label}{hint && <span style={{ fontWeight: 400, color: C.muted, marginLeft: 5, textTransform: "none", letterSpacing: 0 }}>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function NumInput({ value, onChange, step = 1, min, max, disabled }) {
  return (
    <input type="number" value={value} step={step} min={min} max={max} disabled={disabled}
      onChange={e => onChange(+e.target.value)}
      style={{ ...inputCss, opacity: disabled ? .5 : 1 }} />
  );
}

function TextInput({ value, onChange, placeholder }) {
  return (
    <input type="text" value={value} placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      style={inputCss} />
  );
}

function SelectInput({ value, onChange, options }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      style={{ ...inputCss, fontFamily: "inherit", cursor: "pointer", appearance: "none",
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
        backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center",
        paddingRight: 30 }}>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

function Card({ children, style = {} }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8,
      padding: "16px 20px", ...style }}>
      {children}
    </div>
  );
}

function CardTitle({ children }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, color: C.slate, letterSpacing: ".1em",
      textTransform: "uppercase", marginBottom: 14, paddingBottom: 10,
      borderBottom: `1px solid ${C.border}` }}>
      {children}
    </div>
  );
}

function MetricItem({ label, value, unit, color }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "7px 0", borderBottom: `1px solid ${C.bg}` }}>
      <span style={{ fontSize: 12, color: C.slate }}>{label}</span>
      <span style={{ fontSize: 13, fontFamily: "'IBM Plex Mono',monospace", fontWeight: 600,
        color: color || C.text }}>
        {value} <span style={{ fontSize: 10, fontWeight: 400, color: C.muted }}>{unit}</span>
      </span>
    </div>
  );
}

function RatingBar({ label, value }) {
  const color = value >= 7 ? C.green : value >= 5 ? C.amber : C.red;
  return (
    <div style={{ marginBottom: 11 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ fontSize: 12, color: "#374151" }}>{label}</span>
        <span style={{ fontSize: 12, fontFamily: "'IBM Plex Mono',monospace", fontWeight: 600, color }}>{value}/10</span>
      </div>
      <div style={{ height: 5, background: "#f1f5f9", borderRadius: 3 }}>
        <div style={{ height: "100%", width: `${(value / 10) * 100}%`, background: color, borderRadius: 3, transition: "width .4s" }} />
      </div>
    </div>
  );
}

function Badge({ label, color }) {
  return (
    <span style={{
      background: color + "18", color, padding: "3px 10px", borderRadius: 20,
      fontSize: 11, fontWeight: 700, border: `1px solid ${color}38`, letterSpacing: ".04em",
    }}>{label}</span>
  );
}

/* ═══════════════════════════════════════════════════
   MAIN APPLICATION
═══════════════════════════════════════════════════ */
export default function RocketAnalyzer() {
  const [form, setForm] = useState({
    vehicleName: "", missionType: "LEO",
    fuelRatio: 2.56, gimbalAngle: 2.0, thrust: 1000,
    dryMass: 500, propellantMass: 2000,
    nozzleExpRatio: 20, launchAngle: 45,
  });
  const [file,    setFile]    = useState(null);
  const [fileB64, setFileB64] = useState(null);
  const [fileMime,setFileMime]= useState(null);
  const [result,  setResult]  = useState(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");
  const [drag,    setDrag]    = useState(false);
  const fileRef = useRef();

  const upd = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const m = computeMetrics(form);

  const ispColor = m.isp > 310 ? C.green : m.isp > 270 ? C.amber : C.red;
  const dvColor  = m.dv  > 3000? C.green : m.dv > 1500 ? C.amber : C.red;
  const twrColor = m.twr > 1.5 ? C.green : m.twr > 1.0 ? C.amber : C.red;
  const fatColor = m.fat < 50  ? C.green : m.fat < 75  ? C.amber : C.red;

  const safetyBadgeColor = { LOW: C.green, MEDIUM: C.amber, HIGH: C.orange, CRITICAL: C.red };
  const fatigueColor     = { NOMINAL: C.green, CAUTION: C.amber, CRITICAL: C.red };

  const loadFile = useCallback(f => {
    if (!f) return;
    setFile(f);
    const reader = new FileReader();
    reader.onload = e => {
      setFileB64(e.target.result.split(",")[1]);
      setFileMime(f.type || "image/png");
    };
    reader.readAsDataURL(f);
  }, []);

  const analyze = async () => {
    setLoading(true); setError(""); setResult(null);
    try {
      const formData = new FormData();
      formData.append("vehicle_name", form.vehicleName || "Unnamed Vehicle");
      formData.append("mission_type", form.missionType);
      formData.append("fuel_ratio", form.fuelRatio);
      formData.append("gimbal_angle", form.gimbalAngle);
      formData.append("thrust_kn", form.thrust);
      formData.append("nozzle_exp_ratio", form.nozzleExpRatio);
      formData.append("dry_mass", form.dryMass);
      formData.append("propellant_mass", form.propellantMass);
      formData.append("launch_angle_deg", form.launchAngle);

      if (file) {
        formData.append("design_file", file);
      }

      const res = await fetch("http://localhost:8000/analyze", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server error: ${res.status}`);
      }

      const data = await res.json();
      setResult(data.analysis);

    } catch(err) { setError("Analysis error: " + err.message); }
    setLoading(false);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;600&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        body,#root{font-family:'IBM Plex Sans',system-ui,sans-serif;background:#f8fafc;color:#0f172a}
        input,select,button{font-family:inherit}
        input[type=number]::-webkit-inner-spin-button{opacity:.4}
        input:focus,select:focus{outline:none;border-color:#2563eb !important;box-shadow:0 0 0 3px rgba(37,99,235,.12)}
        ::-webkit-scrollbar{width:5px}
        ::-webkit-scrollbar-track{background:#f1f5f9}
        ::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px}
      `}</style>

      <div style={{ maxWidth:1120, margin:"0 auto", padding:24, minHeight:"100vh" }}>

        {/* ── HEADER ── */}
        <div style={{ marginBottom:24, paddingBottom:16, borderBottom:`2px solid ${C.navy}` }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
            <div>
              <div style={{ fontSize:10, fontWeight:700, color:C.blue, letterSpacing:".12em",
                textTransform:"uppercase", marginBottom:4 }}>Aerospace Engineering Tool</div>
              <h1 style={{ fontSize:22, fontWeight:600, color:C.navy, lineHeight:1.2 }}>
                Rocket Performance Analysis System
              </h1>
              <p style={{ fontSize:13, color:C.slate, marginTop:5, lineHeight:1.6 }}>
                Upload your rocket design, enter propulsion parameters, and receive a full AI-generated engineering assessment
                including advantages, disadvantages, and estimated travel distance.
              </p>
            </div>
            <div style={{ textAlign:"right", flexShrink:0, marginLeft:20 }}>
              <div style={{ fontSize:10, color:C.muted, marginBottom:2 }}>Analysis engine</div>
              <div style={{ fontSize:13, fontWeight:600, color:C.navy }}>Local AI Engine</div>
              <div style={{ fontSize:10, color:C.muted, marginTop:4 }}>Tsiolkovsky Rocket Equation</div>
            </div>
          </div>
        </div>

        {/* ── MAIN LAYOUT: form (left) + live metrics (right) ── */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr 272px", gap:20, marginBottom:20 }}>

          {/* ─── LEFT COLUMN ─── */}
          <div style={{ display:"flex", flexDirection:"column", gap:16 }}>

            {/* FILE UPLOAD */}
            <Card>
              <CardTitle>Design Document Upload</CardTitle>
              <div
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); loadFile(e.dataTransfer.files[0]); }}
                onClick={() => fileRef.current.click()}
                style={{
                  border: `2px dashed ${drag ? C.blue : C.border}`,
                  borderRadius: 6, padding: "22px 16px", textAlign: "center",
                  cursor: "pointer", transition: "all .2s",
                  background: drag ? "#eff6ff" : C.bg,
                }}>
                <input type="file" accept="image/*,.pdf" ref={fileRef}
                  style={{ display:"none" }} onChange={e => loadFile(e.target.files[0])} />
                {file ? (
                  <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:10 }}>
                    <span style={{ fontSize:22 }}>{fileMime?.startsWith("image/") ? "🖼" : "📄"}</span>
                    <div style={{ textAlign:"left" }}>
                      <div style={{ fontSize:13, fontWeight:500, color:C.text }}>{file.name}</div>
                      <div style={{ fontSize:11, color:C.muted }}>{(file.size/1024).toFixed(1)} KB · {fileMime}</div>
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); setFile(null); setFileB64(null); setFileMime(null); }}
                      style={{ marginLeft:8, background:"none", border:"1px solid "+C.border,
                        borderRadius:4, color:C.slate, cursor:"pointer", padding:"2px 8px", fontSize:12 }}>
                      Remove
                    </button>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize:28, marginBottom:6, color:C.muted }}>⬆</div>
                    <div style={{ fontSize:13, fontWeight:500, color:"#374151" }}>
                      Drag & drop or click to upload
                    </div>
                    <div style={{ fontSize:11, color:C.muted, marginTop:3 }}>
                      Accepts PNG, JPG, WebP, or PDF — schematic, CAD drawing, or technical spec
                    </div>
                  </div>
                )}
              </div>
            </Card>

            {/* VEHICLE CONFIGURATION */}
            <Card>
              <CardTitle>Vehicle Configuration</CardTitle>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                <Field label="Vehicle Name" hint="optional">
                  <TextInput value={form.vehicleName} onChange={v => upd("vehicleName",v)}
                    placeholder="e.g. Falcon 9, Rocket-1" />
                </Field>
                <Field label="Mission Type">
                  <SelectInput value={form.missionType} onChange={v => upd("missionType",v)}
                    options={["LEO","MEO","GEO","Lunar","Interplanetary","Suborbital","Ballistic","ICBM"]} />
                </Field>
              </div>
            </Card>

            {/* PROPULSION */}
            <Card>
              <CardTitle>Propulsion Parameters</CardTitle>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                <Field label="O/F Ratio" hint="oxidizer / fuel">
                  <NumInput value={form.fuelRatio} onChange={v=>upd("fuelRatio",v)} step={0.01} min={0.5} max={6} />
                </Field>
                <Field label="Gimbal Angle" hint="degrees">
                  <NumInput value={form.gimbalAngle} onChange={v=>upd("gimbalAngle",v)} step={0.1} min={0} max={15} />
                </Field>
                <Field label="Thrust" hint="kN">
                  <NumInput value={form.thrust} onChange={v=>upd("thrust",v)} step={10} min={1} />
                </Field>
                <Field label="Nozzle Expansion Ratio" hint="ε (Ae/At)">
                  <NumInput value={form.nozzleExpRatio} onChange={v=>upd("nozzleExpRatio",v)} step={1} min={1} max={300} />
                </Field>
              </div>
            </Card>

            {/* MASS & TRAJECTORY */}
            <Card>
              <CardTitle>Mass Properties & Trajectory</CardTitle>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:14 }}>
                <Field label="Dry Mass" hint="kg">
                  <NumInput value={form.dryMass} onChange={v=>upd("dryMass",v)} step={10} min={1} />
                </Field>
                <Field label="Propellant Mass" hint="kg">
                  <NumInput value={form.propellantMass} onChange={v=>upd("propellantMass",v)} step={10} min={1} />
                </Field>
                <Field label="Launch Angle" hint="deg from horizontal">
                  <NumInput value={form.launchAngle} onChange={v=>upd("launchAngle",v)} step={1} min={0} max={90} />
                </Field>
              </div>
            </Card>
          </div>

          {/* ─── RIGHT COLUMN: LIVE METRICS (sticky) ─── */}
          <div style={{ position:"sticky", top:20, alignSelf:"start" }}>
            <Card style={{ marginBottom:14 }}>
              <CardTitle>Live Computed Metrics</CardTitle>
              <MetricItem label="Specific Impulse" value={m.isp.toFixed(1)} unit="s" color={ispColor} />
              <MetricItem label="Delta-V (Δv)"      value={m.dv.toFixed(0)}  unit="m/s" color={dvColor} />
              <MetricItem label="Est. Range"         value={m.range.toFixed(0)} unit="km" />
              <MetricItem label="Max Altitude"       value={m.alt.toFixed(0)}   unit="km" />
              <MetricItem label="Thrust / Weight"    value={m.twr.toFixed(2)}   unit=""   color={twrColor} />
              <MetricItem label="Mass Ratio"         value={(m.total/form.dryMass).toFixed(2)} unit="" />
              <MetricItem label="Structural Fatigue" value={m.fat.toFixed(1)}   unit="%"  color={fatColor} />
              <MetricItem label="Total Mass"         value={m.total.toFixed(0)} unit="kg" />
            </Card>

            <div style={{ background:"#eff6ff", border:`1px solid #bfdbfe`, borderRadius:8,
              padding:"12px 14px", fontSize:12, color:"#1e40af" }}>
              <div style={{ fontWeight:600, marginBottom:6, fontSize:11,
                textTransform:"uppercase", letterSpacing:".06em" }}>Δv Equation</div>
              <div style={{ fontFamily:"'IBM Plex Mono',monospace", fontSize:11, lineHeight:1.8,
                color:"#1e40af" }}>
                Δv = Isp × g₀ × ln(m₀/mf)<br/>
                = {m.isp.toFixed(0)} × 9.807 × ln({(m.total/form.dryMass).toFixed(2)})<br/>
                <span style={{ fontWeight:700 }}>= {m.dv.toFixed(0)} m/s</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── ANALYZE BUTTON ── */}
        <button onClick={analyze} disabled={loading} style={{
          width:"100%", padding:"14px 20px", background: loading ? C.slate : C.navy,
          color:"#fff", border:"none", borderRadius:8, fontSize:14, fontWeight:600,
          cursor: loading ? "not-allowed" : "pointer", transition:"background .2s",
          marginBottom:20, letterSpacing:".02em",
        }}>
          {loading
            ? "Analyzing rocket design — please wait..."
            : `Analyze${file?" Design Document +":""} Configuration`}
        </button>

        {error && (
          <div style={{ background:"#fef2f2", border:`1px solid #fecaca`, borderRadius:8,
            padding:"12px 16px", marginBottom:20, color:C.red, fontSize:13 }}>
            ⚠ {error}
          </div>
        )}

        {/* ── RESULTS ── */}
        {result && (() => {
          const sa = result.safety_assessment || {};
          const pr = result.performance_rating || {};
          const td = result.travel_distance || {};
          return (
            <div>
              {/* Executive Summary */}
              <div style={{ background:C.navy, color:"#fff", borderRadius:8,
                padding:"18px 22px", marginBottom:16 }}>
                <div style={{ fontSize:10, fontWeight:700, color:"#93c5fd",
                  letterSpacing:".12em", textTransform:"uppercase", marginBottom:8 }}>
                  Executive Summary
                </div>
                <p style={{ fontSize:14, lineHeight:1.75, margin:0 }}>{result.summary}</p>
              </div>

              {/* Advantages + Disadvantages */}
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginBottom:16 }}>
                <Card>
                  <CardTitle>Advantages</CardTitle>
                  {(result.advantages||[]).map((a,i) => (
                    <div key={i} style={{ paddingBottom:12, marginBottom:12,
                      borderBottom: i<result.advantages.length-1 ? `1px solid ${C.bg}` : "none" }}>
                      <div style={{ fontSize:13, fontWeight:600, color:C.green, marginBottom:3 }}>
                        ✓ {a.title}
                      </div>
                      <div style={{ fontSize:12, color:"#374151", lineHeight:1.65 }}>{a.detail}</div>
                    </div>
                  ))}
                </Card>
                <Card>
                  <CardTitle>Disadvantages</CardTitle>
                  {(result.disadvantages||[]).map((d,i) => (
                    <div key={i} style={{ paddingBottom:12, marginBottom:12,
                      borderBottom: i<result.disadvantages.length-1 ? `1px solid ${C.bg}` : "none" }}>
                      <div style={{ fontSize:13, fontWeight:600, color:C.red, marginBottom:3 }}>
                        ✗ {d.title}
                      </div>
                      <div style={{ fontSize:12, color:"#374151", lineHeight:1.65 }}>{d.detail}</div>
                    </div>
                  ))}
                </Card>
              </div>

              {/* Travel Distance + Safety + Performance */}
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:16, marginBottom:16 }}>

                {/* Travel Distance */}
                <Card>
                  <CardTitle>Travel Distance</CardTitle>
                  <div style={{ marginBottom:12 }}>
                    <div style={{ fontSize:30, fontWeight:600, color:C.navy,
                      fontFamily:"'IBM Plex Mono',monospace", lineHeight:1 }}>
                      {(td.estimated_range_km||0).toLocaleString()}
                    </div>
                    <div style={{ fontSize:12, color:C.muted, marginTop:2 }}>km estimated range</div>
                  </div>
                  <MetricItem label="Max Altitude" value={(td.max_altitude_km||0).toLocaleString()} unit="km" />
                  <div style={{ marginTop:10, fontSize:12, color:"#374151", lineHeight:1.65 }}>
                    <span style={{ fontWeight:600, color:C.slate }}>Orbital capability: </span>
                    {td.orbital_capability}
                  </div>
                  <div style={{ marginTop:8, fontSize:11, color:C.muted, fontStyle:"italic" }}>
                    {td.methodology}
                  </div>
                </Card>

                {/* Safety Assessment */}
                <Card>
                  <CardTitle>Safety Assessment</CardTitle>
                  <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:14 }}>
                    {sa.rating && <Badge label={sa.rating + " RISK"} color={safetyBadgeColor[sa.rating]||C.slate} />}
                    {sa.fatigue_status && <Badge label={sa.fatigue_status} color={fatigueColor[sa.fatigue_status]||C.slate} />}
                  </div>
                  <div style={{ fontSize:11, fontWeight:700, color:C.slate,
                    textTransform:"uppercase", letterSpacing:".06em", marginBottom:6 }}>Key Risks</div>
                  {(sa.key_risks||[]).map((r,i) => (
                    <div key={i} style={{ display:"flex", gap:7, marginBottom:5,
                      fontSize:12, color:"#374151", lineHeight:1.5 }}>
                      <span style={{ color:C.amber, flexShrink:0 }}>▸</span>{r}
                    </div>
                  ))}
                </Card>

                {/* Performance Ratings */}
                <Card>
                  <CardTitle>Performance Ratings</CardTitle>
                  {[
                    ["Overall",               pr.overall],
                    ["Propulsion Efficiency",  pr.propulsion_efficiency],
                    ["Structural Integrity",   pr.structural_integrity],
                    ["Mission Suitability",    pr.mission_suitability],
                  ].map(([k,v]) => <RatingBar key={k} label={k} value={v||0} />)}
                </Card>
              </div>

              {/* Recommendations */}
              {(sa.recommendations||[]).length > 0 && (
                <Card style={{ marginBottom:16 }}>
                  <CardTitle>Engineering Recommendations</CardTitle>
                  <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12 }}>
                    {sa.recommendations.map((rec,i) => (
                      <div key={i} style={{ background:"#f0f9ff", border:"1px solid #bae6fd",
                        borderRadius:6, padding:"10px 13px", fontSize:12, color:"#0c4a6e", lineHeight:1.65 }}>
                        <span style={{ fontWeight:700 }}>{i+1}. </span>{rec}
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* Design Notes */}
              {/* Design Notes */}
              {result.design_notes && (
                <Card>
                  <CardTitle>Design Analysis Notes</CardTitle>
                  <p style={{ fontSize:13, color:"#374151", lineHeight:1.75, margin:0 }}>
                    {result.design_notes}
                  </p>
                </Card>
              )}
            </div>
          );
        })()}

        {/* ═══════════════════════════════════════════════════
            DIGITAL SIGNATURE
        ═══════════════════════════════════════════════════ */}
        <div style={{
            textAlign: 'center',
            padding: '20px',
            marginTop: '40px',
            color: '#8b949e',
            fontFamily: 'monospace',
            fontSize: '0.9rem',
            borderTop: '1px dashed #cbd5e1',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '8px'
        }}>
            <span style={{ color: '#16a34a' }}>●</span> 
            Local Compute Architecture by <b>Jyotirmoy Saha</b> x <b>Rajveer Kuri</b>
        </div>

      </div>
    </>
  );
}