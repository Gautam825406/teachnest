"""Institute website: admin editor API + public (no-login) site API.

Admin (institute Admin only, see access.py):
    GET  /api/site   -> the site + preview data (courses, toppers, ...)
    PUT  /api/site   -> save slug / published / theme / sections

Public (anyone, no token):
    GET  /api/public/sites/{slug}  -> visible sections + catalogue data.
         404 when the slug is unknown, the site is unpublished or the
         institute is suspended.
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, get_tenant
from ..models import InstituteSite, Tenant, User
from ..site_builder import (
    SiteError,
    admin_payload,
    clean_sections,
    clean_slug,
    clean_theme,
    ensure_site,
    public_payload,
    touch,
)

router = APIRouter(tags=["site"])


class SiteUpdate(BaseModel):
    slug: str | None = None
    published: bool | None = None
    theme: dict | None = None
    sections: list | None = None


def _admin_response(db: Session, site: InstituteSite, tenant: Tenant) -> dict:
    return {**admin_payload(site), "preview": public_payload(db, site, tenant, include_hidden=True)}


@router.get("/site")
def get_site(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tenant = get_tenant(db, user.tenant_id)
    return _admin_response(db, ensure_site(db, tenant), tenant)


@router.put("/site")
def update_site(payload: SiteUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tenant = get_tenant(db, user.tenant_id)
    site = ensure_site(db, tenant)
    try:
        if payload.slug is not None:
            site.slug = clean_slug(db, site, payload.slug)
        if payload.theme is not None:
            site.theme = clean_theme(payload.theme)
        if payload.sections is not None:
            site.sections = clean_sections(payload.sections)
    except SiteError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if payload.published is not None:
        site.published = payload.published
    touch(site)
    db.commit()
    db.refresh(site)
    return _admin_response(db, site, tenant)


@router.get("/public/sites/{slug}")
def public_site(slug: str, db: Session = Depends(get_db)):
    site = db.query(InstituteSite).filter(InstituteSite.slug == slug.lower()).first()
    tenant = db.query(Tenant).filter(Tenant.id == site.tenant_id).first() if site else None
    if site is None or tenant is None or not site.published or tenant.suspended:
        raise HTTPException(status_code=404, detail="Site not found")
    return public_payload(db, site, tenant)
