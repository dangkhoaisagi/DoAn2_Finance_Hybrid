import datetime as dt
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import hashlib
import hmac
import json
import os
import re
import secrets
import smtplib
import sqlite3
import threading
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)


def load_dotenv_files():
    for env_path in (os.path.join(ROOT_DIR, ".env"), os.path.join(BASE_DIR, ".env")):
        if not os.path.exists(env_path):
            continue
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for raw_line in f:
                    line = raw_line.strip()
                    if not line or line.startswith("#") or "=" not in line:
                        continue
                    k, v = line.split("=", 1)
                    k = k.strip()
                    v = v.strip().strip('"').strip("'")
                    if k and (k not in os.environ or not os.environ[k]):
                        os.environ[k] = v
        except Exception:
            pass


load_dotenv_files()

DB_NAME = os.environ.get("SQLSERVER_DB", "Finance_Hybrid_DB").strip() or "Finance_Hybrid_DB"
SQLITE_FALLBACK_PATH = os.path.join(BASE_DIR, "finquant_backup.db")

_INIT_LOCK = threading.Lock()
_DB_STATE = {
    "initialized": False,
    "engine": "uninitialized",  # "sqlserver" | "sqlite_fallback"
    "server": None,
    "database": DB_NAME,
    "driver": None,
    "conn_str": None,
    "note": "",
}

_AZURE_WAKE_ERROR_TOKENS = (
    "40613",
    "40197",
    "40501",
    "49918",
    "10928",
    "10929",
    "258",
    "HYT00",
    "Timeout",
    "not currently available",
)
_AZURE_WAKE_BACKOFF_SECS: tuple[float, ...] = (6.0, 8.0, 10.0, 12.0, 14.0)
_AZURE_RUNTIME_WAKE_BACKOFF_SECS: tuple[float, ...] = (5.0, 8.0, 12.0)


def _is_transient_azure_wake_error(err_text: str) -> bool:
    low = (err_text or "").lower()
    return any(tok.lower() in low for tok in _AZURE_WAKE_ERROR_TOKENS)


def _format_sqlserver_error(raw_err: str) -> str:
    txt = re.sub(r"\s+", " ", str(raw_err or "")).strip()
    low = txt.lower()
    if "40613" in txt or "not currently available" in low:
        return "Azure SQL đang ngủ đông/tạm dừng (Error 40613 — chờ đánh thức hoặc kiểm tra trên Azure Portal)"
    if "40615" in txt or "not allowed to access the server" in low:
        return "Firewall Azure SQL đang chặn IP hiện tại (Error 40615 — cần mở IP trên Azure Portal)"
    if "18456" in txt or "login failed" in low:
        return "Sai tài khoản hoặc mật khẩu SQL Server (Error 18456)"
    if "11001" in txt or "no such host" in low:
        return "Không kết nối được tới máy chủ SQL Server / mất mạng (Error 11001)"
    return txt[:280]

AVATAR_PALETTE = [
    "from-[#05e6fd] to-[#157cff]",
    "from-emerald-600 to-teal-500",
    "from-purple-600 to-indigo-500",
    "from-amber-500 to-orange-600",
    "from-blue-600 to-cyan-500",
]

SEED_POSTS = [
    {
        "author": "Minh Quân Quant",
        "role": "Chuyên gia Mô hình Định lượng",
        "verified": True,
        "avatar_bg": "from-blue-600 to-cyan-500",
        "initials": "MQ",
        "sentiment": "bullish",
        "tickers": "FPT,VCB",
        "title": "Khối ngoại quay lại gom ròng nhóm đầu ngành: Góc nhìn từ phần dư dừng Prophet–LSTM",
        "content": (
            "Quan sát trên tập kiểm định 20% cuối, mỗi khi khoảng cách giá so với SMA20 chuẩn hóa (SMA_Dist) "
            "co hẹp về gần 0 đi kèm khối ngoại mua ròng liên tiếp, xác suất bứt phá theo chiều dương trên FPT "
            "và VCB tăng rõ rệt. Dải hội tụ Monte Carlo 95% hiện đang thu hẹp, phản ánh mức đồng thuận cao của mô hình."
        ),
        "ai_note": "Hybrid + Vĩ mô giảm >80% sai số RMSE so với Prophet đơn lẻ trên VCB.VN & FPT.VN.",
        "likes": 48,
        "comments": [
            (
                "Hoàng Nam Investing",
                "Đồng quan điểm, FPT giữ nền trên EMA50 rất khỏe, thanh khoản phiên nay cũng vượt TB20.",
            )
        ],
    },
    {
        "author": "Thu Hà Macro",
        "role": "Phân tích Liên thị trường",
        "verified": True,
        "avatar_bg": "from-emerald-600 to-teal-500",
        "initials": "TH",
        "sentiment": "bullish",
        "tickers": "GAS,HPG",
        "title": "Nhóm Năng lượng & Thép hút tiền khi sản lượng công nghiệp phục hồi cuối năm",
        "content": (
            "Độ rộng thị trường nghiêng hẳn về bên mua với sự dẫn dắt của nhóm Năng lượng và Thép. "
            "HPG có khối lượng khớp lệnh cao vượt trội giúp giảm trượt giá khi áp dụng chiến lược giao dịch định lượng theo tín hiệu ngày."
        ),
        "ai_note": None,
        "likes": 31,
        "comments": [],
    },
    {
        "author": "Tuấn Kiệt Trader",
        "role": "Nhà đầu tư Cá nhân",
        "verified": False,
        "avatar_bg": "from-purple-600 to-indigo-500",
        "initials": "TK",
        "sentiment": "neutral",
        "tickers": "VNM,MWG",
        "title": "Cổ phiếu tiêu dùng phân hóa: Nên chờ RSI(14) tạo phân kỳ dương hay giải ngân thăm dò?",
        "content": (
            "MWG đang duy trì xung lực tăng tốt hơn mặt bằng chung ngành bán lẻ, trong khi VNM vẫn đang tích lũy "
            "biên độ hẹp quanh vùng cân bằng. Mình ưu tiên chờ tín hiệu dự báo kỳ vọng T+14 vượt ngưỡng phí giao dịch 0.15% mới mở vị thế."
        ),
        "ai_note": None,
        "likes": 19,
        "comments": [],
    },
    {
        "author": "Alpha Lab VN",
        "role": "Nhóm Nghiên cứu Rủi ro",
        "verified": True,
        "avatar_bg": "from-amber-500 to-orange-600",
        "initials": "AL",
        "sentiment": "bearish",
        "tickers": "VND,STB",
        "title": "Lưu ý quản trị Max Drawdown khi một số mã tài chính tiệm cận kháng cự ngắn hạn",
        "content": (
            "Kết quả mô phỏng Backtest cho thấy việc đặt ngưỡng lọc tín hiệu (threshold 0.25%–0.40%) giúp cắt giảm "
            "đáng kể số lệnh nhiễu trong giai đoạn thị trường đi ngang, bảo toàn tỷ số Sharpe Ratio trên 1.1."
        ),
        "ai_note": None,
        "likes": 27,
        "comments": [],
    },
]


def _hash_password(password: str, salt_hex: str | None = None) -> str:
    salt = bytes.fromhex(salt_hex) if salt_hex else os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"{salt.hex()}${dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, _ = stored.split("$", 1)
        cand = _hash_password(password, salt_hex)
        return hmac.compare_digest(cand, stored)
    except Exception:
        return False


def _make_initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "FQ"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


_VN_TZ = dt.timezone(dt.timedelta(hours=7))


def _now_vn() -> dt.datetime:
    """Trả về thời gian hiện tại theo múi giờ Việt Nam (UTC+7) dạng naive để đồng bộ giữa SQL Server và SQLite."""
    return dt.datetime.now(_VN_TZ).replace(tzinfo=None)


def _parse_db_dt(val) -> dt.datetime | None:
    if not val:
        return None
    if isinstance(val, str):
        raw = val.strip()
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        ts = dt.datetime.fromisoformat(raw)
    else:
        ts = val
    if getattr(ts, "tzinfo", None) is not None:
        ts = ts.astimezone(_VN_TZ).replace(tzinfo=None)
    return ts


def _format_exact_time(created_val) -> str:
    try:
        ts = _parse_db_dt(created_val)
        return ts.strftime("%H:%M:%S %d/%m/%Y") if ts else ""
    except Exception:
        return ""


def _format_rel_time(created_val) -> str:
    if not created_val:
        return "Vừa xong"
    try:
        ts = _parse_db_dt(created_val)
        if ts is None:
            return "Vừa xong"
        diff = (_now_vn() - ts).total_seconds()
        if -120 <= diff < 60:
            return "Vừa xong"
        if diff < 0:
            return ts.strftime("%H:%M %d/%m/%Y")
        if diff < 3600:
            return f"{int(diff // 60)} phút trước"
        if diff < 86400:
            return f"{int(diff // 3600)} giờ trước"
        return ts.strftime("%d/%m/%Y %H:%M")
    except Exception:
        return str(created_val)[:16]


def _pick_odbc_driver() -> str | None:
    import pyodbc

    drivers = pyodbc.drivers()
    preferred = [
        "ODBC Driver 18 for SQL Server",
        "ODBC Driver 17 for SQL Server",
        "SQL Server Native Client 11.0",
        "SQL Server",
    ]
    for p in preferred:
        if p in drivers:
            return p
    for d in drivers:
        if "SQL Server" in d:
            return d
    return None


def _is_azure_server(server: str) -> bool:
    return ".database.windows.net" in server.lower()


def _normalize_custom_conn_str(raw_cs: str, driver: str) -> str:
    cs = re.sub(r"DRIVER=\{[^}]+\}", f"DRIVER={{{driver}}}", raw_cs, flags=re.IGNORECASE)
    if "DRIVER=" not in cs.upper():
        cs = f"DRIVER={{{driver}}};" + cs
    return cs


def _build_sqlserver_conn_str(server: str, database: str, driver: str) -> str:
    custom = os.environ.get("SQLSERVER_CONN_STR", "").strip()
    if custom:
        return _normalize_custom_conn_str(custom, driver)

    user = os.environ.get("SQLSERVER_USER", "").strip()
    pwd = os.environ.get("SQLSERVER_PASSWORD", "").strip()

    safe_pwd = "{" + pwd.replace("}", "}}") + "}" if pwd else ""

    if _is_azure_server(server):
        srv = server if server.lower().startswith("tcp:") else f"tcp:{server}"
        if "," not in srv:
            srv = f"{srv},1433"
        return (
            f"DRIVER={{{driver}}};SERVER={srv};DATABASE={database};"
            f"UID={user};PWD={safe_pwd};Encrypt=yes;TrustServerCertificate=no;Connection Timeout=60;"
        )

    extra = "TrustServerCertificate=yes;" if "18" in driver or "17" in driver else ""
    if user and pwd:
        return f"DRIVER={{{driver}}};SERVER={server};DATABASE={database};UID={user};PWD={safe_pwd};{extra}"
    return f"DRIVER={{{driver}}};SERVER={server};DATABASE={database};Trusted_Connection=yes;{extra}"


