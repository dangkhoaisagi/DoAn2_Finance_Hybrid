"""Định tuyến nhóm Thị trường, Tin tức & Luồng giá SSE."""

from starlette.routing import Route


def get_market_routes(handlers: dict) -> list[Route]:
    return [
        Route("/", handlers["health"], methods=["GET", "HEAD"]),
        Route("/api/health", handlers["health"], methods=["GET", "HEAD"]),
        Route("/api/news", handlers["market_news"], methods=["GET"]),
        Route("/api/market-overview", handlers["market_overview"], methods=["GET"]),
        Route("/api/market-stream", handlers["market_stream"], methods=["GET"]),
    ]
