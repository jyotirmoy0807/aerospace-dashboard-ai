Welcome Astrakshaya Family. Now this is the description of how this works and how to set it up.

Here is the master documentation for our Aerospace Performance Analysis System. You can copy and paste this directly into your GitHub README.md, or send it straight to the team chat so nobody has to guess how to boot the engines.

🚀 Aerospace AI Dashboard: Local Compute Architecture
Engineered by Jyotirmoy Saha & Rajveer Kuri

This is a fully air-gapped, multi-physics rocket analysis tool powered by a massive 33-billion parameter local AI model. It takes vehicle configuration data, runs Tsiolkovsky and structural physics calculations, and feeds the metrics into a local LLM to generate a comprehensive engineering, safety, and performance report.

Everything runs 100% locally on your hardware. No cloud APIs, no data leaks, no internet required once set up.

🧠 How It Works (The Architecture)
This system is built on three interconnected pillars:

The Frontend (React + Vite): A high-speed, interactive UI that captures propulsion parameters, payload mass, and design documents. It instantly computes live physics metrics (Δv, Thrust-to-Weight, Fatigue, Range).

The Backend Bridge (Python + FastAPI): A local server running on port 8000. It receives the frontend data, processes the complex math, and constructs a highly structured engineering prompt.

The AI Brain (Ollama + DeepSeek-Coder:33b): The heavy-lifter. FastAPI sends the prompt to an 18GB, 33-billion parameter neural network running locally. The AI evaluates the physics and returns a strict JSON engineering report.

⚠️ Hardware Warning: The "VRAM Trap"
This tool runs deepseek-coder:33b. It is incredibly intelligent but requires heavy compute.

It needs to load an 18GB model into memory.

If your GPU has 8GB of VRAM (like an RTX 4060), the remaining 10GB will overflow into your system RAM.

Expect generation times of 2 to 5 minutes. When you click "Analyze", let the hardware cook. Do not refresh the page.

🛠️ Phase 1: First-Time Setup (Do This Once)
Before you can run the dashboard, your local machine needs the core engines installed.

1. Install the Prerequisites:

Python 3.12+ (Ensure you check the "Add Python to PATH" box during installation).

Node.js (For the React frontend).

Ollama (Download from ollama.com).

2. Download the AI Brain:
Open your terminal and pull the massive 18GB model. This will take a while depending on your Wi-Fi:

Bash
ollama pull deepseek-coder:33b
3. Install Project Dependencies:
Open a terminal in the root folder of this project and run the following commands to install the Python and React modules:

Bash
# Install Python backend dependencies
pip install fastapi uvicorn httpx python-multipart pydantic

# Install React frontend dependencies
cd aerospace-dashboard
npm install
🚀 Phase 2: Daily Launch Sequence
Because this is a multi-engine local architecture, you cannot just click a single .exe. All three systems must be running simultaneously. You have two options to boot the system:

Option A: The Automated Startup Script (Recommended)
If you are on Windows, simply double-click the Start_Dashboard.bat file in the root folder. It will automatically wake up the AI, start the Python server, and launch the React UI in your browser. (Note: Leave the terminal windows open in the background!)

Option B: The Manual 3-Terminal Boot
If you prefer the terminal or are on Linux/Mac, open three separate terminal windows:

Terminal 1 (Wake the AI):

Bash
ollama run deepseek-coder:33b
(Wait until you see the >>> prompt).

Terminal 2 (Start the Python Server):

Bash
# Navigate to the main project folder
python -m uvicorn rocket_api:app --reload --port 8000
(Wait until it says Application startup complete).

Terminal 3 (Launch the Dashboard):

Bash
# Navigate to the aerospace-dashboard folder
npm run dev
Finally, open your browser to http://localhost:5173, enter your rocket parameters, and click Analyze.