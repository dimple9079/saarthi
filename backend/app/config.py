from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="SAARTHI_", extra="ignore")

    database_url: str = "postgresql+psycopg://saarthi:saarthi_dev@localhost:5432/saarthi"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_postgres_driver(cls, v: object) -> object:
        # Cloud providers (Neon, Render, Railway) commonly emit postgres:// or postgresql://,
        # which makes SQLAlchemy look for psycopg2 instead of the installed psycopg v3 driver.
        if isinstance(v, str):
            if v.startswith("postgres://"):
                return "postgresql+psycopg://" + v[len("postgres://"):]
            if v.startswith("postgresql://"):
                return "postgresql+psycopg://" + v[len("postgresql://"):]
        return v
    # Must be overridden in any deployed environment.
    secret_key: str = "dev-only-insecure-secret-change-me"
    demo_password: str = "saarthi-demo-2026"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    refresh_idle_days: int = 7
    refresh_grace_seconds: int = 15
    cookie_secure: bool = False
    cookie_name: str = "saarthi_session"
    refresh_cookie_name: str = "saarthi_refresh"
    frontend_dist: str = "../frontend/dist"
    environment: str = "development"
    trust_proxy_headers: bool = False
    register_max_per_ip_per_hour: int = 20
    allow_bearer_tokens: bool = False
    log_level: str = "INFO"

    # Comma-separated, operator-vetted reviewer account emails. Only these accounts
    # may create records attributed to an independent subject teacher.
    independent_reviewer_emails: str = ""
    # Comma-separated operator subject-scope assignments: "email:physics|mathematics,other@org:chemistry".
    # Independent approvals and difficulty classifications require explicit scope for the topic's subject.
    independent_reviewer_subjects: str = ""

    llm_provider: str = "none"
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = ""
    # Optional task-based model-tier overrides (fall back to llm_model when empty).
    llm_fast_model: str = ""
    llm_reasoning_model: str = ""
    llm_timeout_seconds: float = 60.0
    llm_non_english_verified: bool = False
    # Comma-separated reviewed non-English language codes (subset of: hi, hinglish).
    # Production requires an explicit llm_non_english_review_ref documenting the human/eval review.
    llm_verified_non_english_languages: str = ""
    llm_non_english_review_ref: str = ""


INSECURE_SECRET = "dev-only-insecure-secret-change-me"
INSECURE_DEMO_PASSWORD = "saarthi-demo-2026"
SUPPORTED_NON_ENGLISH_LLM_LANGUAGES = frozenset({"hi", "hinglish"})


def verified_non_english_languages(s: "Settings") -> set[str]:
    """Return the explicitly reviewed non-English AI explanation languages enabled by config."""
    explicit = {
        code.strip().lower()
        for code in s.llm_verified_non_english_languages.split(",")
        if code.strip()
    } & SUPPORTED_NON_ENGLISH_LLM_LANGUAGES
    if explicit:
        return explicit
    if s.llm_non_english_verified:
        return set(SUPPORTED_NON_ENGLISH_LLM_LANGUAGES)
    return set()


def production_problems(s: "Settings") -> list[str]:
    """Settings that must never reach production. The app refuses to start if any are present."""
    problems = []
    if s.secret_key == INSECURE_SECRET or len(s.secret_key) < 32:
        problems.append("SAARTHI_SECRET_KEY must be set to a random value of at least 32 characters.")
    if s.demo_password == INSECURE_DEMO_PASSWORD or len(s.demo_password) < 16:
        problems.append("SAARTHI_DEMO_PASSWORD must be changed to a unique value of at least 16 characters.")
    if not s.cookie_secure:
        problems.append("SAARTHI_COOKIE_SECURE must be true (HTTPS only).")
    if "saarthi_dev" in s.database_url:
        problems.append("SAARTHI_DATABASE_URL still uses the development password.")
    raw_non_en = {
        code.strip().lower()
        for code in s.llm_verified_non_english_languages.split(",")
        if code.strip()
    }
    unsupported_non_en = sorted(raw_non_en - SUPPORTED_NON_ENGLISH_LLM_LANGUAGES)
    if unsupported_non_en:
        problems.append(
            f"SAARTHI_LLM_VERIFIED_NON_ENGLISH_LANGUAGES contains unsupported code(s): {', '.join(unsupported_non_en)}."
        )
    if s.llm_non_english_verified or raw_non_en:
        if not s.llm_non_english_review_ref.strip():
            problems.append(
                "Enabling non-English AI explanations requires SAARTHI_LLM_NON_ENGLISH_REVIEW_REF "
                "pointing to the completed review/evaluation record."
            )
        if s.llm_provider == "none":
            problems.append(
                "Non-English AI verification flags are enabled while SAARTHI_LLM_PROVIDER is 'none'."
            )
    if s.allow_bearer_tokens:
        problems.append("SAARTHI_ALLOW_BEARER_TOKENS is for the hosted preview only; use the HttpOnly cookie in production.")
    return problems


@lru_cache
def get_settings() -> Settings:
    return Settings()
