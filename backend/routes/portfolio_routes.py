"""Định tuyến nhóm Tối ưu Danh mục Đa tài sản (Markowitz / Ledoit–Wolf / SLSQP) & Cảnh báo Giá."""

from starlette.routing import Route


def get_portfolio_routes(handlers: dict) -> list[Route]:
    return [
        Route("/api/portfolio/optimize", handlers["portfolio_optimize"], methods=["POST"]),
        Route("/api/alerts", handlers["alerts"], methods=["GET", "POST"]),
        Route("/api/alerts/{alert_id:int}", handlers["alert_delete"], methods=["DELETE"]),
    ]
