from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # No default on purpose: a missing DATABASE_URL should stop the app at startup.
    database_url: str


settings = Settings()
