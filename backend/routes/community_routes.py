"""Định tuyến nhóm Cộng đồng Nhà đầu tư & Danh mục Theo dõi (Watchlist)."""

from starlette.routing import Route


def get_community_routes(handlers: dict) -> list[Route]:
    return [
        Route("/api/community/posts", handlers["community_posts"], methods=["GET", "POST"]),
        Route("/api/community/posts/{post_id:int}", handlers["community_post_item"], methods=["PUT", "DELETE"]),
        Route("/api/community/posts/{post_id:int}/comments", handlers["community_comment"], methods=["POST"]),
        Route("/api/community/posts/{post_id:int}/like", handlers["community_like"], methods=["POST"]),
        Route("/api/community/posts/{post_id:int}/bookmark", handlers["community_bookmark"], methods=["POST"]),
        Route("/api/watchlist/toggle", handlers["watchlist_toggle"], methods=["POST"]),
    ]
