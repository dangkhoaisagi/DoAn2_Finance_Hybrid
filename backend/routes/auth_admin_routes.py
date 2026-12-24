"""Định tuyến nhóm Xác thực Tài khoản (Auth), Hồ sơ Cá nhân & Trung tâm Quản trị (Admin)."""

from starlette.routing import Route


def get_auth_admin_routes(handlers: dict) -> list[Route]:
    return [
        Route("/api/db/status", handlers["db_status"], methods=["GET"]),
        Route("/api/db/reconnect", handlers["db_reconnect"], methods=["POST"]),
        Route("/api/auth/register", handlers["auth_register"], methods=["POST"]),
        Route("/api/auth/login", handlers["auth_login"], methods=["POST"]),
        Route("/api/auth/forgot-password", handlers["auth_forgot_password"], methods=["POST"]),
        Route("/api/auth/reset-password", handlers["auth_reset_password"], methods=["POST"]),
        Route("/api/auth/me", handlers["auth_me"], methods=["GET"]),
        Route("/api/auth/logout", handlers["auth_logout"], methods=["POST"]),
        Route("/api/profile", handlers["profile_update"], methods=["PUT"]),
        Route("/api/profile/password", handlers["profile_password"], methods=["PUT"]),
        Route("/api/profile/avatar", handlers["profile_avatar_upload"], methods=["POST"]),
        Route("/api/admin/overview", handlers["admin_overview"], methods=["GET"]),
        Route("/api/admin/users", handlers["admin_users"], methods=["GET", "POST"]),
        Route("/api/admin/users/{user_id:int}", handlers["admin_user_item"], methods=["PUT", "DELETE"]),
        Route("/api/admin/comments/{comment_id:int}", handlers["admin_delete_comment"], methods=["DELETE"]),
        Route("/api/admin/forecasts/{forecast_id:int}", handlers["admin_delete_forecast"], methods=["DELETE"]),
        Route("/api/admin/audit-logs", handlers["admin_audit_logs"], methods=["GET"]),
        Route("/api/admin/maintenance", handlers["admin_maintenance"], methods=["POST"]),
    ]
