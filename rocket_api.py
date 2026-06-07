"""
Rocket Performance Analysis API
================================
Backend server for the Rocket Analyzer tool.

SETUP
-----
1. Install dependencies:
   pip install fastapi uvicorn anthropic python-multipart


2. Run the server:
   uvicorn rocket_api:app --reload --port 8000

3. API will be live at: http://localhost:8000
   Swagger docs at:     http://localhost:8000/docs

ENDPOINTS
---------
POST /analyze   — Full rocket analysis (file + form data)
GET  /health    — Health check
GET  /precompute — Quick physics-only calculation (no AI)
"""

import math
import json
import base64
import logging
from typing import Optional

import httpx
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ─────────────────────────────────────────────────────────────
#  CONSTANTS
# ─────────────────────────────────────────────────────────────
G0       = 9.80665   # m/s²  — standard gravity
OF_OPT   = 2.56      # —     — optimal O/F ratio (RP-1 / LOX)
ISP_MAX  = 358.0     # s     — peak specific impulse
ISP_VAC  = 380.0     # s     — vacuum Isp
F_MAX    = 180.0     # Hz    — structural resonance limit
ALPHA    = 0.08      # Hz/kN — thrust → vibration coefficient
BETA     = 12.0      # Hz/°  — gimbal → vibration coefficient

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("rocket_api")

# ─────────────────────────────────────────────────────────────
#  PHYSICS ENGINE
# ─────────────────────────────────────────────────────────────

def estimate_isp(of_ratio: float, vacuum: bool = False) -> float:
    """
    Estimate specific impulse for RP-1/LOX propellant combination.
    Uses a Gaussian fit centred at the optimal O/F ratio.
    """
    base = ISP_VAC if vacuum else ISP_MAX
    dev  = (of_ratio - OF_OPT) / OF_OPT
    return base * math.exp(-1.8 * dev ** 2)


def tsiolkovsky(isp: float, m0: float, mf: float) -> float:
    """
    Tsiolkovsky rocket equation:  Δv = Isp × g₀ × ln(m₀ / mf)

    Args:
        isp : specific impulse (s)
        m0  : initial (wet) mass  (kg)
        mf  : final  (dry) mass   (kg)
    Returns:
        delta-v in m/s
    """
    if mf <= 0 or m0 <= mf:
        return 0.0
    return isp * G0 * math.log(m0 / mf)


def ballistic_range(delta_v: float, launch_angle_deg: float = 45.0) -> float:
    """
    Vacuum ballistic range estimate (flat-Earth, no drag).
    R = v² × sin(2θ) / g   (km)
    """
    theta = math.radians(launch_angle_deg)
    return (delta_v ** 2 * math.sin(2 * theta)) / G0 / 1000


def max_altitude(delta_v: float) -> float:
    """
    Approximate apogee altitude using energy conservation.
    h ≈ v² / (2g)   (km),  capped at GEO (~35 786 km)
    """
    if delta_v <= 0:
        return 0.0
    return min((delta_v ** 2) / (2 * G0) / 1000, 36_000.0)


def thrust_to_weight(thrust_kn: float, total_mass_kg: float) -> float:
    """T/W = F / (m × g₀)"""
    if total_mass_kg <= 0:
        return 0.0
    return (thrust_kn * 1_000) / (total_mass_kg * G0)


def structural_fatigue(thrust_kn: float, gimbal_deg: float) -> float:
    """
    Payload-mount fatigue index.
    f(T, θ) = α·T + β·θ   →   F = (f / f_max) × 100 %
    """
    f = ALPHA * thrust_kn + BETA * gimbal_deg
    return min((f / F_MAX) * 100.0, 100.0)


def fuel_mass_flow(thrust_kn: float, isp: float) -> float:
    """ṁ = F / (Isp × g₀)   (kg/s)"""
    if isp <= 0:
        return 0.0
    return (thrust_kn * 1_000) / (isp * G0)


