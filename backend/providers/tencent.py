"""Tencent's OpenAI-compatible tool protocol; credentials stay on the server."""
import json
import os
import urllib.request


class Tencent:
    def __init__(self):
        self.base = os.getenv("TENCENT_API_BASE", "").rstrip("/")
        self.key = os.getenv("TENCENT_API_KEY", "")
        self.model = os.getenv("TENCENT_MODEL", "")

    @property
    def configured(self):
        return bool(self.base and self.key and self.model)

    def complete(self, messages, tools):
        if not self.configured:
            raise ValueError("Configure TENCENT_API_BASE, TENCENT_API_KEY and TENCENT_MODEL")
        if not self.base.startswith("https://"):
            raise ValueError("Tencent API base must use HTTPS")
        url = self.base if self.base.endswith("/chat/completions") else self.base + "/chat/completions"
        payload = {"model": self.model, "messages": messages, "tools": tools,
                   "tool_choice": "auto", "temperature": .1, "max_tokens": 650}
        request = urllib.request.Request(url, json.dumps(payload).encode(),
            {"Authorization": "Bearer " + self.key, "Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=25) as response:
            data = json.loads(response.read(1024 * 1024))
        message = data["choices"][0]["message"]
        if not isinstance(message, dict):
            raise ValueError("Provider returned an invalid message")
        return message, data.get("usage")
