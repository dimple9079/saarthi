"""Provider-independent LLM adapter.

Any OpenAI-compatible chat-completions endpoint works (for example a local Ollama server,
Groq, OpenRouter, Google Gemini's OpenAI-compatible endpoint, or OpenAI). Configure with:
  SAARTHI_LLM_PROVIDER=openai_compatible
  SAARTHI_LLM_BASE_URL=https://.../v1
  SAARTHI_LLM_API_KEY=...        (server-side only; never sent to the browser)
  SAARTHI_LLM_MODEL=...
With SAARTHI_LLM_PROVIDER=none (default) the AI Teacher reports itself unavailable and the rest
of the app keeps working.
"""
from dataclasses import dataclass
from typing import Literal, Protocol

import httpx

from app.config import get_settings


class LLMUnavailable(Exception):
    pass


class LLMRateLimited(LLMUnavailable):
    """Raised when the upstream AI provider returns HTTP 429 (rate limit/quota) or times out."""

    def __init__(self, message: str, *, reason: str = "rate_limit"):
        super().__init__(message)
        self.reason = reason


BUSY_MESSAGES: dict[str, str] = {
    "en": "AI service is temporarily busy. Please try again in 30 seconds, or continue using the deterministic STEM Solver and Braille tools.",
    "hi": "AI सेवा अभी अस्थायी रूप से व्यस्त है। कृपया 30 सेकंड बाद दोबारा प्रयास करें, या डिटरमिनिस्टिक STEM सॉल्वर और ब्रेल टूल्स का उपयोग जारी रखें।",
    "hinglish": "AI service abhi temporarily busy hai. Kripya 30 seconds baad dobara try karein, ya deterministic STEM Solver aur Braille tools use karte rahein.",
    "mr": "AI सेवा तात्पुरती व्यस्त आहे. कृपया 30 सेकंदांनी पुन्हा प्रयत्न करा, किंवा डिटरमिनिस्टिक STEM सॉल्व्हर आणि ब्रेल साधने वापरत राहा.",
}


def busy_message(language: str = "en") -> str:
    return BUSY_MESSAGES.get(language, BUSY_MESSAGES["en"])


@dataclass
class ChatMessage:
    role: str  # system | user | assistant
    content: str | list[dict[str, object]]


class LLMProvider(Protocol):
    name: str

    def complete(self, messages: list[ChatMessage], max_tokens: int = 600) -> str: ...


class DisabledProvider:
    name = "none"

    def complete(self, messages: list[ChatMessage], max_tokens: int = 600) -> str:
        raise LLMUnavailable("No AI provider is configured.")


class OpenAICompatibleProvider:
    def __init__(self, base_url: str, api_key: str, model: str, timeout: float):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout = timeout
        self.name = f"openai_compatible:{model}"

    def complete(self, messages: list[ChatMessage], max_tokens: int = 600) -> str:
        payload: dict[str, object] = {
            "model": self.model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "temperature": 0.2,
            "max_tokens": max_tokens,
        }
        # Google Gemini's OpenAI-compatible endpoint rejects frequency_penalty with HTTP 400.
        if "generativelanguage.googleapis.com" not in self.base_url:
            payload["frequency_penalty"] = 0.5
        try:
            r = httpx.post(
                f"{self.base_url}/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"} if self.api_key else {},
                json=payload,
                timeout=self.timeout,
            )
        except httpx.TimeoutException as e:
            raise LLMRateLimited(f"AI provider timed out: {type(e).__name__}", reason="timeout") from e
        except httpx.HTTPError as e:
            raise LLMUnavailable(f"AI provider request failed: {type(e).__name__}") from e
        if r.status_code == 429:
            raise LLMRateLimited("AI provider returned HTTP 429", reason="rate_limit")
        if r.status_code >= 400:
            raise LLMUnavailable(f"AI provider returned HTTP {r.status_code}")
        try:
            text = r.json()["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as e:
            raise LLMUnavailable("AI provider returned an unexpected response") from e
        if not isinstance(text, str) or not text.strip():
            raise LLMUnavailable("AI provider returned an empty response")
        return text.strip()


_override: LLMProvider | None = None


def set_provider_override(p: LLMProvider | None) -> None:
    """Used by tests to inject a provider."""
    global _override
    _override = p


ModelTier = Literal["default", "fast", "reasoning"]


def get_provider(tier: ModelTier = "default") -> LLMProvider:
    if _override is not None:
        return _override
    s = get_settings()
    if s.llm_provider == "openai_compatible" and s.llm_base_url:
        if tier == "fast":
            model = s.llm_fast_model or s.llm_model
        elif tier == "reasoning":
            model = s.llm_reasoning_model or s.llm_model
        else:
            model = s.llm_model
        if model:
            return OpenAICompatibleProvider(s.llm_base_url, s.llm_api_key, model, s.llm_timeout_seconds)
    return DisabledProvider()
