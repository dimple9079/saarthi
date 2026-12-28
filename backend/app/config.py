from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="SAARTHI_", extra="ignore")

    database_url: str = "postgresql+psycopg://saarthi:saarthi_dev@localhost:5432/saarthi"
    # Must be overridden in any deployed environment.
    secret_key: str = "dev-only-insecure-secret-change-me"
    access_token_minutes: int = 15
    refresh_token_days: int = 30  # absolute session lifetime
    refresh_idle_days: int = 7  # idle expiry between refreshes
    refresh_grace_seconds: int = 15  # lost-response retry window for just-rotated tokens
    cookie_secure: bool = False
    cookie_name: str = "saarthi_session"
    refresh_cookie_name: str = "saarthi_refresh"
    frontend_dist: str = "../frontend/dist"
    environment: str = "development"  # development | test | production
    trust_proxy_headers: bool = False
    # New accounts allowed per client address per hour (limits automated sign-up abuse).
    register_max_per_ip_per_hour: int = 20
    # Hosted-preview only: some preview proxies drop cookies. When true, sign-in also returns the session token in
    # an X-Session-Token header and the API accepts "Authorization: Bearer". The frontend keeps it in memory only.
    allow_bearer_tokens: bool = False
    log_level: str = "INFO"

    # AI Teacher (optional). See app/ai/llm.py.
    llm_provider: str = "none"  # none | openai_compatible
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = ""
    llm_timeout_seconds: float = 60.0
    # Hindi/Hinglish AI explanations stay off until the configured model has been checked for them.
    # When off, students get the approved lesson passages instead of an unverified generated answer.
    llm_non_english_verified: bool = False


INSECURE_SECRET = "dev-only-insecure-secret-change-me"


def production_problems(s: "Settings") -> list[str]:
    """Settings that must never reach production. The app refuses to start if any are present."""
    problems = []
    if s.secret_key == INSECURE_SECRET or len(s.secret_key) < 32:
        problems.append("SAARTHI_SECRET_KEY must be set to a random value of at least 32 characters.")
    if not s.cookie_secure:
        problems.append("SAARTHI_COOKIE_SECURE must be true (HTTPS only).")
    if "saarthi_dev" in s.database_url:
        problems.append("SAARTHI_DATABASE_URL still uses the development password.")
    if s.llm_non_english_verified:
        problems.append("SAARTHI_LLM_NON_ENGLISH_VERIFIED must stay false until Hindi/Hinglish output is reviewed.")
    if s.allow_bearer_tokens:
        problems.append("SAARTHI_ALLOW_BEARER_TOKENS is for the hosted preview only; use the HttpOnly cookie in production.")
    return problems


@lru_cache
def get_settings() -> Settings:
    return Settings()