def _init_sqlserver() -> bool:
    load_dotenv_files()
    db_target = os.environ.get("SQLSERVER_DB", DB_NAME).strip() or DB_NAME
    try:
        import pyodbc

        pyodbc.pooling = True
    except ImportError:
        _DB_STATE["note"] = "Chưa cài pyodbc"
        return False

    driver = _pick_odbc_driver()
    if not driver:
        _DB_STATE["note"] = "Không tìm thấy ODBC Driver cho SQL Server"
        return False

    custom_cs = os.environ.get("SQLSERVER_CONN_STR", "").strip()
    env_srv = os.environ.get("SQLSERVER_SERVER", "").strip()
    env_user = os.environ.get("SQLSERVER_USER", "").strip()
    env_pwd = os.environ.get("SQLSERVER_PASSWORD", "").strip()

    # Nếu cấu hình Azure SQL nhưng chưa điền mật khẩu trong .env thì tự lùi về SQL Server cục bộ
    if env_srv and _is_azure_server(env_srv) and not custom_cs and (not env_user or not env_pwd):
        candidates = ["localhost", r"localhost\SQLEXPRESS", r".\SQLEXPRESS", "(local)"]
    elif custom_cs:
        candidates = ["azure-conn-str"]
    elif env_srv:
        candidates = [env_srv]
    else:
        candidates = ["localhost", r"localhost\SQLEXPRESS", r".\SQLEXPRESS", "(local)"]

    chosen_server = None
    db_cs = ""
    is_azure = False
    last_err = ""

    for srv in candidates:
        if not srv:
            continue
        try:
            if srv == "azure-conn-str" or _is_azure_server(srv):
                # Azure SQL: kết nối thẳng tới Database đích (chờ đánh thức Serverless theo backoff lũy tiến)
                is_azure = True
                cand_cs = _build_sqlserver_conn_str(srv, db_target, driver)
                delays = _AZURE_WAKE_BACKOFF_SECS
                for attempt in range(len(delays) + 1):
                    try:
                        with pyodbc.connect(cand_cs, autocommit=True, timeout=60) as tconn:
                            tconn.cursor().execute("SELECT 1")
                        break
                    except Exception as wake_err:
                        if attempt < len(delays) and _is_transient_azure_wake_error(str(wake_err)):
                            time.sleep(delays[attempt])
                            continue
                        raise
                chosen_server = srv.replace("tcp:", "").split(",")[0]
                db_cs = cand_cs
                break
            else:
                master_cs = _build_sqlserver_conn_str(srv, "master", driver)
                with pyodbc.connect(master_cs, autocommit=True, timeout=3) as mconn:
                    cur = mconn.cursor()
                    cur.execute(
                        f"IF DB_ID(N'{db_target}') IS NULL CREATE DATABASE [{db_target}];"
                    )
                chosen_server = srv
                db_cs = _build_sqlserver_conn_str(srv, db_target, driver)
                is_azure = False
                break
        except Exception as exc:
            last_err = str(exc)

    if not chosen_server:
        _DB_STATE["note"] = f"Không kết nối được SQL Server ({_format_sqlserver_error(last_err)})"
        return False

    conn_timeout = 60 if is_azure else 5
    with pyodbc.connect(db_cs, autocommit=True, timeout=conn_timeout) as conn:
        cur = conn.cursor()
        # Fast-path: Nếu đủ 11 bảng + các cột mở rộng đã tồn tại trên Azure SQL / SQL Server thì bỏ qua toàn bộ DDL/Seed (~1s)
        cur.execute(
            """
            SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA = 'dbo'
              AND TABLE_NAME IN (
                  'Users', 'AuthSessions', 'CommunityPosts',
                  'CommunityComments', 'PostLikes', 'PostBookmarks',
                  'UserWatchlists', 'ForecastHistory', 'PriceAlerts',
                  'PasswordResetCodes', 'AuditLogs'
              )
            """
        )
        t_cnt = int(cur.fetchone()[0])
        cur.execute(
            """
            SELECT CASE WHEN COL_LENGTH('dbo.CommunityPosts', 'ChartJson') IS NOT NULL
                         AND COL_LENGTH('dbo.Users', 'UserRole') IS NOT NULL
                         AND COL_LENGTH('dbo.Users', 'IsLocked') IS NOT NULL
                         AND COL_LENGTH('dbo.Users', 'AvatarUrl') IS NOT NULL
                         AND COL_LENGTH('dbo.Users', 'Phone') IS NOT NULL
                         AND COL_LENGTH('dbo.Users', 'Bio') IS NOT NULL
                   THEN 1 ELSE 0 END
            """
        )
        has_cols = int(cur.fetchone()[0]) == 1
        if t_cnt >= 11 and has_cols:
            short_srv = chosen_server.replace(".database.windows.net", "")
            label_prefix = "Azure SQL Cloud" if is_azure else "Microsoft SQL Server"
            _DB_STATE.update({
                "initialized": True,
                "engine": "sqlserver",
                "is_azure": is_azure,
                "server": chosen_server,
                "database": db_target,
                "driver": driver,
                "conn_str": db_cs,
                "note": f"{label_prefix} ({short_srv} • {db_target})",
            })
            return True

        ddl_statements = [
            """
            IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
            CREATE TABLE dbo.Users (
                UserId        INT IDENTITY(1,1) PRIMARY KEY,
                Username      NVARCHAR(50)  NOT NULL UNIQUE,
                DisplayName   NVARCHAR(100) NOT NULL,
                Email         NVARCHAR(120) NULL,
                PasswordHash  VARCHAR(256)  NOT NULL,
                RoleTitle     NVARCHAR(80)  NOT NULL DEFAULT N'Nhà đầu tư Định lượng',
                AvatarBg      VARCHAR(80)   NOT NULL DEFAULT 'from-[#05e6fd] to-[#157cff]',
                Initials      NVARCHAR(6)   NOT NULL DEFAULT N'FQ',
                Verified      BIT           NOT NULL DEFAULT 1,
                CreatedAt     DATETIME2     NOT NULL DEFAULT SYSDATETIME()
            );
            """,
            """
            IF OBJECT_ID(N'dbo.AuthSessions', N'U') IS NULL
            CREATE TABLE dbo.AuthSessions (
                Token         VARCHAR(96) PRIMARY KEY,
                UserId        INT         NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
                CreatedAt     DATETIME2   NOT NULL DEFAULT SYSDATETIME(),
                ExpiresAt     DATETIME2   NOT NULL
            );
            """,
            """
            IF OBJECT_ID(N'dbo.CommunityPosts', N'U') IS NULL
            CREATE TABLE dbo.CommunityPosts (
                PostId          INT IDENTITY(1,1) PRIMARY KEY,
                UserId          INT           NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE SET NULL,
                AuthorName      NVARCHAR(100) NOT NULL,
                AuthorRole      NVARCHAR(80)  NOT NULL,
                AuthorVerified  BIT           NOT NULL DEFAULT 1,
                AvatarBg        VARCHAR(80)   NOT NULL,
                Initials        NVARCHAR(6)   NOT NULL,
                Sentiment       VARCHAR(16)   NOT NULL DEFAULT 'bullish',
                TickersCsv      VARCHAR(120)  NOT NULL DEFAULT 'VN30',
                Title           NVARCHAR(255) NOT NULL,
                Content         NVARCHAR(MAX) NOT NULL,
                AiNote          NVARCHAR(500) NULL,
                LikesCount      INT           NOT NULL DEFAULT 0,
                CreatedAt       DATETIME2     NOT NULL DEFAULT SYSDATETIME()
            );
            """,
            """
            IF OBJECT_ID(N'dbo.CommunityComments', N'U') IS NULL
            CREATE TABLE dbo.CommunityComments (
                CommentId   INT IDENTITY(1,1) PRIMARY KEY,
                PostId      INT            NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
                UserId      INT            NULL,
                AuthorName  NVARCHAR(100)  NOT NULL,
                Content     NVARCHAR(1000) NOT NULL,
                CreatedAt   DATETIME2      NOT NULL DEFAULT SYSDATETIME()
            );
            """,
            """
            IF OBJECT_ID(N'dbo.PostLikes', N'U') IS NULL
            CREATE TABLE dbo.PostLikes (
                PostId     INT NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
                UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
                CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
                PRIMARY KEY (PostId, UserId)
            );
            """,
            """
            IF OBJECT_ID(N'dbo.PostBookmarks', N'U') IS NULL
            CREATE TABLE dbo.PostBookmarks (
                PostId     INT NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
                UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
                CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
                PRIMARY KEY (PostId, UserId)
            );
            """,
            """
            IF OBJECT_ID(N'dbo.UserWatchlists', N'U') IS NULL
            CREATE TABLE dbo.UserWatchlists (
                UserId     INT         NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
                Ticker     VARCHAR(24) NOT NULL,
                CreatedAt  DATETIME2   NOT NULL DEFAULT SYSDATETIME(),
                PRIMARY KEY (UserId, Ticker)
            );
            """,
            """
            IF COL_LENGTH('dbo.CommunityPosts', 'ChartJson') IS NULL
            ALTER TABLE dbo.CommunityPosts ADD ChartJson NVARCHAR(MAX) NULL;
            """,
            """
            IF OBJECT_ID(N'dbo.ForecastHistory', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.ForecastHistory (
                    ForecastId     INT IDENTITY(1,1) PRIMARY KEY,
                    UserId         INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE SET NULL,
                    Ticker         VARCHAR(24) NOT NULL,
                    Horizon        INT NOT NULL,
                    Years          INT NOT NULL,
                    BaseDate       VARCHAR(16) NOT NULL,
                    LastClose      FLOAT NOT NULL,
                    PredFinal      FLOAT NOT NULL,
                    ExpectedRetPct FLOAT NOT NULL,
                    Rmse           FLOAT NOT NULL,
                    Mape           FLOAT NOT NULL,
                    Da             FLOAT NOT NULL,
                    ForecastJson   NVARCHAR(MAX) NOT NULL,
                    CreatedAt      DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
                CREATE INDEX IX_ForecastHistory_CreatedAt ON dbo.ForecastHistory(CreatedAt DESC);
            END
            """,
            """
            IF OBJECT_ID(N'dbo.PriceAlerts', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.PriceAlerts (
                    AlertId        INT IDENTITY(1,1) PRIMARY KEY,
                    UserId         INT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
                    Ticker         VARCHAR(24) NOT NULL,
                    ConditionType  VARCHAR(32) NOT NULL,
                    Threshold      FLOAT NOT NULL,
                    Note           NVARCHAR(255) NULL,
                    IsActive       BIT NOT NULL DEFAULT 1,
                    CreatedAt      DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
                    LastTriggeredAt DATETIME2 NULL,
                    LastEmailSentAt DATETIME2 NULL
                );
            END
            """,
            """
            IF COL_LENGTH('dbo.PriceAlerts', 'LastTriggeredAt') IS NULL
            ALTER TABLE dbo.PriceAlerts ADD LastTriggeredAt DATETIME2 NULL;
            """,
            """
            IF COL_LENGTH('dbo.PriceAlerts', 'LastEmailSentAt') IS NULL
            ALTER TABLE dbo.PriceAlerts ADD LastEmailSentAt DATETIME2 NULL;
            """,
            """
            IF COL_LENGTH('dbo.Users', 'UserRole') IS NULL
            ALTER TABLE dbo.Users ADD UserRole VARCHAR(20) NOT NULL DEFAULT 'user';
            """,
            """
            IF COL_LENGTH('dbo.Users', 'IsLocked') IS NULL
            ALTER TABLE dbo.Users ADD IsLocked BIT NOT NULL DEFAULT 0;
            """,
            """
            IF COL_LENGTH('dbo.Users', 'AvatarUrl') IS NULL
            ALTER TABLE dbo.Users ADD AvatarUrl VARCHAR(500) NULL;
            """,
            """
            IF COL_LENGTH('dbo.Users', 'Phone') IS NULL
            ALTER TABLE dbo.Users ADD Phone VARCHAR(24) NULL;
            """,
            """
            IF COL_LENGTH('dbo.Users', 'Bio') IS NULL
            ALTER TABLE dbo.Users ADD Bio NVARCHAR(500) NULL;
            """,
            """
            IF OBJECT_ID(N'dbo.PasswordResetCodes', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.PasswordResetCodes (
                    ResetId    INT IDENTITY(1,1) PRIMARY KEY,
                    UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
                    Email      NVARCHAR(120) NOT NULL,
                    OtpCode    VARCHAR(10) NOT NULL,
                    ExpiresAt  DATETIME2 NOT NULL,
                    Used       BIT NOT NULL DEFAULT 0,
                    CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
            END
            """,
            """
            IF OBJECT_ID(N'dbo.AuditLogs', N'U') IS NULL
            BEGIN
                CREATE TABLE dbo.AuditLogs (
                    LogId      INT IDENTITY(1,1) PRIMARY KEY,
                    ActorName  NVARCHAR(100) NOT NULL,
                    ActionType VARCHAR(50) NOT NULL,
                    TargetInfo NVARCHAR(500) NOT NULL,
                    CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME()
                );
                CREATE INDEX IX_AuditLogs_CreatedAt ON dbo.AuditLogs(CreatedAt DESC);
            END
            """,
        ]
        for stmt in ddl_statements:
            cur.execute(stmt)

        # Khởi tạo tài khoản Quản trị viên tối cao
        now_vn = _now_vn()
        cur.execute("SELECT COUNT(*) FROM dbo.Users WHERE Username = ?", ("admin",))
        if cur.fetchone()[0] == 0:
            cur.execute(
                """
                INSERT INTO dbo.Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, UserRole, IsLocked, CreatedAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'admin', 0, ?)
                """,
                (
                    "admin",
                    "Quản trị viên Hệ thống",
                    "dangkhoa15022005@gmail.com",
                    _hash_password("Abc@1234"),
                    "System Administrator",
                    "from-amber-500 to-rose-600",
                    "AD",
                    now_vn,
                ),
            )
        else:
            cur.execute("UPDATE dbo.Users SET UserRole = 'admin', IsLocked = 0 WHERE Username = 'admin'")

        # Chuẩn hóa mọi tài khoản thường ('member' cũ hoặc quant_pro) về đúng vai trò 'user'
        cur.execute("UPDATE dbo.Users SET UserRole = 'user' WHERE Username <> 'admin' AND (UserRole IS NULL OR UserRole = 'member' OR Username = 'quant_pro')")

        # Khởi tạo tài khoản demo & 4 bài thảo luận mẫu nếu bảng đang trống
        cur.execute("SELECT COUNT(*) FROM dbo.Users WHERE Username = ?", ("quant_pro",))
        if cur.fetchone()[0] == 0:
            cur.execute(
                """
                INSERT INTO dbo.Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, CreatedAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    "quant_pro",
                    "Minh Quân Quant",
                    "quant@finquant.vn",
                    _hash_password("123456"),
                    "Chuyên gia Mô hình Định lượng",
                    "from-blue-600 to-cyan-500",
                    "MQ",
                    now_vn,
                ),
            )

        cur.execute("SELECT COUNT(*) FROM dbo.CommunityPosts")
        if cur.fetchone()[0] == 0:
            for idx, sp in enumerate(SEED_POSTS):
                created = now_vn - dt.timedelta(minutes=15 * (idx + 1))
                cur.execute(
                    """
                    INSERT INTO dbo.CommunityPosts
                        (AuthorName, AuthorRole, AuthorVerified, AvatarBg, Initials, Sentiment, TickersCsv, Title, Content, AiNote, LikesCount, CreatedAt)
                    OUTPUT INSERTED.PostId
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        sp["author"],
                        sp["role"],
                        1 if sp["verified"] else 0,
                        sp["avatar_bg"],
                        sp["initials"],
                        sp["sentiment"],
                        sp["tickers"],
                        sp["title"],
                        sp["content"],
                        sp["ai_note"],
                        sp["likes"],
                        created,
                    ),
                )
                pid = int(cur.fetchone()[0])
                for c_author, c_text in sp["comments"]:
                    cur.execute(
                        "INSERT INTO dbo.CommunityComments (PostId, AuthorName, Content, CreatedAt) VALUES (?, ?, ?, ?)",
                        (pid, c_author, c_text, now_vn),
                    )

        _seed_forecasts_and_alerts(cur, is_mssql=True)

        if is_azure:
            cur.execute("SELECT COUNT(*) FROM dbo.AuditLogs WHERE ActionType = 'TZ_VN_SYNC'")
            if int(cur.fetchone()[0]) == 0:
                cur.execute("UPDATE dbo.AuditLogs SET CreatedAt = DATEADD(HOUR, 7, CreatedAt)")
                cur.execute(
                    "INSERT INTO dbo.AuditLogs (ActorName, ActionType, TargetInfo, CreatedAt) VALUES (?, ?, ?, ?)",
                    ("system", "TZ_VN_SYNC", "Đồng bộ múi giờ Việt Nam (UTC+7) cho toàn bộ Nhật ký Audit", now_vn),
                )

    short_srv = chosen_server.replace(".database.windows.net", "")
    label_prefix = "Azure SQL Cloud" if is_azure else "Microsoft SQL Server"
    _DB_STATE.update({
        "initialized": True,
        "engine": "sqlserver",
        "is_azure": is_azure,
        "server": chosen_server,
        "database": db_target,
        "driver": driver,
        "conn_str": db_cs,
        "note": f"{label_prefix} ({short_srv} • {db_target})",
    })
    return True


