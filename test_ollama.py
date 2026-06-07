import httpx

# Update this line:
MODEL_NAME = "llama3.1:8b" 

payload = {
    "model": MODEL_NAME,
    "prompt": "Say 'System is online' and nothing else.",
    "stream": False
}

try:
    response = httpx.post("http://127.0.0.1:11434/api/generate", json=payload, timeout=60000 )
    response.raise_for_status()
    print("Ollama Response:", response.json().get("response"))
except Exception as e:
    print("Test Failed:", e)