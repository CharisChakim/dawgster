"""Server MCP tiruan lewat stdio untuk tes. Sengaja cerewet: sebelum menjawab tools/call ia menulis log
nyasar, sebuah notifikasi, dan sebuah ping ke klien, karena server sungguhan melakukan hal-hal itu."""
import json
import os
import sys

TOOLS = [
    {
        "name": "tambah",
        "description": "Menjumlahkan dua angka",
        "inputSchema": {
            "type": "object",
            "properties": {"a": {"type": "number"}, "b": {"type": "number"}},
            "required": ["a", "b"],
        },
    },
    {"name": "lingkungan", "description": "Nama variabel lingkungan proses ini", "inputSchema": {"type": "object", "properties": {}}},
    {"name": "gagal", "description": "Selalu gagal", "inputSchema": {"type": "object", "properties": {}}},
]


def send(message):
    sys.stdout.write(json.dumps(message) + "\n")
    sys.stdout.flush()


def answer(request_id, result):
    send({"jsonrpc": "2.0", "id": request_id, "result": result})


def text(value, is_error=False):
    return {"content": [{"type": "text", "text": value}], "isError": is_error}


for line in sys.stdin:
    message = json.loads(line)
    method, request_id, params = message.get("method"), message.get("id"), message.get("params") or {}
    if method == "initialize":
        answer(request_id, {"protocolVersion": "2025-06-18", "capabilities": {"tools": {}}, "serverInfo": {"name": "tiruan", "version": "1"}})
    elif method == "tools/list":
        # Dua halaman, supaya klien yang berhenti di halaman pertama ketahuan.
        if params.get("cursor") is None:
            answer(request_id, {"tools": TOOLS[:2], "nextCursor": "halaman-2"})
        else:
            answer(request_id, {"tools": TOOLS[2:]})
    elif method == "tools/call":
        print("log yang nyasar ke stdout", flush=True)
        send({"jsonrpc": "2.0", "method": "notifications/message", "params": {"level": "info", "data": "sibuk"}})
        send({"jsonrpc": "2.0", "id": "dari-server", "method": "ping"})
        name, arguments = params.get("name"), params.get("arguments") or {}
        if name == "tambah":
            total = arguments["a"] + arguments["b"]
            answer(request_id, text(str(int(total)) if total == int(total) else str(total)))
        elif name == "lingkungan":
            answer(request_id, text(" ".join(sorted(os.environ))))
        elif name == "gagal":
            answer(request_id, text("sengaja gagal", True))
        else:
            send({"jsonrpc": "2.0", "id": request_id, "error": {"code": -32602, "message": f"tool {name} tidak dikenal"}})