def chamber_pressure_estimate(thrust_kn: float, nozzle_exp_ratio: float) -> float:
    """
    Rough chamber pressure estimate via nozzle area ratio (simplified).
    Returns value in MPa.
    """
    # Empirical fit: Pc ≈ Thrust(kN) / (2.5 × ε^0.3) for typical engines
    if nozzle_exp_ratio <= 0:
        return 0.0
    return (thrust_kn / (2.5 * nozzle_exp_ratio ** 0.3)) / 100.0


def full_physics(
    fuel_ratio: float,
    gimbal_deg: float,
    thrust_kn: float,
    dry_mass_kg: float,
    propellant_mass_kg: float,
    nozzle_exp_ratio: float,
    launch_angle_deg: float,
    vacuum: bool = False,
) -> dict:
    """
    Run the complete multi-physics chain and return a dict of all metrics.
    """
    total_mass = dry_mass_kg + propellant_mass_kg
    isp        = estimate_isp(fuel_ratio, vacuum)
    dv         = tsiolkovsky(isp, total_mass, dry_mass_kg)
    range_km   = ballistic_range(dv, launch_angle_deg)
    alt_km     = max_altitude(dv)
    twr        = thrust_to_weight(thrust_kn, total_mass)
    fatigue    = structural_fatigue(thrust_kn, gimbal_deg)
    mdot       = fuel_mass_flow(thrust_kn, isp)
    pc         = chamber_pressure_estimate(thrust_kn, nozzle_exp_ratio)
    mass_ratio = (total_mass / dry_mass_kg) if dry_mass_kg > 0 else 0.0
    burn_time  = (propellant_mass_kg / mdot) if mdot > 0 else 0.0

    # Vibration frequency (multi-physics chain)
    vib_freq   = min(ALPHA * thrust_kn + BETA * gimbal_deg, F_MAX)

    return {
        "isp_s":              round(isp, 2),
        "delta_v_ms":         round(dv, 1),
        "range_km":           round(range_km, 1),
        "max_altitude_km":    round(alt_km, 1),
        "thrust_to_weight":   round(twr, 3),
        "mass_ratio":         round(mass_ratio, 3),
        "structural_fatigue_pct": round(fatigue, 2),
        "total_mass_kg":      round(total_mass, 1),
        "mass_flow_rate_kgs": round(mdot, 2),
        "burn_time_s":        round(burn_time, 1),
        "est_chamber_pressure_MPa": round(pc, 2),
        "vibration_freq_hz":  round(vib_freq, 2),
        "fatigue_equation":   f"f(T,θ) = {ALPHA}×{thrust_kn} + {BETA}×{gimbal_deg} = {vib_freq:.2f} Hz",
        "delta_v_equation":   f"Δv = {isp:.1f}×9.807×ln({mass_ratio:.2f}) = {dv:.0f} m/s",
    }


# ─────────────────────────────────────────────────────────────
#  FASTAPI APPLICATION
# ─────────────────────────────────────────────────────────────