def _seed_forecasts_and_alerts(cur, is_mssql: bool):
    tbl_alert = "dbo.PriceAlerts" if is_mssql else "PriceAlerts"
    tbl_fc = "dbo.ForecastHistory" if is_mssql else "ForecastHistory"
    cur.execute(f"SELECT COUNT(*) FROM {tbl_alert}")
    if int(cur.fetchone()[0]) == 0:
        seed_alerts = [
            ("FPT.VN", "change_pct_above", 1.5, "Báo động khi FPT bứt phá mạnh trên +1.5% trong phiên"),
            ("VCB.VN", "rsi_below", 65.0, "Theo dõi vùng tích lũy RSI(14) < 65 của VCB"),
            ("GC=F", "price_above", 2650.0, "Vàng quốc tế giữ trên ngưỡng 2,650 USD/oz"),
        ]
        for tk, ctype, thr, note in seed_alerts:
            now_vn = _now_vn()
            if is_mssql:
                cur.execute(
                    "INSERT INTO dbo.PriceAlerts (UserId, Ticker, ConditionType, Threshold, Note, IsActive, CreatedAt) VALUES (NULL, ?, ?, ?, ?, 1, ?)",
                    (tk, ctype, thr, note, now_vn),
                )
            else:
                cur.execute(
                    "INSERT INTO PriceAlerts (UserId, Ticker, ConditionType, Threshold, Note, IsActive, CreatedAt) VALUES (NULL, ?, ?, ?, ?, 1, ?)",
                    (tk, ctype, thr, note, now_vn.isoformat()),
                )

    cur.execute(f"SELECT COUNT(*) FROM {tbl_fc}")
    if int(cur.fetchone()[0]) == 0:
        import csv

        artifacts_dir = os.path.join(ROOT_DIR, "artifacts")
        for folder, ticker, rmse_v, mape_v, da_v in [
            ("VCB_VN", "VCB.VN", 0.91, 0.98, 54.2),
            ("FPT_VN", "FPT.VN", 2.15, 1.34, 56.8),
        ]:
            csv_p = os.path.join(artifacts_dir, folder, "test_predictions.csv")
            if not os.path.exists(csv_p):
                continue
            try:
                with open(csv_p, "r", encoding="utf-8") as f:
                    rows = list(csv.DictReader(f))
                if len(rows) < 16:
                    continue
                # Lấy mốc 12 phiên trước cuối tập kiểm định làm một bản lưu dự báo quá khứ để đối chiếu giá thực tế đã xảy ra
                slice_rows = rows[-13:-1]
                base_row = rows[-14]
                base_date = str(base_row.get("Date", ""))[:10]
                last_close = float(base_row.get("Actual") or 0.0)
                fc_points = []
                for r in slice_rows:
                    d_str = str(r.get("Date", ""))[:10]
                    mean_v = float(r.get("Hybrid_Macro") or r.get("Actual") or last_close)
                    lo_v = float(r.get("CI_Lower_95") or mean_v * 0.97)
                    hi_v = float(r.get("CI_Upper_95") or mean_v * 1.03)
                    fc_points.append({
                        "date": d_str,
                        "display_date": d_str,
                        "mean": round(mean_v, 2),
                        "ci_lower": round(lo_v, 2),
                        "ci_upper": round(hi_v, 2),
                    })
                pred_final = fc_points[-1]["mean"]
                exp_ret = round(((pred_final - last_close) / max(1e-9, last_close)) * 100.0, 2)
                fc_json = json.dumps(fc_points, ensure_ascii=False)
                created_past = _now_vn() - dt.timedelta(days=5)
                if is_mssql:
                    cur.execute(
                        """
                        INSERT INTO dbo.ForecastHistory
                            (UserId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal, ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt)
                        VALUES (NULL, ?, ?, 5, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (ticker, len(fc_points), base_date, round(last_close, 2), pred_final, exp_ret, rmse_v, mape_v, da_v, fc_json, created_past),
                    )
                else:
                    cur.execute(
                        """
                        INSERT INTO ForecastHistory
                            (UserId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal, ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt)
                        VALUES (NULL, ?, ?, 5, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (ticker, len(fc_points), base_date, round(last_close, 2), pred_final, exp_ret, rmse_v, mape_v, da_v, fc_json, created_past.isoformat()),
                    )
            except Exception:
                pass


def _init_sqlite_fallback():
    with sqlite3.connect(SQLITE_FALLBACK_PATH) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS Users (
                UserId INTEGER PRIMARY KEY AUTOINCREMENT,
                Username TEXT NOT NULL UNIQUE,
                DisplayName TEXT NOT NULL,
                Email TEXT,
                PasswordHash TEXT NOT NULL,
                RoleTitle TEXT NOT NULL DEFAULT 'Nhà đầu tư Định lượng',
                AvatarBg TEXT NOT NULL DEFAULT 'from-[#05e6fd] to-[#157cff]',
                Initials TEXT NOT NULL DEFAULT 'FQ',
                Verified INTEGER NOT NULL DEFAULT 1,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS AuthSessions (
                Token TEXT PRIMARY KEY,
                UserId INTEGER NOT NULL,
                CreatedAt TEXT NOT NULL,
                ExpiresAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS CommunityPosts (
                PostId INTEGER PRIMARY KEY AUTOINCREMENT,
                UserId INTEGER,
                AuthorName TEXT NOT NULL,
                AuthorRole TEXT NOT NULL,
                AuthorVerified INTEGER NOT NULL DEFAULT 1,
                AvatarBg TEXT NOT NULL,
                Initials TEXT NOT NULL,
                Sentiment TEXT NOT NULL,
                TickersCsv TEXT NOT NULL,
                Title TEXT NOT NULL,
                Content TEXT NOT NULL,
                AiNote TEXT,
                LikesCount INTEGER NOT NULL DEFAULT 0,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS CommunityComments (
                CommentId INTEGER PRIMARY KEY AUTOINCREMENT,
                PostId INTEGER NOT NULL,
                UserId INTEGER,
                AuthorName TEXT NOT NULL,
                Content TEXT NOT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS PostLikes (
                PostId INTEGER NOT NULL,
                UserId INTEGER NOT NULL,
                PRIMARY KEY (PostId, UserId)
            );
            CREATE TABLE IF NOT EXISTS PostBookmarks (
                PostId INTEGER NOT NULL,
                UserId INTEGER NOT NULL,
                PRIMARY KEY (PostId, UserId)
            );
            CREATE TABLE IF NOT EXISTS UserWatchlists (
                UserId INTEGER NOT NULL,
                Ticker TEXT NOT NULL,
                PRIMARY KEY (UserId, Ticker)
            );
            CREATE TABLE IF NOT EXISTS ForecastHistory (
                ForecastId INTEGER PRIMARY KEY AUTOINCREMENT,
                UserId INTEGER,
                Ticker TEXT NOT NULL,
                Horizon INTEGER NOT NULL,
                Years INTEGER NOT NULL,
                BaseDate TEXT NOT NULL,
                LastClose REAL NOT NULL,
                PredFinal REAL NOT NULL,
                ExpectedRetPct REAL NOT NULL,
                Rmse REAL NOT NULL,
                Mape REAL NOT NULL,
                Da REAL NOT NULL,
                ForecastJson TEXT NOT NULL,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS PriceAlerts (
                AlertId INTEGER PRIMARY KEY AUTOINCREMENT,
                UserId INTEGER,
                Ticker TEXT NOT NULL,
                ConditionType TEXT NOT NULL,
                Threshold REAL NOT NULL,
                Note TEXT,
                IsActive INTEGER NOT NULL DEFAULT 1,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS PasswordResetCodes (
                ResetId INTEGER PRIMARY KEY AUTOINCREMENT,
                UserId INTEGER NOT NULL,
                Email TEXT NOT NULL,
                OtpCode TEXT NOT NULL,
                ExpiresAt TEXT NOT NULL,
                Used INTEGER NOT NULL DEFAULT 0,
                CreatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS AuditLogs (
                LogId INTEGER PRIMARY KEY AUTOINCREMENT,
                ActorName TEXT NOT NULL,
                ActionType TEXT NOT NULL,
                TargetInfo TEXT NOT NULL,
                CreatedAt TEXT NOT NULL
            );
            """
        )
        cur = conn.cursor()
        for col_sql in (
            "ALTER TABLE CommunityPosts ADD COLUMN ChartJson TEXT",
            "ALTER TABLE Users ADD COLUMN UserRole TEXT NOT NULL DEFAULT 'user'",
            "ALTER TABLE Users ADD COLUMN IsLocked INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE Users ADD COLUMN AvatarUrl TEXT",
            "ALTER TABLE Users ADD COLUMN Phone TEXT",
            "ALTER TABLE Users ADD COLUMN Bio TEXT",
            "ALTER TABLE PriceAlerts ADD COLUMN LastTriggeredAt TEXT",
            "ALTER TABLE PriceAlerts ADD COLUMN LastEmailSentAt TEXT",
        ):
            try:
                cur.execute(col_sql)
            except Exception:
                pass
        cur.execute("UPDATE Users SET UserRole = 'user' WHERE Username <> 'admin' AND (UserRole IS NULL OR UserRole = 'member')")
        cur.execute("SELECT COUNT(*) FROM Users WHERE Username = ?", ("admin",))
        if cur.fetchone()[0] == 0:
            cur.execute(
                "INSERT INTO Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, UserRole, IsLocked, CreatedAt) VALUES (?,?,?,?,?,?,?,1,'admin',0,?)",
                (
                    "admin",
                    "Quản trị viên Hệ thống",
                    "dangkhoa15022005@gmail.com",
                    _hash_password("Abc@1234"),
                    "System Administrator",
                    "from-amber-500 to-rose-600",
                    "AD",
                    _now_vn().isoformat(),
                ),
            )
        else:
            cur.execute("UPDATE Users SET UserRole = 'admin', IsLocked = 0 WHERE Username = 'admin'")
        cur.execute("SELECT COUNT(*) FROM Users WHERE Username = ?", ("quant_pro",))
        if cur.fetchone()[0] == 0:
            cur.execute(
                "INSERT INTO Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, CreatedAt) VALUES (?,?,?,?,?,?,?,1,?)",
                (
                    "quant_pro",
                    "Minh Quân Quant",
                    "quant@finquant.vn",
                    _hash_password("123456"),
                    "Chuyên gia Mô hình Định lượng",
                    "from-blue-600 to-cyan-500",
                    "MQ",
                    _now_vn().isoformat(),
                ),
            )
        cur.execute("SELECT COUNT(*) FROM CommunityPosts")
        if cur.fetchone()[0] == 0:
            now = _now_vn()
            for idx, sp in enumerate(SEED_POSTS):
                created = (now - dt.timedelta(minutes=15 * (idx + 1))).isoformat()
                cur.execute(
                    """
                    INSERT INTO CommunityPosts
                        (AuthorName, AuthorRole, AuthorVerified, AvatarBg, Initials, Sentiment, TickersCsv, Title, Content, AiNote, LikesCount, CreatedAt)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
                    """,
                    (
                        sp["author"],
                        sp["role"],
                        1 if sp["verified"] else 0,
                        sp["avatar_bg"],
                        sp["initials"],
                        sp["sentiment"],
                        sp["tickers"],
                        sp["title"],
                        sp["content"],
                        sp["ai_note"],
                        sp["likes"],
                        created,
                    ),
                )
                pid = cur.lastrowid
                for c_author, c_text in sp["comments"]:
                    cur.execute(
                        "INSERT INTO CommunityComments (PostId, AuthorName, Content, CreatedAt) VALUES (?,?,?,?)",
                        (pid, c_author, c_text, now.isoformat()),
                    )
        _seed_forecasts_and_alerts(cur, is_mssql=False)
        conn.commit()

    prev_note = _DB_STATE.get("note") or "SQL Server chưa bật dịch vụ"
    _DB_STATE.update({
        "initialized": True,
        "engine": "sqlite_fallback",
        "server": "local-file",
        "database": "finquant_backup.db",
        "driver": "sqlite3",
        "conn_str": SQLITE_FALLBACK_PATH,
        "note": f"Dự phòng SQLite ({prev_note})",
    })


def ensure_db():
    if _DB_STATE["initialized"]:
        return
    with _INIT_LOCK:
        if _DB_STATE["initialized"]:
            return
        if not _init_sqlserver():
            _init_sqlite_fallback()


def _connect():
    ensure_db()
    if _DB_STATE["engine"] == "sqlserver":
        import pyodbc

        is_az = bool(_DB_STATE.get("is_azure"))
        t_out = 60 if is_az else 5
        delays = _AZURE_RUNTIME_WAKE_BACKOFF_SECS if is_az else ()
        for attempt in range(len(delays) + 1):
            try:
                return pyodbc.connect(_DB_STATE["conn_str"], autocommit=True, timeout=t_out), True
            except Exception as exc:
                if is_az and attempt < len(delays) and _is_transient_azure_wake_error(str(exc)):
                    time.sleep(delays[attempt])
                    continue
                raise
    conn = sqlite3.connect(SQLITE_FALLBACK_PATH)
    return conn, False


def get_db_status() -> dict:
    ensure_db()
    return {
        "engine": _DB_STATE["engine"],
        "is_sqlserver": _DB_STATE["engine"] == "sqlserver",
        "server": _DB_STATE["server"],
        "database": _DB_STATE["database"],
        "driver": _DB_STATE["driver"],
        "label": _DB_STATE["note"],
    }


def reconnect_sqlserver() -> dict:
    """Thử đánh thức và kết nối lại SQL Server / Azure SQL mà không cần khởi động lại backend."""
    with _INIT_LOCK:
        if _DB_STATE["initialized"] and _DB_STATE["engine"] == "sqlserver" and _DB_STATE.get("conn_str"):
            try:
                import pyodbc

                with pyodbc.connect(_DB_STATE["conn_str"], autocommit=True, timeout=10) as tconn:
                    tconn.cursor().execute("SELECT 1")
                return {
                    "engine": _DB_STATE["engine"],
                    "is_sqlserver": True,
                    "server": _DB_STATE["server"],
                    "database": _DB_STATE["database"],
                    "driver": _DB_STATE["driver"],
                    "label": _DB_STATE["note"],
                }
            except Exception:
                pass

        if not _init_sqlserver():
            _init_sqlite_fallback()

        return {
            "engine": _DB_STATE["engine"],
            "is_sqlserver": _DB_STATE["engine"] == "sqlserver",
            "server": _DB_STATE["server"],
            "database": _DB_STATE["database"],
            "driver": _DB_STATE["driver"],
            "label": _DB_STATE["note"],
        }


def register_user(username: str, display_name: str, password: str, email: str = "", role_title: str = "") -> dict:
    uname = username.strip().lower()
    dname = display_name.strip() or uname
    clean_email = email.strip().lower()
    if len(uname) < 3:
        raise ValueError("Tên đăng nhập phải từ 3 ký tự trở lên.")
    if len(password) < 6:
        raise ValueError("Mật khẩu phải từ 6 ký tự trở lên để đảm bảo an toàn.")
    if clean_email and ("@" not in clean_email or "." not in clean_email.split("@")[-1]):
        raise ValueError("Địa chỉ Email không hợp lệ.")

    role = role_title.strip() or "Nhà đầu tư FinQuant"
    avatar_bg = AVATAR_PALETTE[hash(uname) % len(AVATAR_PALETTE)]
    initials = _make_initials(dname)
    pw_hash = _hash_password(password)

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT UserId FROM Users WHERE Username = ?", (uname,))
        if cur.fetchone():
            raise ValueError(f"Tên đăng nhập '{uname}' đã tồn tại.")
        if clean_email:
            cur.execute("SELECT UserId FROM Users WHERE LOWER(Email) = ?", (clean_email,))
            if cur.fetchone():
                raise ValueError(f"Email '{clean_email}' đã được gắn với một tài khoản khác.")

        # Mọi tài khoản tự đăng ký qua cổng người dùng bắt buộc 100% mang vai trò 'user' (không bao giờ là 'admin')
        now_vn = _now_vn()
        if is_mssql:
            cur.execute(
                """
                INSERT INTO dbo.Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, UserRole, IsLocked, CreatedAt)
                OUTPUT INSERTED.UserId
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'user', 0, ?)
                """,
                (uname, dname, clean_email or None, pw_hash, role, avatar_bg, initials, now_vn),
            )
            uid = int(cur.fetchone()[0])
        else:
            cur.execute(
                "INSERT INTO Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, UserRole, IsLocked, CreatedAt) VALUES (?,?,?,?,?,?,?,1,'user',0,?)",
                (uname, dname, clean_email or None, pw_hash, role, avatar_bg, initials, now_vn.isoformat()),
            )
            uid = int(cur.lastrowid)
            conn.commit()
    finally:
        conn.close()

    log_audit(uname, "REGISTER_USER", f"Đăng ký tài khoản USER mới ({clean_email or 'không email'})")
    return _create_session_for_user(uid)


def login_user(username: str, password: str) -> dict:
    ident = username.strip().lower()
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT UserId, PasswordHash, IsLocked, Username FROM Users WHERE LOWER(Username) = ? OR LOWER(Email) = ?",
            (ident, ident),
        )
        row = cur.fetchone()
        if not row or not _verify_password(password, row[1]):
            raise ValueError("Sai tên đăng nhập/email hoặc mật khẩu.")
        if bool(row[2]):
            raise ValueError("Tài khoản này đang bị Quản trị viên tạm khóa.")
        uid = int(row[0])
    finally:
        conn.close()
    return _create_session_for_user(uid)


def _create_session_for_user(user_id: int) -> dict:
    token = secrets.token_urlsafe(32)
    now = _now_vn()
    exp = now + dt.timedelta(days=30)
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        if is_mssql:
            cur.execute(
                "INSERT INTO dbo.AuthSessions (Token, UserId, CreatedAt, ExpiresAt) VALUES (?, ?, ?, ?)",
                (token, user_id, now, exp),
            )
        else:
            cur.execute(
                "INSERT INTO AuthSessions (Token, UserId, CreatedAt, ExpiresAt) VALUES (?, ?, ?, ?)",
                (token, user_id, now.isoformat(), exp.isoformat()),
            )
            conn.commit()
        user = _fetch_user_by_id(cur, user_id)
    finally:
        conn.close()
    return {"token": token, "user": user}


def _normalize_role(raw_role) -> str:
    return "admin" if str(raw_role or "").strip().lower() == "admin" else "user"


def _fetch_user_by_id(cur, user_id: int) -> dict | None:
    cur.execute(
        """
        SELECT UserId, Username, DisplayName, Email, RoleTitle, AvatarBg, Initials,
               Verified, UserRole, IsLocked, AvatarUrl, Phone, Bio
        FROM Users WHERE UserId = ?
        """,
        (user_id,),
    )
    r = cur.fetchone()
    if not r:
        return None
    u_role = _normalize_role(r[8])
    locked = bool(r[9]) if len(r) > 9 and r[9] is not None else False
    return {
        "id": int(r[0]),
        "username": r[1],
        "display_name": r[2],
        "email": r[3] or "",
        "role_title": r[4],
        "avatar_bg": r[5],
        "initials": r[6],
        "verified": bool(r[7]),
        "user_role": u_role,
        "is_admin": u_role == "admin",
        "is_locked": locked,
        "avatar_url": (r[10] or "") if len(r) > 10 else "",
        "phone": (r[11] or "") if len(r) > 11 else "",
        "bio": (r[12] or "") if len(r) > 12 else "",
    }


def update_user_profile(
    user_id: int,
    display_name: str,
    email: str,
    phone: str,
    role_title: str,
    bio: str,
    avatar_bg: str,
    avatar_url: str | None = None,
) -> dict:
    dname = display_name.strip()
    if len(dname) < 2:
        raise ValueError("Tên hiển thị phải từ 2 ký tự trở lên.")
    clean_email = email.strip().lower()
    if clean_email and ("@" not in clean_email or "." not in clean_email.split("@")[-1]):
        raise ValueError("Địa chỉ Email không hợp lệ.")
    clean_phone = phone.strip()[:22]
    clean_title = role_title.strip()[:78] or "Nhà đầu tư Cá nhân"
    clean_bio = bio.strip()[:480]
    clean_bg = avatar_bg.strip() if avatar_bg.strip() in AVATAR_PALETTE else AVATAR_PALETTE[0]
    initials = _make_initials(dname)

    if avatar_url is not None:
        av_clean = avatar_url.strip()
        if av_clean:
            if av_clean.startswith("data:"):
                raise ValueError("CSDL SQL chỉ lưu đường dẫn URL của ảnh từ Cloud, không lưu nhị phân ảnh trực tiếp.")
            if not av_clean.startswith(("https://", "http://", "/uploads/")):
                raise ValueError("URL ảnh đại diện chỉ chấp nhận giao thức https://, http:// hoặc /uploads/.")
            if len(av_clean) > 495:
                raise ValueError("Đường dẫn URL ảnh vượt quá độ dài cho phép.")
    else:
        av_clean = None

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        if clean_email:
            cur.execute("SELECT UserId FROM Users WHERE LOWER(Email) = ? AND UserId <> ?", (clean_email, user_id))
            if cur.fetchone():
                raise ValueError(f"Email '{clean_email}' đã được sử dụng bởi tài khoản khác.")

        if avatar_url is not None:
            cur.execute(
                """
                UPDATE Users
                SET DisplayName = ?, Email = ?, Phone = ?, RoleTitle = ?, Bio = ?, AvatarBg = ?, Initials = ?, AvatarUrl = ?
                WHERE UserId = ?
                """,
                (dname, clean_email or None, clean_phone or None, clean_title, clean_bio or None, clean_bg, initials, av_clean or None, user_id),
            )
        else:
            cur.execute(
                """
                UPDATE Users
                SET DisplayName = ?, Email = ?, Phone = ?, RoleTitle = ?, Bio = ?, AvatarBg = ?, Initials = ?
                WHERE UserId = ?
                """,
                (dname, clean_email or None, clean_phone or None, clean_title, clean_bio or None, clean_bg, initials, user_id),
            )

        # Đồng bộ tên hiển thị & màu đại diện trên các bài thảo luận đã đăng
        cur.execute(
            "UPDATE CommunityPosts SET AuthorName = ?, AuthorRole = ?, AvatarBg = ?, Initials = ? WHERE UserId = ?",
            (dname, clean_title, clean_bg, initials, user_id),
        )
        cur.execute(
            "UPDATE CommunityComments SET AuthorName = ? WHERE UserId = ?",
            (dname, user_id),
        )
        if not is_mssql:
            conn.commit()
        updated = _fetch_user_by_id(cur, user_id)
    finally:
        conn.close()

    if updated:
        log_audit(updated["username"], "PROFILE_UPDATE", f"Cập nhật hồ sơ cá nhân ({dname})")
    return updated or {}


def update_user_avatar_url(user_id: int, avatar_url: str, provider: str = "Cloud") -> dict:
    clean_url = avatar_url.strip()
    if clean_url:
        if clean_url.startswith("data:"):
            raise ValueError("SQL chỉ lưu URL từ Cloud Storage, không lưu chuỗi nhị phân ảnh.")
        if not clean_url.startswith(("https://", "http://", "/uploads/")):
            raise ValueError("URL ảnh đại diện không hợp lệ.")
        if len(clean_url) > 495:
            raise ValueError("Đường dẫn URL ảnh vượt quá độ dài cho phép.")
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("UPDATE Users SET AvatarUrl = ? WHERE UserId = ?", (clean_url or None, user_id))
        if not is_mssql:
            conn.commit()
        updated = _fetch_user_by_id(cur, user_id)
    finally:
        conn.close()
    if updated:
        log_audit(updated["username"], "AVATAR_CLOUD_UPLOAD", f"Lưu URL ảnh từ {provider} vào SQL: {clean_url[:80]}")
    return updated or {}


def change_user_password(user_id: int, current_password: str, new_password: str) -> bool:
    if len(new_password) < 6:
        raise ValueError("Mật khẩu mới phải từ 6 ký tự trở lên.")
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT Username, PasswordHash FROM Users WHERE UserId = ?", (user_id,))
        row = cur.fetchone()
        if not row or not _verify_password(current_password, row[1]):
            raise ValueError("Mật khẩu hiện tại không chính xác.")
        uname = row[0]
        cur.execute("UPDATE Users SET PasswordHash = ? WHERE UserId = ?", (_hash_password(new_password), user_id))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    log_audit(uname, "PASSWORD_CHANGE", "Người dùng tự đổi mật khẩu trong Quản lý tài khoản")
    return True


def get_user_by_token(token: str | None) -> dict | None:
    if not token:
        return None
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT UserId, ExpiresAt FROM AuthSessions WHERE Token = ?", (token.strip(),))
        row = cur.fetchone()
        if not row:
            return None
        exp_val = row[1]
        if exp_val is not None:
            try:
                exp_dt = _parse_db_dt(exp_val)
                if exp_dt is not None and exp_dt < _now_vn():
                    cur.execute("DELETE FROM AuthSessions WHERE Token = ?", (token.strip(),))
                    if not is_mssql:
                        conn.commit()
                    return None
            except Exception:
                pass
        user_obj = _fetch_user_by_id(cur, int(row[0]))
        if user_obj and user_obj.get("is_locked"):
            return None
        return user_obj
    finally:
        conn.close()


def logout_token(token: str | None):
    if not token:
        return
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM AuthSessions WHERE Token = ?", (token.strip(),))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()


def list_posts(current_user_id: int | None = None) -> list[dict]:
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT p.PostId, p.UserId, p.AuthorName, p.AuthorRole, p.AuthorVerified, p.AvatarBg, p.Initials,
                   p.Sentiment, p.TickersCsv, p.Title, p.Content, p.AiNote, p.LikesCount, p.CreatedAt, p.ChartJson,
                   u.AvatarUrl, u.UserRole
            FROM CommunityPosts p
            LEFT JOIN Users u ON p.UserId = u.UserId
            ORDER BY p.PostId DESC
            """
        )
        post_rows = cur.fetchall()

        cur.execute(
            "SELECT CommentId, PostId, AuthorName, Content, CreatedAt FROM CommunityComments ORDER BY CommentId ASC"
        )
        comments_by_post: dict[int, list] = {}
        for cr in cur.fetchall():
            pid = int(cr[1])
            comments_by_post.setdefault(pid, []).append({
                "id": str(cr[0]),
                "author": cr[2],
                "text": cr[3],
                "time": _format_rel_time(cr[4]),
            })

        liked_ids = set()
        saved_ids = set()
        if current_user_id:
            cur.execute("SELECT PostId FROM PostLikes WHERE UserId = ?", (current_user_id,))
            liked_ids = {int(x[0]) for x in cur.fetchall()}
            cur.execute("SELECT PostId FROM PostBookmarks WHERE UserId = ?", (current_user_id,))
            saved_ids = {int(x[0]) for x in cur.fetchall()}

        posts = []
        for r in post_rows:
            pid = int(r[0])
            tickers = [t.strip().upper() for t in str(r[8] or "").split(",") if t.strip()]
            chart_obj = None
            if len(r) > 14 and r[14]:
                try:
                    chart_obj = json.loads(r[14])
                except Exception:
                    chart_obj = None
            posts.append({
                "id": str(pid),
                "user_id": int(r[1]) if r[1] is not None else None,
                "author": r[2],
                "role": r[3],
                "verified": bool(r[4]),
                "avatarBg": r[5],
                "initials": r[6],
                "avatarUrl": (r[15] or "") if len(r) > 15 else "",
                "authorRole": _normalize_role(r[16]) if len(r) > 16 and r[16] else "user",
                "sentiment": r[7],
                "tickers": tickers or ["VN30"],
                "title": r[9],
                "content": r[10],
                "aiNote": r[11],
                "chartSnapshot": chart_obj,
                "likes": int(r[12]),
                "liked": pid in liked_ids,
                "saved": pid in saved_ids,
                "time": _format_rel_time(r[13]),
                "comments": comments_by_post.get(pid, []),
            })
        return posts
    finally:
        conn.close()


def create_post(
    user: dict | None,
    title: str,
    content: str,
    tickers: list[str],
    sentiment: str,
    ai_note: str | None = None,
    guest_name: str = "",
    chart_snapshot: dict | None = None,
) -> dict:
    body = content.strip()
    if not body:
        raise ValueError("Nội dung bài viết không được để trống.")
    sent = sentiment if sentiment in ("bullish", "neutral", "bearish") else "bullish"
    t_csv = ",".join(t.strip().upper() for t in tickers if t.strip()) or "VN30"
    head = title.strip() or f"Góc nhìn nhanh về #{t_csv.split(',')[0]}"
    chart_str = json.dumps(chart_snapshot, ensure_ascii=False) if chart_snapshot else None

    if user:
        uid = user["id"]
        author = user["display_name"]
        role = user["role_title"]
        verified = 1 if user.get("verified", True) else 0
        avatar_bg = user["avatar_bg"]
        initials = user["initials"]
    else:
        uid = None
        author = guest_name.strip() or "Nhà đầu tư Khách"
        role = "Thành viên Cộng đồng"
        verified = 0
        avatar_bg = "from-slate-600 to-slate-500"
        initials = _make_initials(author)

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        now_vn = _now_vn()
        if is_mssql:
            cur.execute(
                """
                INSERT INTO dbo.CommunityPosts
                    (UserId, AuthorName, AuthorRole, AuthorVerified, AvatarBg, Initials, Sentiment, TickersCsv, Title, Content, AiNote, ChartJson, LikesCount, CreatedAt)
                OUTPUT INSERTED.PostId
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
                """,
                (uid, author, role, verified, avatar_bg, initials, sent, t_csv, head, body, ai_note, chart_str, now_vn),
            )
            pid = int(cur.fetchone()[0])
        else:
            cur.execute(
                """
                INSERT INTO CommunityPosts
                    (UserId, AuthorName, AuthorRole, AuthorVerified, AvatarBg, Initials, Sentiment, TickersCsv, Title, Content, AiNote, ChartJson, LikesCount, CreatedAt)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?)
                """,
                (uid, author, role, verified, avatar_bg, initials, sent, t_csv, head, body, ai_note, chart_str, now_vn.isoformat()),
            )
            pid = int(cur.lastrowid)
            conn.commit()
    finally:
        conn.close()

    return {
        "id": str(pid),
        "user_id": uid,
        "author": author,
        "role": role,
        "verified": bool(verified),
        "avatarBg": avatar_bg,
        "initials": initials,
        "sentiment": sent,
        "tickers": t_csv.split(","),
        "title": head,
        "content": body,
        "aiNote": ai_note,
        "chartSnapshot": chart_snapshot,
        "likes": 0,
        "liked": False,
        "saved": False,
        "time": "Vừa xong",
        "comments": [],
    }


def update_post(post_id: int, user: dict, title: str, content: str, sentiment: str) -> dict:
    body = content.strip()
    if not body:
        raise ValueError("Nội dung bài viết không được để trống.")
    sent = sentiment if sentiment in ("bullish", "neutral", "bearish") else "bullish"
    head = title.strip() or "Cập nhật góc nhìn định lượng"
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT UserId FROM CommunityPosts WHERE PostId = ?", (post_id,))
        row = cur.fetchone()
        if not row:
            raise ValueError("Không tìm thấy bài viết.")
        if not user.get("is_admin") and (row[0] is None or int(row[0]) != int(user["id"])):
            raise ValueError("Bạn chỉ có thể chỉnh sửa bài viết của chính mình.")
        cur.execute(
            "UPDATE CommunityPosts SET Title = ?, Content = ?, Sentiment = ? WHERE PostId = ?",
            (head, body, sent, post_id),
        )
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    return {"id": str(post_id), "title": head, "content": body, "sentiment": sent}


def delete_post(post_id: int, user: dict) -> bool:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT UserId FROM CommunityPosts WHERE PostId = ?", (post_id,))
        row = cur.fetchone()
        if not row:
            raise ValueError("Không tìm thấy bài viết.")
        if not user.get("is_admin") and (row[0] is None or int(row[0]) != int(user["id"])):
            raise ValueError("Bạn chỉ có thể xóa bài viết của chính mình.")
        cur.execute("DELETE FROM CommunityComments WHERE PostId = ?", (post_id,))
        cur.execute("DELETE FROM PostLikes WHERE PostId = ?", (post_id,))
        cur.execute("DELETE FROM PostBookmarks WHERE PostId = ?", (post_id,))
        cur.execute("DELETE FROM CommunityPosts WHERE PostId = ?", (post_id,))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    return True


def add_comment(post_id: int, user: dict | None, content: str, guest_name: str = "") -> dict:
    txt = content.strip()
    if not txt:
        raise ValueError("Nội dung bình luận trống.")
    uid = user["id"] if user else None
    author = user["display_name"] if user else (guest_name.strip() or "Nhà đầu tư Khách")

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        now_vn = _now_vn()
        if is_mssql:
            cur.execute(
                """
                INSERT INTO dbo.CommunityComments (PostId, UserId, AuthorName, Content, CreatedAt)
                OUTPUT INSERTED.CommentId
                VALUES (?, ?, ?, ?, ?)
                """,
                (post_id, uid, author, txt, now_vn),
            )
            cid = int(cur.fetchone()[0])
        else:
            cur.execute(
                "INSERT INTO CommunityComments (PostId, UserId, AuthorName, Content, CreatedAt) VALUES (?,?,?,?,?)",
                (post_id, uid, author, txt, now_vn.isoformat()),
            )
            cid = int(cur.lastrowid)
            conn.commit()
    finally:
        conn.close()

    return {"id": str(cid), "author": author, "text": txt, "time": "Vừa xong"}


def toggle_like(post_id: int, user: dict | None) -> dict:
    if not user:
        raise ValueError("Vui lòng đăng nhập để thả tim bài viết.")
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        uid = user["id"]
        cur.execute("SELECT 1 FROM PostLikes WHERE PostId = ? AND UserId = ?", (post_id, uid))
        if cur.fetchone():
            cur.execute("DELETE FROM PostLikes WHERE PostId = ? AND UserId = ?", (post_id, uid))
            cur.execute("UPDATE CommunityPosts SET LikesCount = CASE WHEN LikesCount > 0 THEN LikesCount - 1 ELSE 0 END WHERE PostId = ?", (post_id,))
            liked = False
        else:
            cur.execute("INSERT INTO PostLikes (PostId, UserId) VALUES (?, ?)", (post_id, uid))
            cur.execute("UPDATE CommunityPosts SET LikesCount = LikesCount + 1 WHERE PostId = ?", (post_id,))
            liked = True
        if not is_mssql:
            conn.commit()
        cur.execute("SELECT LikesCount FROM CommunityPosts WHERE PostId = ?", (post_id,))
        r = cur.fetchone()
        cnt = int(r[0]) if r else 0
    finally:
        conn.close()
    return {"likes": cnt, "liked": liked}


def toggle_bookmark(post_id: int, user_id: int) -> dict:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT 1 FROM PostBookmarks WHERE PostId = ? AND UserId = ?", (post_id, user_id))
        if cur.fetchone():
            cur.execute("DELETE FROM PostBookmarks WHERE PostId = ? AND UserId = ?", (post_id, user_id))
            saved = False
        else:
            cur.execute("INSERT INTO PostBookmarks (PostId, UserId) VALUES (?, ?)", (post_id, user_id))
            saved = True
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    return {"saved": saved}


def get_user_watchlist(user_id: int) -> list[str]:
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT Ticker FROM UserWatchlists WHERE UserId = ? ORDER BY Ticker ASC", (user_id,))
        return [r[0] for r in cur.fetchall()]
    finally:
        conn.close()


def toggle_user_watchlist(user_id: int, ticker: str) -> list[str]:
    tk = ticker.strip().upper()
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT 1 FROM UserWatchlists WHERE UserId = ? AND Ticker = ?", (user_id, tk))
        if cur.fetchone():
            cur.execute("DELETE FROM UserWatchlists WHERE UserId = ? AND Ticker = ?", (user_id, tk))
        else:
            cur.execute("INSERT INTO UserWatchlists (UserId, Ticker) VALUES (?, ?)", (user_id, tk))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    return get_user_watchlist(user_id)


def save_forecast_history(user_id: int | None, result_payload: dict) -> int | None:
    try:
        fc = result_payload.get("forecast") or []
        if not fc:
            return None
        ticker = str(result_payload.get("ticker", "")).upper()
        horizon = int(result_payload.get("horizon", len(fc)))
        years = int(result_payload.get("years", 5))
        raw_base = str(result_payload.get("last_date", "")).strip()[:10]
        if len(raw_base) == 10 and "/" in raw_base:
            parts_d = raw_base.split("/")
            base_date = f"{parts_d[2]}-{parts_d[1]}-{parts_d[0]}" if len(parts_d) == 3 and len(parts_d[2]) == 4 else raw_base
        else:
            base_date = raw_base
        last_close = float(result_payload.get("last_close", 0.0))
        pred_final = float(fc[-1].get("mean", last_close))
        exp_ret = round(((pred_final - last_close) / max(1e-9, last_close)) * 100.0, 2)
        metrics = result_payload.get("metrics") or {}
        rmse_v = float(metrics.get("RMSE") or 0.0)
        mape_v = float(metrics.get("MAPE") or 0.0)
        da_v = float(metrics.get("DA") or 0.0)
        fc_json = json.dumps(fc, ensure_ascii=False)

        conn, is_mssql = _connect()
        try:
            cur = conn.cursor()
            now_vn = _now_vn()
            if is_mssql:
                cur.execute(
                    """
                    INSERT INTO dbo.ForecastHistory
                        (UserId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal, ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt)
                    OUTPUT INSERTED.ForecastId
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (user_id, ticker, horizon, years, base_date, last_close, pred_final, exp_ret, rmse_v, mape_v, da_v, fc_json, now_vn),
                )
                return int(cur.fetchone()[0])
            else:
                cur.execute(
                    """
                    INSERT INTO ForecastHistory
                        (UserId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal, ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (user_id, ticker, horizon, years, base_date, last_close, pred_final, exp_ret, rmse_v, mape_v, da_v, fc_json, now_vn.isoformat()),
                )
                conn.commit()
                return int(cur.lastrowid)
        finally:
            conn.close()
    except Exception:
        return None


def list_forecast_history(ticker: str | None = None, limit: int = 12) -> list[dict]:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        tk = (ticker or "").strip().upper()
        if is_mssql:
            if tk:
                cur.execute(
                    f"""
                    SELECT TOP ({int(limit)}) ForecastId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal,
                           ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt
                    FROM dbo.ForecastHistory
                    WHERE Ticker = ?
                    ORDER BY ForecastId DESC
                    """,
                    (tk,),
                )
            else:
                cur.execute(
                    f"""
                    SELECT TOP ({int(limit)}) ForecastId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal,
                           ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt
                    FROM dbo.ForecastHistory
                    ORDER BY ForecastId DESC
                    """
                )
        else:
            if tk:
                cur.execute(
                    """
                    SELECT ForecastId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal,
                           ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt
                    FROM ForecastHistory
                    WHERE Ticker = ?
                    ORDER BY ForecastId DESC LIMIT ?
                    """,
                    (tk, int(limit)),
                )
            else:
                cur.execute(
                    """
                    SELECT ForecastId, Ticker, Horizon, Years, BaseDate, LastClose, PredFinal,
                           ExpectedRetPct, Rmse, Mape, Da, ForecastJson, CreatedAt
                    FROM ForecastHistory
                    ORDER BY ForecastId DESC LIMIT ?
                    """,
                    (int(limit),),
                )
        out = []
        for r in cur.fetchall():
            try:
                pts = json.loads(r[11]) if r[11] else []
            except Exception:
                pts = []
            out.append({
                "id": int(r[0]),
                "ticker": r[1],
                "horizon": int(r[2]),
                "years": int(r[3]),
                "base_date": r[4],
                "last_close": float(r[5]),
                "pred_final": float(r[6]),
                "expected_ret_pct": float(r[7]),
                "rmse": float(r[8]),
                "mape": float(r[9]),
                "da": float(r[10]),
                "forecast": pts,
                "created_at": _format_rel_time(r[12]),
            })
        return out
    finally:
        conn.close()


def list_price_alerts(user_id: int | None = None) -> list[dict]:
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        if user_id:
            cur.execute(
                """
                SELECT AlertId, UserId, Ticker, ConditionType, Threshold, Note, IsActive, CreatedAt, LastTriggeredAt, LastEmailSentAt
                FROM PriceAlerts
                WHERE UserId = ? OR UserId IS NULL
                ORDER BY AlertId DESC
                """,
                (user_id,),
            )
        else:
            cur.execute(
                """
                SELECT AlertId, UserId, Ticker, ConditionType, Threshold, Note, IsActive, CreatedAt, LastTriggeredAt, LastEmailSentAt
                FROM PriceAlerts
                WHERE UserId IS NULL
                ORDER BY AlertId DESC
                """
            )
        items = []
        for r in cur.fetchall():
            items.append({
                "id": int(r[0]),
                "user_id": int(r[1]) if r[1] is not None else None,
                "ticker": r[2],
                "condition_type": r[3],
                "threshold": float(r[4]),
                "note": r[5] or "",
                "is_active": bool(r[6]),
                "created_at": _format_rel_time(r[7]),
                "last_triggered_at": _format_rel_time(r[8]) if r[8] else None,
                "email_notified": bool(r[9]),
            })
        return items
    finally:
        conn.close()


def list_active_user_alerts_with_emails() -> list[dict]:
    """Lấy danh sách cảnh báo đang bật của người dùng kèm địa chỉ Gmail để giám sát gửi thông báo chủ động."""
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT a.AlertId, a.UserId, a.Ticker, a.ConditionType, a.Threshold, a.Note, a.IsActive,
                   a.LastEmailSentAt, u.Username, u.DisplayName, u.Email
            FROM PriceAlerts a
            INNER JOIN Users u ON a.UserId = u.UserId
            WHERE a.IsActive = 1 AND (u.IsLocked = 0 OR u.IsLocked IS NULL)
            """
        )
        now = _now_vn()
        out = []
        for r in cur.fetchall():
            last_em_dt = _parse_db_dt(r[7]) if r[7] else None
            cooldown_active = bool(last_em_dt is not None and (now - last_em_dt).total_seconds() < 6 * 3600)
            out.append({
                "id": int(r[0]),
                "user_id": int(r[1]),
                "ticker": r[2],
                "condition_type": r[3],
                "threshold": float(r[4]),
                "note": r[5] or "",
                "is_active": bool(r[6]),
                "email_cooldown_active": cooldown_active,
                "username": r[8] or "",
                "display_name": r[9] or "",
                "email": r[10] or "",
            })
        return out
    finally:
        conn.close()


def mark_alert_triggered(alert_id: int, email_sent: bool = False) -> None:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        now = _now_vn()
        ts_val = now if is_mssql else now.isoformat()
        if email_sent:
            cur.execute(
                "UPDATE PriceAlerts SET LastTriggeredAt = ?, LastEmailSentAt = ? WHERE AlertId = ?",
                (ts_val, ts_val, int(alert_id)),
            )
        else:
            cur.execute(
                "UPDATE PriceAlerts SET LastTriggeredAt = ? WHERE AlertId = ?",
                (ts_val, int(alert_id)),
            )
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()


def create_price_alert(
    user_id: int | None,
    ticker: str,
    condition_type: str,
    threshold: float,
    note: str = "",
) -> dict:
    tk = ticker.strip().upper()
    if not tk:
        raise ValueError("Vui lòng chọn mã tài sản.")
    allowed = {"price_above", "price_below", "rsi_below", "rsi_above", "change_pct_above"}
    ctype = condition_type if condition_type in allowed else "price_above"
    thr = float(threshold)
    clean_note = note.strip()[:240]

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        now_vn = _now_vn()
        if is_mssql:
            cur.execute(
                """
                INSERT INTO dbo.PriceAlerts (UserId, Ticker, ConditionType, Threshold, Note, IsActive, CreatedAt)
                OUTPUT INSERTED.AlertId
                VALUES (?, ?, ?, ?, ?, 1, ?)
                """,
                (user_id, tk, ctype, thr, clean_note, now_vn),
            )
            aid = int(cur.fetchone()[0])
        else:
            cur.execute(
                """
                INSERT INTO PriceAlerts (UserId, Ticker, ConditionType, Threshold, Note, IsActive, CreatedAt)
                VALUES (?, ?, ?, ?, ?, 1, ?)
                """,
                (user_id, tk, ctype, thr, clean_note, now_vn.isoformat()),
            )
            aid = int(cur.lastrowid)
            conn.commit()
    finally:
        conn.close()
    return {
        "id": aid,
        "user_id": user_id,
        "ticker": tk,
        "condition_type": ctype,
        "threshold": thr,
        "note": clean_note,
        "is_active": True,
        "created_at": "Vừa xong",
    }


def delete_price_alert(alert_id: int, user_id: int | None = None, is_admin: bool = False) -> bool:
    if not is_admin and not user_id:
        raise ValueError("Vui lòng đăng nhập để xóa cảnh báo của bạn.")
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT UserId FROM PriceAlerts WHERE AlertId = ?", (alert_id,))
        row = cur.fetchone()
        if not row:
            raise ValueError("Không tìm thấy cảnh báo này.")
        owner_id = int(row[0]) if row[0] is not None else None
        if not is_admin:
            if owner_id is None:
                raise ValueError("Cảnh báo mặc định của hệ thống chỉ Quản trị viên mới có quyền xóa.")
            if owner_id != int(user_id):
                raise ValueError("Bạn chỉ có thể xóa cảnh báo do chính mình tạo.")
        cur.execute("DELETE FROM PriceAlerts WHERE AlertId = ?", (alert_id,))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    return True


def log_audit(actor_name: str, action_type: str, target_info: str):
    try:
        conn, is_mssql = _connect()
        try:
            cur = conn.cursor()
            now_vn = _now_vn()
            if is_mssql:
                cur.execute(
                    "INSERT INTO dbo.AuditLogs (ActorName, ActionType, TargetInfo, CreatedAt) VALUES (?, ?, ?, ?)",
                    (actor_name[:95], action_type[:48], target_info[:490], now_vn),
                )
            else:
                cur.execute(
                    "INSERT INTO AuditLogs (ActorName, ActionType, TargetInfo, CreatedAt) VALUES (?, ?, ?, ?)",
                    (actor_name[:95], action_type[:48], target_info[:490], now_vn.isoformat()),
                )
                conn.commit()
        finally:
            conn.close()
    except Exception:
        pass


def list_audit_logs(limit: int = 40) -> list[dict]:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        if is_mssql:
            cur.execute(
                f"SELECT TOP ({int(limit)}) LogId, ActorName, ActionType, TargetInfo, CreatedAt FROM dbo.AuditLogs WHERE ActionType <> 'TZ_VN_SYNC' ORDER BY LogId DESC"
            )
        else:
            cur.execute(
                "SELECT LogId, ActorName, ActionType, TargetInfo, CreatedAt FROM AuditLogs WHERE ActionType <> 'TZ_VN_SYNC' ORDER BY LogId DESC LIMIT ?",
                (int(limit),),
            )
        return [
            {
                "id": int(r[0]),
                "actor": r[1],
                "action": r[2],
                "target": r[3],
                "time": _format_rel_time(r[4]),
                "exact_time": _format_exact_time(r[4]),
            }
            for r in cur.fetchall()
        ]
    finally:
        conn.close()


def _mask_email(email: str) -> str:
    if "@" not in email:
        return email
    local, dom = email.split("@", 1)
    if len(local) <= 2:
        return f"{local[0]}***@{dom}"
    return f"{local[:2]}***{local[-1]}@{dom}"


def get_smtp_status() -> dict:
    load_dotenv_files()
    smtp_user = os.environ.get("SMTP_EMAIL", "").strip()
    smtp_pwd = os.environ.get("SMTP_APP_PASSWORD", "").replace(" ", "").strip()
    return {
        "configured": bool(smtp_user and smtp_pwd),
        "smtp_email": smtp_user or None,
        "host": os.environ.get("SMTP_HOST", "smtp.gmail.com"),
        "port": int(os.environ.get("SMTP_PORT", "587")),
    }


def send_gmail_otp(to_email: str, username: str, otp_code: str) -> tuple[bool, str]:
    load_dotenv_files()
    smtp_user = os.environ.get("SMTP_EMAIL", "").strip()
    smtp_pwd = os.environ.get("SMTP_APP_PASSWORD", "").replace(" ", "").strip()
    smtp_host = os.environ.get("SMTP_HOST", "smtp.gmail.com").strip() or "smtp.gmail.com"
    smtp_port = int(os.environ.get("SMTP_PORT", "587"))

    if not smtp_user or not smtp_pwd:
        return False, "Chưa điền SMTP_APP_PASSWORD (16 ký tự App Password của Gmail) trong file .env"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"[FinQuant PRO] Mã xác thực khôi phục mật khẩu: {otp_code}"
    msg["From"] = f"FinQuant PRO Security <{smtp_user}>"
    msg["To"] = to_email

    html = f"""
    <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;background:#090C12;color:#F8FAFC;border-radius:16px;padding:28px;border:1px solid #1E293B;">
      <div style="font-size:13px;font-weight:700;color:#38BDF8;letter-spacing:1px;">FINQUANT PRO • SECURITY</div>
      <h2 style="margin:10px 0 8px;color:#FFFFFF;font-size:20px;">Yêu cầu đặt lại mật khẩu</h2>
      <p style="color:#94A3B8;font-size:14px;line-height:1.6;">
        Xin chào <b style="color:#FFFFFF;">{username}</b>, hệ thống nhận được yêu cầu khôi phục mật khẩu cho tài khoản của bạn trên nền tảng dự báo định lượng <b>FinQuant PRO</b>.
      </p>
      <div style="margin:22px 0;padding:18px;background:#111622;border:1px solid #2563EB;border-radius:12px;text-align:center;">
        <div style="font-size:11px;color:#94A3B8;text-transform:uppercase;letter-spacing:1.5px;">Mã xác thực OTP (hiệu lực 10 phút)</div>
        <div style="margin-top:8px;font-family:monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#38BDF8;">{otp_code}</div>
      </div>
      <p style="color:#64748B;font-size:12px;line-height:1.5;">
        Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này. Tuyệt đối không chia sẻ mã OTP cho bất kỳ ai.
      </p>
    </div>
    """
    msg.attach(MIMEText(html, "html", "utf-8"))

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(smtp_user, smtp_pwd)
            server.sendmail(smtp_user, [to_email], msg.as_string())
        return True, f"Đã gửi mã OTP tới hộp thư {to_email}"
    except Exception as exc:
        return False, f"Lỗi kết nối Gmail SMTP: {exc}"


def send_gmail_price_alert(
    *,
    to_email: str,
    display_name: str,
    ticker: str,
    asset_name: str,
    condition_label: str,
    threshold_str: str,
    current_str: str,
    note: str = "",
) -> tuple[bool, str]:
    """Gửi email thông báo HTML chuyên nghiệp khi Cảnh báo giá & tín hiệu RSI của người dùng khớp ngưỡng."""
    load_dotenv_files()
    smtp_user = os.environ.get("SMTP_EMAIL", "").strip()
    smtp_pwd = os.environ.get("SMTP_APP_PASSWORD", "").replace(" ", "").strip()
    smtp_host = os.environ.get("SMTP_HOST", "smtp.gmail.com").strip() or "smtp.gmail.com"
    smtp_port = int(os.environ.get("SMTP_PORT", "587"))

    if not smtp_user or not smtp_pwd:
        return False, "Chưa cấu hình SMTP_EMAIL / SMTP_APP_PASSWORD"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"[FinQuant PRO] Cảnh báo khớp lệnh: {ticker} ({condition_label} {threshold_str})"
    msg["From"] = f"FinQuant PRO Alerts <{smtp_user}>"
    msg["To"] = to_email

    note_block = (
        f'<div style="margin-top:12px;padding:10px 14px;background:#0F172A;border-left:3px solid #38BDF8;color:#CBD5E1;font-size:13px;">'
        f"Ghi chú của bạn: <b>{note}</b></div>"
        if note
        else ""
    )
    now_str = _now_vn().strftime("%H:%M:%S • %d/%m/%Y")
    html = f"""
    <div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;background:#090C12;color:#F8FAFC;border-radius:16px;padding:28px;border:1px solid #1E293B;">
      <div style="font-size:12px;font-weight:700;color:#10B981;letter-spacing:1.2px;">🔔 FINQUANT PRO • TÍN HIỆU CẢNH BÁO TỰ ĐỘNG</div>
      <h2 style="margin:10px 0 6px;color:#FFFFFF;font-size:20px;">{ticker} — {asset_name} đã chạm ngưỡng!</h2>
      <p style="color:#94A3B8;font-size:14px;line-height:1.6;">
        Xin chào <b style="color:#FFFFFF;">{display_name}</b>, điều kiện canh giá tự động bạn thiết lập trên hệ thống <b>FinQuant PRO</b> vừa được kích hoạt lúc <b>{now_str}</b>.
      </p>
      <div style="margin:20px 0;padding:18px;background:#111622;border:1px solid #10B981;border-radius:12px;">
        <div style="font-size:12px;color:#94A3B8;">Điều kiện kích hoạt</div>
        <div style="margin-top:4px;font-family:monospace;font-size:18px;font-weight:800;color:#38BDF8;">
          {condition_label} {threshold_str}
        </div>
        <div style="margin-top:10px;font-size:13px;color:#E2E8F0;">
          Mức thị trường ghi nhận hiện tại: <b style="font-family:monospace;color:#10B981;font-size:16px;">{current_str}</b>
        </div>
        {note_block}
      </div>
      <p style="color:#64748B;font-size:11.5px;line-height:1.5;">
        Hệ thống tạm nghỉ gửi lại email cho cùng điều kiện này trong 6 giờ tới để tránh làm phiền hộp thư của bạn.
      </p>
    </div>
    """
    msg.attach(MIMEText(html, "html", "utf-8"))

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(smtp_user, smtp_pwd)
            server.sendmail(smtp_user, [to_email], msg.as_string())
        return True, f"Đã gửi cảnh báo tới {to_email}"
    except Exception as exc:
        return False, f"Lỗi SMTP: {exc}"


def request_password_reset(identifier: str) -> dict:
    ident = identifier.strip().lower()
    if not ident:
        raise ValueError("Vui lòng nhập địa chỉ Gmail hoặc Tên đăng nhập.")

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT UserId, Username, Email, DisplayName FROM Users WHERE LOWER(Email) = ? OR LOWER(Username) = ?",
            (ident, ident),
        )
        row = cur.fetchone()
        if not row:
            raise ValueError("Không tìm thấy tài khoản nào khớp với Gmail / Tên đăng nhập này.")
        uid = int(row[0])
        uname = str(row[1])
        email = str(row[2] or "").strip()
        if not email or "@" not in email:
            raise ValueError(f"Tài khoản '{uname}' chưa cập nhật địa chỉ Gmail nhận mã khôi phục.")

        otp_code = f"{secrets.randbelow(900000) + 100000}"
        now = _now_vn()
        exp = now + dt.timedelta(minutes=10)

        # Vô hiệu các mã cũ chưa dùng của user này
        cur.execute("UPDATE PasswordResetCodes SET Used = 1 WHERE UserId = ? AND Used = 0", (uid,))
        if is_mssql:
            cur.execute(
                """
                INSERT INTO dbo.PasswordResetCodes (UserId, Email, OtpCode, ExpiresAt, Used, CreatedAt)
                VALUES (?, ?, ?, ?, 0, ?)
                """,
                (uid, email, otp_code, exp, now),
            )
        else:
            cur.execute(
                """
                INSERT INTO PasswordResetCodes (UserId, Email, OtpCode, ExpiresAt, Used, CreatedAt)
                VALUES (?, ?, ?, ?, 0, ?)
                """,
                (uid, email, otp_code, exp.isoformat(), now.isoformat()),
            )
            conn.commit()
    finally:
        conn.close()

    sent_ok, smtp_msg = send_gmail_otp(email, uname, otp_code)
    log_audit(
        uname,
        "PASSWORD_RESET_OTP",
        f"Yêu cầu gửi mã OTP khôi phục mật khẩu tới {email}",
    )

    if not sent_ok:
        raise ValueError(
            "Dịch vụ gửi mail chưa sẵn sàng. Vui lòng kiểm tra cấu hình SMTP Gmail của hệ thống."
        )

    return {
        "ok": True,
        "username": uname,
        "masked_email": _mask_email(email),
        "delivery": "gmail_smtp",
        "smtp_configured": True,
        "message": f"Mã xác thực 6 chữ số đã được gửi tới hộp thư {_mask_email(email)}.",
    }


_OTP_LOCK = threading.Lock()
_OTP_FAILED_ATTEMPTS: dict[int, int] = {}
_OTP_MAX_ATTEMPTS = 5


def confirm_password_reset(identifier: str, otp_code: str, new_password: str) -> dict:
    ident = identifier.strip().lower()
    code = otp_code.strip()
    if len(new_password) < 6:
        raise ValueError("Mật khẩu mới phải từ 6 ký tự trở lên.")
    if len(code) != 6 or not code.isdigit():
        raise ValueError("Mã xác thực OTP gồm đúng 6 chữ số.")

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            "SELECT UserId, Username FROM Users WHERE LOWER(Email) = ? OR LOWER(Username) = ?",
            (ident, ident),
        )
        u_row = cur.fetchone()
        if not u_row:
            raise ValueError("Tài khoản không tồn tại.")
        uid = int(u_row[0])
        uname = str(u_row[1])

        if is_mssql:
            cur.execute(
                """
                SELECT TOP 1 ResetId, OtpCode, ExpiresAt
                FROM dbo.PasswordResetCodes
                WHERE UserId = ? AND Used = 0
                ORDER BY ResetId DESC
                """,
                (uid,),
            )
        else:
            cur.execute(
                """
                SELECT ResetId, OtpCode, ExpiresAt
                FROM PasswordResetCodes
                WHERE UserId = ? AND Used = 0
                ORDER BY ResetId DESC LIMIT 1
                """,
                (uid,),
            )
        r_row = cur.fetchone()
        if not r_row:
            raise ValueError("Không tìm thấy yêu cầu đặt lại mật khẩu hợp lệ hoặc mã đã được sử dụng.")

        rid = int(r_row[0])
        saved_code = str(r_row[1]).strip()
        exp_val = r_row[2]
        exp_dt = _parse_db_dt(exp_val)
        if exp_dt is not None and exp_dt < _now_vn():
            cur.execute("UPDATE PasswordResetCodes SET Used = 1 WHERE ResetId = ?", (rid,))
            if not is_mssql:
                conn.commit()
            raise ValueError("Mã OTP đã hết hạn (quá 10 phút). Vui lòng bấm gửi lại mã mới.")
        if not hmac.compare_digest(saved_code, code):
            with _OTP_LOCK:
                fails = _OTP_FAILED_ATTEMPTS.get(rid, 0) + 1
                _OTP_FAILED_ATTEMPTS[rid] = fails
            if fails >= _OTP_MAX_ATTEMPTS:
                cur.execute("UPDATE PasswordResetCodes SET Used = 1 WHERE ResetId = ?", (rid,))
                if not is_mssql:
                    conn.commit()
                with _OTP_LOCK:
                    _OTP_FAILED_ATTEMPTS.pop(rid, None)
                raise ValueError("Bạn đã nhập sai OTP quá 5 lần. Mã này đã bị hủy, vui lòng gửi lại mã mới.")
            remaining = _OTP_MAX_ATTEMPTS - fails
            raise ValueError(f"Mã xác thực OTP không chính xác (còn {remaining} lần thử).")

        with _OTP_LOCK:
            _OTP_FAILED_ATTEMPTS.pop(rid, None)
        new_hash = _hash_password(new_password)
        cur.execute("UPDATE Users SET PasswordHash = ? WHERE UserId = ?", (new_hash, uid))
        cur.execute("UPDATE PasswordResetCodes SET Used = 1 WHERE ResetId = ?", (rid,))
        cur.execute("DELETE FROM AuthSessions WHERE UserId = ?", (uid,))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()

    log_audit(uname, "PASSWORD_RESET_DONE", f"Đặt lại mật khẩu thành công qua OTP cho '{uname}'")
    return _create_session_for_user(uid)


# =====================================================================
# BỘ HÀM QUẢN TRỊ VIÊN HỆ THỐNG (SYSTEM ADMINISTRATOR)
# =====================================================================

def get_admin_overview() -> dict:
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        # Gộp 1 truy vấn duy nhất qua mạng Azure SQL để phản hồi tức thì (< 80ms)
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM Users),
                (SELECT COUNT(*) FROM Users WHERE UserRole = 'admin'),
                (SELECT COUNT(*) FROM Users WHERE IsLocked = 1),
                (SELECT COUNT(*) FROM AuthSessions),
                (SELECT COUNT(*) FROM CommunityPosts),
                (SELECT COUNT(*) FROM CommunityComments),
                (SELECT COUNT(*) FROM ForecastHistory),
                (SELECT COUNT(*) FROM PriceAlerts),
                (SELECT COUNT(*) FROM PasswordResetCodes),
                (SELECT COUNT(*) FROM UserWatchlists),
                (SELECT COUNT(*) FROM PostLikes),
                (SELECT COUNT(*) FROM PostBookmarks),
                (SELECT COUNT(*) FROM AuditLogs WHERE ActionType <> 'TZ_VN_SYNC'),
                (SELECT COUNT(*) FROM CommunityPosts WHERE Sentiment = 'bullish'),
                (SELECT COUNT(*) FROM CommunityPosts WHERE Sentiment = 'neutral'),
                (SELECT COUNT(*) FROM CommunityPosts WHERE Sentiment = 'bearish')
            """
        )
        r = cur.fetchone()
        total_users = int(r[0] or 0)
        admin_count = int(r[1] or 0)
        locked_count = int(r[2] or 0)
        active_sessions = int(r[3] or 0)
        total_posts = int(r[4] or 0)
        total_comments = int(r[5] or 0)
        total_forecasts = int(r[6] or 0)
        total_alerts = int(r[7] or 0)
        total_resets = int(r[8] or 0)
        total_watchlists = int(r[9] or 0)
        total_likes = int(r[10] or 0)
        total_bookmarks = int(r[11] or 0)
        total_audits = int(r[12] or 0)
        bull_cnt = int(r[13] or 0)
        neut_cnt = int(r[14] or 0)
        bear_cnt = int(r[15] or 0)
    finally:
        conn.close()

    return {
        "stats": {
            "total_users": total_users,
            "admin_count": admin_count,
            "locked_count": locked_count,
            "active_sessions": active_sessions,
            "total_posts": total_posts,
            "total_comments": total_comments,
            "total_forecasts": total_forecasts,
            "total_alerts": total_alerts,
            "total_resets": total_resets,
            "total_watchlists": total_watchlists,
            "total_audits": total_audits,
        },
        "sentiment_breakdown": {
            "bullish": bull_cnt,
            "neutral": neut_cnt,
            "bearish": bear_cnt,
        },
        "table_distribution": [
            {"group": "Thành viên & Phiên (Users/Auth)", "count": total_users + active_sessions + total_resets, "color": "#38BDF8"},
            {"group": "Cộng đồng & Tương tác (Posts/Comments/Likes)", "count": total_posts + total_comments + total_likes + total_bookmarks, "color": "#8B5CF6"},
            {"group": "Dự báo AI & Watchlist (Forecasts/Watchlists)", "count": total_forecasts + total_watchlists, "color": "#10B981"},
            {"group": "Cảnh báo & Bảo mật (Alerts/AuditLogs)", "count": total_alerts + total_audits, "color": "#F59E0B"},
        ],
        "db": get_db_status(),
        "smtp": get_smtp_status(),
        "gemini_configured": bool(os.environ.get("GEMINI_API_KEY", "").strip()),
    }


def admin_list_users() -> list[dict]:
    conn, _ = _connect()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT u.UserId, u.Username, u.DisplayName, u.Email, u.RoleTitle,
                   u.AvatarBg, u.Initials, u.Verified, u.UserRole, u.IsLocked, u.CreatedAt,
                   (SELECT COUNT(*) FROM CommunityPosts p WHERE p.UserId = u.UserId) AS PostCnt,
                   (SELECT COUNT(*) FROM AuthSessions s WHERE s.UserId = u.UserId) AS SessCnt,
                   u.AvatarUrl, u.Phone, u.Bio
            FROM Users u
            ORDER BY CASE WHEN u.UserRole = 'admin' THEN 0 ELSE 1 END, u.UserId DESC
            """
        )
        out = []
        for r in cur.fetchall():
            u_role = _normalize_role(r[8])
            out.append({
                "id": int(r[0]),
                "username": r[1],
                "display_name": r[2],
                "email": r[3] or "",
                "role_title": r[4],
                "avatar_bg": r[5],
                "initials": r[6],
                "verified": bool(r[7]),
                "user_role": u_role,
                "is_admin": u_role == "admin",
                "is_locked": bool(r[9]),
                "created_at": _format_rel_time(r[10]),
                "post_count": int(r[11] or 0),
                "session_count": int(r[12] or 0),
                "avatar_url": r[13] or "",
                "phone": r[14] or "",
                "bio": r[15] or "",
            })
        return out
    finally:
        conn.close()


def admin_create_user(
    actor_name: str,
    username: str,
    display_name: str,
    email: str,
    password: str,
    user_role: str = "user",
    role_title: str = "",
) -> dict:
    uname = username.strip().lower()
    dname = display_name.strip() or uname
    clean_email = email.strip().lower()
    role_code = _normalize_role(user_role)
    r_title = role_title.strip() or ("Quản trị viên Hệ thống" if role_code == "admin" else "Nhà đầu tư Cá nhân")
    if len(uname) < 3:
        raise ValueError("Tên đăng nhập phải từ 3 ký tự trở lên.")
    if len(password) < 6:
        raise ValueError("Mật khẩu phải từ 6 ký tự trở lên.")

    avatar_bg = "from-amber-500 to-rose-600" if role_code == "admin" else AVATAR_PALETTE[hash(uname) % len(AVATAR_PALETTE)]
    initials = _make_initials(dname)
    pw_hash = _hash_password(password)

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT UserId FROM Users WHERE Username = ?", (uname,))
        if cur.fetchone():
            raise ValueError(f"Tên đăng nhập '{uname}' đã tồn tại.")
        if clean_email:
            cur.execute("SELECT UserId FROM Users WHERE LOWER(Email) = ?", (clean_email,))
            if cur.fetchone():
                raise ValueError(f"Email '{clean_email}' đã được sử dụng.")

        now_vn = _now_vn()
        if is_mssql:
            cur.execute(
                """
                INSERT INTO dbo.Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, UserRole, IsLocked, CreatedAt)
                OUTPUT INSERTED.UserId
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?)
                """,
                (uname, dname, clean_email or None, pw_hash, r_title, avatar_bg, initials, role_code, now_vn),
            )
            uid = int(cur.fetchone()[0])
        else:
            cur.execute(
                "INSERT INTO Users (Username, DisplayName, Email, PasswordHash, RoleTitle, AvatarBg, Initials, Verified, UserRole, IsLocked, CreatedAt) VALUES (?,?,?,?,?,?,?,1,?,0,?)",
                (uname, dname, clean_email or None, pw_hash, r_title, avatar_bg, initials, role_code, now_vn.isoformat()),
            )
            uid = int(cur.lastrowid)
            conn.commit()
    finally:
        conn.close()

    log_audit(actor_name, "ADMIN_CREATE_USER", f"Tạo tài khoản '{uname}' với quyền {role_code.upper()}")
    return {"id": uid, "username": uname, "user_role": role_code}


def admin_update_user(actor: dict, target_user_id: int, action: str, value: str = "") -> dict:
    if int(actor["id"]) == int(target_user_id) and action in ("toggle_lock", "set_role"):
        raise ValueError("Không thể tự khóa hoặc tự hạ quyền tài khoản Admin đang đăng nhập.")

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT Username, UserRole, IsLocked, Verified FROM Users WHERE UserId = ?", (target_user_id,))
        row = cur.fetchone()
        if not row:
            raise ValueError("Không tìm thấy thành viên này.")
        t_uname, cur_role, cur_locked, cur_ver = row[0], _normalize_role(row[1]), bool(row[2]), bool(row[3])

        if action == "set_role":
            new_role = _normalize_role(value)
            new_title = "System Administrator" if new_role == "admin" else "Nhà đầu tư Cá nhân"
            cur.execute("UPDATE Users SET UserRole = ?, RoleTitle = ? WHERE UserId = ?", (new_role, new_title, target_user_id))
            desc = f"Đổi vai trò của '{t_uname}' từ {cur_role.upper()} sang {new_role.upper()}"
        elif action == "toggle_lock":
            next_lock = 0 if cur_locked else 1
            cur.execute("UPDATE Users SET IsLocked = ? WHERE UserId = ?", (next_lock, target_user_id))
            if next_lock == 1:
                cur.execute("DELETE FROM AuthSessions WHERE UserId = ?", (target_user_id,))
            desc = f"{'Khóa' if next_lock == 1 else 'Mở khóa'} tài khoản '{t_uname}'"
        elif action == "toggle_verified":
            next_ver = 0 if cur_ver else 1
            cur.execute("UPDATE Users SET Verified = ? WHERE UserId = ?", (next_ver, target_user_id))
            desc = f"{'Cấp' if next_ver == 1 else 'Gỡ'} tích xanh xác thực cho '{t_uname}'"
        elif action == "reset_password":
            if len(value.strip()) < 6:
                raise ValueError("Mật khẩu cấp mới phải từ 6 ký tự trở lên.")
            cur.execute("UPDATE Users SET PasswordHash = ? WHERE UserId = ?", (_hash_password(value.strip()), target_user_id))
            cur.execute("DELETE FROM AuthSessions WHERE UserId = ?", (target_user_id,))
            desc = f"Cấp lại mật khẩu mới cho tài khoản '{t_uname}'"
        elif action == "update_email":
            clean_em = value.strip().lower()
            if clean_em:
                if "@" not in clean_em or "." not in clean_em.split("@")[-1]:
                    raise ValueError("Địa chỉ Email không hợp lệ.")
                cur.execute("SELECT UserId FROM Users WHERE LOWER(Email) = ? AND UserId <> ?", (clean_em, target_user_id))
                if cur.fetchone():
                    raise ValueError(f"Email '{clean_em}' đã được gắn với một tài khoản khác.")
            cur.execute("UPDATE Users SET Email = ? WHERE UserId = ?", (clean_em or None, target_user_id))
            desc = f"Cập nhật email cho '{t_uname}' -> {clean_em or 'trống'}"
        else:
            raise ValueError(f"Hành động quản trị '{action}' không hợp lệ.")

        if not is_mssql:
            conn.commit()
    finally:
        conn.close()

    log_audit(actor["username"], f"ADMIN_{action.upper()}", desc)
    return {"ok": True, "message": desc}


def admin_delete_user(actor: dict, target_user_id: int) -> bool:
    if int(actor["id"]) == int(target_user_id):
        raise ValueError("Không thể tự xóa tài khoản Admin đang đăng nhập.")

    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("SELECT Username FROM Users WHERE UserId = ?", (target_user_id,))
        row = cur.fetchone()
        if not row:
            raise ValueError("Tài khoản không tồn tại.")
        t_uname = row[0]
        cur.execute(
            """
            UPDATE CommunityPosts
            SET LikesCount = CASE WHEN LikesCount > 0 THEN LikesCount - 1 ELSE 0 END
            WHERE PostId IN (SELECT PostId FROM PostLikes WHERE UserId = ?)
            """,
            (target_user_id,),
        )
        cur.execute("DELETE FROM AuthSessions WHERE UserId = ?", (target_user_id,))
        cur.execute("DELETE FROM PostLikes WHERE UserId = ?", (target_user_id,))
        cur.execute("DELETE FROM PostBookmarks WHERE UserId = ?", (target_user_id,))
        cur.execute("DELETE FROM UserWatchlists WHERE UserId = ?", (target_user_id,))
        cur.execute("DELETE FROM PriceAlerts WHERE UserId = ?", (target_user_id,))
        cur.execute("DELETE FROM PasswordResetCodes WHERE UserId = ?", (target_user_id,))
        cur.execute("UPDATE ForecastHistory SET UserId = NULL WHERE UserId = ?", (target_user_id,))
        cur.execute("UPDATE CommunityComments SET UserId = NULL WHERE UserId = ?", (target_user_id,))
        cur.execute("UPDATE CommunityPosts SET UserId = NULL WHERE UserId = ?", (target_user_id,))
        cur.execute("DELETE FROM Users WHERE UserId = ?", (target_user_id,))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()

    log_audit(actor["username"], "ADMIN_DELETE_USER", f"Xóa vĩnh viễn tài khoản '{t_uname}' (ID={target_user_id})")
    return True


def admin_delete_comment(actor: dict, comment_id: int) -> bool:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM CommunityComments WHERE CommentId = ?", (comment_id,))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    log_audit(actor["username"], "ADMIN_DELETE_COMMENT", f"Xóa bình luận vi phạm ID #{comment_id}")
    return True


def admin_delete_forecast(actor: dict, forecast_id: int) -> bool:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM ForecastHistory WHERE ForecastId = ?", (forecast_id,))
        if not is_mssql:
            conn.commit()
    finally:
        conn.close()
    log_audit(actor["username"], "ADMIN_DELETE_FORECAST", f"Xóa bản ghi dự báo lịch sử ID #{forecast_id}")
    return True


def admin_cleanup_sessions(actor: dict) -> int:
    conn, is_mssql = _connect()
    try:
        cur = conn.cursor()
        now = _now_vn()
        if is_mssql:
            cur.execute("DELETE FROM dbo.AuthSessions WHERE ExpiresAt < ?", (now,))
        else:
            cur.execute("DELETE FROM AuthSessions WHERE ExpiresAt < ?", (now.isoformat(),))
            conn.commit()
        removed = cur.rowcount if cur.rowcount and cur.rowcount > 0 else 0
    finally:
        conn.close()
    log_audit(actor["username"], "ADMIN_CLEANUP", f"Dọn dẹp {removed} phiên đăng nhập hết hạn")
    return removed
