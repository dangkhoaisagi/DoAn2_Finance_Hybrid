"""Định tuyến nhóm Dự báo AI (Benchmark, Live Forecast, Hàng đợi tác vụ, Nhật ký hậu kiểm & Copilot)."""

from starlette.routing import Route


def get_forecast_routes(handlers: dict) -> list[Route]:
    return [
        Route("/api/benchmarks", handlers["list_benchmarks"], methods=["GET"]),
        Route("/api/benchmark/{folder}", handlers["get_benchmark_detail"], methods=["GET"]),
        Route("/api/benchmark/{folder}/csv", handlers["download_benchmark_csv"], methods=["GET"]),
        Route("/api/live-forecast", handlers["live_forecast"], methods=["POST"]),
        Route("/api/live-forecast/jobs", handlers["start_live_job"], methods=["POST"]),
        Route("/api/live-forecast/jobs/{job_id}", handlers["get_live_job"], methods=["GET", "DELETE"]),
        Route("/api/live-forecast/jobs/{job_id}/cancel", handlers["cancel_live_job"], methods=["POST"]),
        Route("/api/forecast-history", handlers["forecast_history"], methods=["GET"]),
        Route("/api/copilot/status", handlers["copilot_status"], methods=["GET"]),
        Route("/api/copilot", handlers["copilot_chat"], methods=["POST"]),
    ]