app = FastAPI(
    title="Rocket Performance Analysis API",
    description="Multi-physics propulsion analysis with AI-powered engineering assessment.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],        # tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# ─── Response models ──────────────────────────────────────────

class PhysicsResult(BaseModel):
    isp_s: float
    delta_v_ms: float
    range_km: float
    max_altitude_km: float
    thrust_to_weight: float
    mass_ratio: float
    structural_fatigue_pct: float
    total_mass_kg: float
    mass_flow_rate_kgs: float
    burn_time_s: float
    est_chamber_pressure_MPa: float
    vibration_freq_hz: float
    fatigue_equation: str
    delta_v_equation: str


class AnalysisResponse(BaseModel):
    status: str
    vehicle_name: str
    mission_type: str
    physics: dict
    analysis: dict


# ─────────────────────────────────────────────────────────────
#  ENDPOINTS
# ─────────────────────────────────────────────────────────────

@app.get("/health")
def health_check():
    """Simple health check."""
    return {"status": "ok", "service": "Rocket Analysis API", "version": "1.0.0"}


@app.get("/precompute")
def precompute(
    fuel_ratio:        float = 2.56,
    gimbal_angle:      float = 2.0,
    thrust_kn:         float = 1000.0,
    dry_mass_kg:       float = 500.0,
    propellant_mass_kg:float = 2000.0,
    nozzle_exp_ratio:  float = 20.0,
    launch_angle_deg:  float = 45.0,
    vacuum:            bool  = False,
):
    """
    Fast physics-only computation — no AI, returns instantly.
    Useful for live UI updates.
    """
    return full_physics(
        fuel_ratio, gimbal_angle, thrust_kn,
        dry_mass_kg, propellant_mass_kg,
        nozzle_exp_ratio, launch_angle_deg, vacuum,
    )


@app.post("/analyze", response_model=AnalysisResponse)
async def analyze(
    # ── Vehicle info ──
    vehicle_name:       str   = Form(""),
    mission_type:       str   = Form("LEO"),
    # ── Propulsion ──
    fuel_ratio:         float = Form(..., description="Oxidizer / Fuel mass ratio"),
    gimbal_angle:       float = Form(..., description="Engine gimbal angle in degrees"),
    thrust_kn:          float = Form(..., description="Engine thrust in kN"),
    nozzle_exp_ratio:   float = Form(20.0, description="Nozzle area expansion ratio"),
    # ── Mass & trajectory ──
    dry_mass_kg:        float = Form(500.0,  description="Dry (structural) mass in kg"),
    propellant_mass_kg: float = Form(2000.0, description="Propellant mass in kg"),
    launch_angle_deg:   float = Form(45.0,   description="Launch angle from horizontal"),
    vacuum_isp:         bool  = Form(False,  description="Use vacuum Isp instead of sea-level"),
    # ── Optional file ──
    design_file: Optional[UploadFile] = File(None, description="Rocket design image or PDF"),
):
    """
    Full rocket analysis: physics computation + AI engineering assessment.

    - Accepts an optional uploaded design document (image or PDF).
    - Runs the complete multi-physics chain (Tsiolkovsky, vibration, fatigue).
    
    """

    # ── 1. Compute physics ────────────────────────────────────
    phys = full_physics(
        fuel_ratio, gimbal_angle, thrust_kn,
        dry_mass_kg, propellant_mass_kg,
        nozzle_exp_ratio, launch_angle_deg, vacuum_isp,
    )
    logger.info(
        "Physics computed — Δv=%.0f m/s  range=%.0f km  T/W=%.2f",
        phys["delta_v_ms"], phys["range_km"], phys["thrust_to_weight"],
    )

    # ── 2. Build Claude message ───────────────────────────────
    message_content = []

    if design_file is not None:
        file_bytes = await design_file.read()
        if len(file_bytes) > 20 * 1024 * 1024:   # 20 MB guard
            raise HTTPException(status_code=413, detail="File too large (max 20 MB)")

        b64  = base64.b64encode(file_bytes).decode("utf-8")
        mime = design_file.content_type or "image/png"

        if mime == "application/pdf":
            message_content.append({
                "type": "document",
                "source": {"type": "base64", "media_type": "application/pdf", "data": b64},
            })
        elif mime.startswith("image/"):
            valid_mime = mime if mime in ("image/jpeg","image/png","image/gif","image/webp") else "image/png"
            message_content.append({
                "type": "image",
                "source": {"type": "base64", "media_type": valid_mime, "data": b64},
            })
        else:
            logger.warning("Unsupported file type %s — skipping attachment", mime)

    has_file = len(message_content) > 0
    total    = dry_mass_kg + propellant_mass_kg

    prompt = f"""You are a senior aerospace engineer. Perform a rigorous engineering analysis of the rocket configuration below.{" The uploaded design document is attached." if has_file else ""}

VEHICLE CONFIGURATION
  Name            : {vehicle_name or "Unnamed Vehicle"}
  Mission Type    : {mission_type}
  O/F Ratio       : {fuel_ratio}
  Gimbal Angle    : {gimbal_angle} °
  Thrust          : {thrust_kn} kN
  Nozzle ε        : {nozzle_exp_ratio}:1
  Dry Mass        : {dry_mass_kg} kg
  Propellant Mass : {propellant_mass_kg} kg
  Total Mass      : {total} kg
  Launch Angle    : {launch_angle_deg} °

COMPUTED MULTI-PHYSICS METRICS
  Specific Impulse         : {phys["isp_s"]} s
  Delta-V (Tsiolkovsky)    : {phys["delta_v_ms"]} m/s
  Estimated Surface Range  : {phys["range_km"]} km
  Maximum Altitude         : {phys["max_altitude_km"]} km
  Thrust / Weight Ratio    : {phys["thrust_to_weight"]}
  Mass Ratio               : {phys["mass_ratio"]}
  Structural Fatigue Index : {phys["structural_fatigue_pct"]} %
  Vibration Frequency      : {phys["vibration_freq_hz"]} Hz
  Mass Flow Rate           : {phys["mass_flow_rate_kgs"]} kg/s
  Burn Time                : {phys["burn_time_s"]} s
  Est. Chamber Pressure    : {phys["est_chamber_pressure_MPa"]} MPa

Return ONLY a valid JSON object — no markdown fences, no prose:
{{
  "summary": "2-3 sentence executive summary covering overall suitability for the mission",
  "advantages": [
    {{"title": "concise title", "detail": "2-sentence technical explanation"}}
  ],
  "disadvantages": [
    {{"title": "concise title", "detail": "2-sentence technical explanation"}}
  ],
  "travel_distance": {{
    "estimated_range_km": {phys["range_km"]},
    "max_altitude_km": {phys["max_altitude_km"]},
    "orbital_capability": "describe what orbit or mission profile is realistically achievable",
    "methodology": "brief statement of the calculation basis"
  }},
  "safety_assessment": {{
    "rating": "LOW or MEDIUM or HIGH or CRITICAL",
    "fatigue_status": "NOMINAL or CAUTION or CRITICAL",
    "key_risks": ["risk 1", "risk 2", "risk 3"],
    "recommendations": ["engineering recommendation 1", "recommendation 2", "recommendation 3"]
  }},
  "performance_rating": {{
    "overall": 7,
    "propulsion_efficiency": 8,
    "structural_integrity": 7,
    "mission_suitability": 6
  }},
  "design_notes": "{"Specific observations from the uploaded design document" if has_file else "Configuration assessment based on provided parameters"}"
}}"""

    message_content.append({"type": "text", "text": prompt})

  # ── 3. Call Local Ollama ────────────────────────────────────────
    ollama_payload = {
        "model": "deepseek-coder:33b",
        "prompt": prompt,
        "format": "json",
        "stream": False,
        "options": {
            "temperature": 0.1,
            "num_predict": 1024
        }
    }
    try:
        async with httpx.AsyncClient() as client:
            response = await client.post(
                "http://127.0.0.1:11434/api/generate",
                json=ollama_payload,
                timeout=60000.0
            )
            response.raise_for_status()
            ai_data = response.json()
            raw_text = ai_data.get("response", "").strip()

    except httpx.RequestError as exc:
        logger.error("Local Inference error: %s", repr(exc))
        raise HTTPException(status_code=502, detail=f"Local AI analysis failed: {repr(exc)}")

    try:
        ai_result = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        logger.error("JSON parse error: %s\nRaw: %s", exc, raw_text[:500])
        raise HTTPException(status_code=500, detail="Local AI returned malformed JSON")

    logger.info("Analysis complete — safety=%s", ai_result.get("safety_assessment", {}).get("rating"))

    return AnalysisResponse(
        status="ok",
        vehicle_name=vehicle_name or "Unnamed Vehicle",
        mission_type=mission_type,
        physics=phys,
        analysis=ai_result,
    )

# ─────────────────────────────────────────────────────────────
#  ENTRY POINT
# ─────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=False)
