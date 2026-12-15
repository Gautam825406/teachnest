"""Per-tenant Cashfree credentials.

Follows provider_keys.py exactly: keys saved from the admin panel are
stored Fernet-encrypted in ``tenant_cashfree_credentials`` (one row per
tenant) and take precedence over the global CASHFREE_APP_ID /
CASHFREE_SECRET_KEY environment variables. The raw keys are never stored
in plaintext, never logged, never returned — only a masked app-id
preview is ever exposed (see tenant_cashfree_status).
"""
from sqlalchemy.orm import Session

from . import config as cfg
from .models import TenantCashfreeCredential
from .provider_keys import decrypt_value, mask_key


def resolve_tenant_cashfree(db: Session, tenant_id: int) -> tuple[str, str, str]:
    """(app_id, secret, env) for a tenant: DB row first, env fallback.

    env is "sandbox" or "prod" (lowercase). Returns ("", "", env) when
    nothing is configured anywhere.
    """
    row = (
        db.query(TenantCashfreeCredential)
        .filter(TenantCashfreeCredential.tenant_id == tenant_id)
        .first()
    )
    if row is not None:
        app_id = decrypt_value(row.encrypted_app_id or "")
        secret = decrypt_value(row.encrypted_secret or "")
        if app_id and secret:
            return app_id, secret, (row.environment or "sandbox").lower()
    env_app_id = cfg.cashfree_app_id()
    env_secret = cfg.cashfree_secret_key()
    if env_app_id and env_secret:
        return env_app_id, env_secret, cfg.cashfree_env().lower()
    return "", "", cfg.cashfree_env().lower()


def tenant_cashfree_configured(db: Session, tenant_id: int) -> bool:
    app_id, secret, _env = resolve_tenant_cashfree(db, tenant_id)
    return bool(app_id and secret)


def tenant_cashfree_status(db: Session, tenant_id: int) -> dict:
    """Status for a tenant: configured, source (db|env|none), environment,
    masked app-id preview. Never contains a full key."""
    row = (
        db.query(TenantCashfreeCredential)
        .filter(TenantCashfreeCredential.tenant_id == tenant_id)
        .first()
    )
    if row is not None:
        app_id = decrypt_value(row.encrypted_app_id or "")
        secret = decrypt_value(row.encrypted_secret or "")
        if app_id and secret:
            return {
                "configured": True,
                "source": "db",
                "environment": (row.environment or "sandbox").lower(),
                "masked_app_id": mask_key(app_id),
            }
    env_app_id = cfg.cashfree_app_id()
    env_secret = cfg.cashfree_secret_key()
    if env_app_id and env_secret:
        return {
            "configured": True,
            "source": "env",
            "environment": cfg.cashfree_env().lower(),
            "masked_app_id": mask_key(env_app_id),
        }
    return {
        "configured": False,
        "source": "none",
        "environment": cfg.cashfree_env().lower(),
        "masked_app_id": "",
    }


# ---------------------------------------------------------------------------
# Write/test helpers. Saving and removing keys is done by the platform Super
# Admin (routers/platform.py); institutes can only read the status and test.
# ---------------------------------------------------------------------------
class CashfreeKeyError(ValueError):
    """Invalid key input (message is safe to show)."""


def save_tenant_cashfree(db: Session, tenant_id: int, app_id: str, secret: str, environment: str) -> dict:
    from datetime import datetime

    from .provider_keys import encrypt_value

    app_id = (app_id or "").strip()
    secret = (secret or "").strip()
    environment = (environment or "sandbox").lower()
    if len(app_id) < 5 or len(secret) < 5:
        raise CashfreeKeyError("app_id and secret must each be at least 5 characters")
    if environment not in ("sandbox", "prod"):
        raise CashfreeKeyError("environment must be sandbox|prod")
    row = (
        db.query(TenantCashfreeCredential)
        .filter(TenantCashfreeCredential.tenant_id == tenant_id)
        .first()
    )
    if row is None:
        row = TenantCashfreeCredential(tenant_id=tenant_id)
        db.add(row)
    row.encrypted_app_id = encrypt_value(app_id)
    row.encrypted_secret = encrypt_value(secret)
    row.environment = environment
    row.updated_at = datetime.utcnow()
    db.commit()
    return tenant_cashfree_status(db, tenant_id)


def delete_tenant_cashfree(db: Session, tenant_id: int) -> dict:
    row = (
        db.query(TenantCashfreeCredential)
        .filter(TenantCashfreeCredential.tenant_id == tenant_id)
        .first()
    )
    if row is not None:
        db.delete(row)
        db.commit()
    return tenant_cashfree_status(db, tenant_id)


def test_tenant_cashfree(db: Session, tenant_id: int) -> dict | None:
    """Check the tenant's keys WITHOUT creating an order (GET an unknown
    order: Cashfree answers 404 when the keys are accepted, 401/403 when
    rejected). Returns None when nothing is configured. Never returns a key."""
    import httpx

    app_id, secret, env = resolve_tenant_cashfree(db, tenant_id)
    if not (app_id and secret):
        return None
    base = "https://api.cashfree.com/pg" if env == "prod" else "https://sandbox.cashfree.com/pg"
    try:
        resp = httpx.get(
            f"{base}/orders/TEST-KEY-CHECK",
            headers={"x-api-version": "2023-08-01", "x-client-id": app_id, "x-client-secret": secret},
            timeout=30,
        )
    except Exception as exc:  # HTTPError + InvalidURL/proxy/DNS/SSL failures
        return {"ok": False, "message": f"Could not reach Cashfree: {exc}"}
    if resp.status_code == 404:
        return {"ok": True, "message": "Cashfree keys valid"}
    if resp.status_code in (401, 403):
        return {"ok": False, "message": "Cashfree rejected the keys"}
    return {"ok": False, "message": f"Cashfree returned HTTP {resp.status_code}."}
