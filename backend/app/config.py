from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="SAARTHI_", extra="ignore")

    database_url: str = "postgresql+psycopg://saarthi:saarthi_dev@localhost:5432/saarthi"
    # Must be overridden in any deployed environment.
    secret_key: str = "dev-only-insecure-secret-change-me"
    access_token_minutes: int = 60 * 12
    cookie_secure: bool = False
    cookie_name: str = "saarthi_session"
    frontend_dist: str = "../frontend/dist"
    environment: str = "development"

    # AI Teacher (optional). See app/ai/llm.py.
    llm_provider: str = "none"  # none | openai_compatible
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = ""
    llm_timeout_seconds: float = 60.0
    # Hindi/Hinglish AI explanations stay off until the configured model has been checked for them.
    # When off, students get the approved lesson passages instead of an unverified generated answer.
    llm_non_english_verified: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
