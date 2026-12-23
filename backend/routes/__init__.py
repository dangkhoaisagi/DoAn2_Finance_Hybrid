"""Bộ hợp nhất định tuyến đa tầng (Modular Router Registry) của FinQuant PRO Backend."""

import os
from starlette.routing import Mount
from starlette.staticfiles import StaticFiles

from backend.routes.auth_admin_routes import get_auth_admin_routes
from backend.routes.community_routes import get_community_routes
from backend.routes.forecast_routes import get_forecast_routes
from backend.routes.market_routes import get_market_routes
from backend.routes.portfolio_routes import get_portfolio_routes


def build_all_routes(handlers: dict, artifacts_dir: str, uploads_dir: str) -> list:
    os.makedirs(uploads_dir, exist_ok=True)
    return [
        *get_market_routes(handlers),
        *get_forecast_routes(handlers),
        *get_portfolio_routes(handlers),
        *get_auth_admin_routes(handlers),
        *get_community_routes(handlers),
        Mount("/artifacts", StaticFiles(directory=artifacts_dir), name="artifacts"),
        Mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads"),
    ]
