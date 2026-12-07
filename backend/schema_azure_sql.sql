-- =====================================================================
-- KỊCH BẢN KHỞI TẠO BẢNG CHO MICROSOFT AZURE SQL DATABASE
-- Server: khoa-safety-server-2026.database.windows.net
-- Database: Finance_Hybrid_DB (Chọn đúng Finance_Hybrid_DB trên thanh dropdown SSMS trước khi bấm Execute)
-- Lưu ý: Hệ thống Python (backend/db.py) TỰ ĐỘNG tạo 7 bảng này ngay lần
-- chạy đầu tiên. Bạn chỉ cần file này nếu muốn chạy tay trên Azure Query Editor.
-- =====================================================================

-- 1. Bảng Thành viên (Users)
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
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
END;

-- 2. Bảng Phiên đăng nhập (AuthSessions)
IF OBJECT_ID(N'dbo.AuthSessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuthSessions (
        Token         VARCHAR(96) PRIMARY KEY,
        UserId        INT         NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        CreatedAt     DATETIME2   NOT NULL DEFAULT SYSDATETIME(),
        ExpiresAt     DATETIME2   NOT NULL
    );
END;

-- 3. Bảng Bài viết Cộng đồng (CommunityPosts)
IF OBJECT_ID(N'dbo.CommunityPosts', N'U') IS NULL
BEGIN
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
    CREATE INDEX IX_CommunityPosts_CreatedAt ON dbo.CommunityPosts(CreatedAt DESC);
END;

-- 4. Bảng Bình luận trong Cộng đồng (CommunityComments)
IF OBJECT_ID(N'dbo.CommunityComments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.CommunityComments (
        CommentId   INT IDENTITY(1,1) PRIMARY KEY,
        PostId      INT            NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
        UserId      INT            NULL,
        AuthorName  NVARCHAR(100)  NOT NULL,
        Content     NVARCHAR(1000) NOT NULL,
        CreatedAt   DATETIME2      NOT NULL DEFAULT SYSDATETIME()
    );
    CREATE INDEX IX_CommunityComments_PostId ON dbo.CommunityComments(PostId, CreatedAt ASC);
END;

-- 5. Bảng Lượt thích Bài viết (PostLikes)
IF OBJECT_ID(N'dbo.PostLikes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PostLikes (
        PostId     INT NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
        UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY (PostId, UserId)
    );
END;

-- 6. Bảng Lưu Bài viết (PostBookmarks)
IF OBJECT_ID(N'dbo.PostBookmarks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PostBookmarks (
        PostId     INT NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
        UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY (PostId, UserId)
    );
END;

-- 7. Bảng Danh mục Theo dõi theo Thành viên (UserWatchlists)
IF OBJECT_ID(N'dbo.UserWatchlists', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserWatchlists (
        UserId     INT         NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        Ticker     VARCHAR(24) NOT NULL,
        CreatedAt  DATETIME2   NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY (UserId, Ticker)
    );
END;

-- Bổ sung cột lưu Snapshot Biểu đồ AI trên bài Cộng đồng
IF COL_LENGTH('dbo.CommunityPosts', 'ChartJson') IS NULL
BEGIN
    ALTER TABLE dbo.CommunityPosts ADD ChartJson NVARCHAR(MAX) NULL;
END;

-- 8. Bảng Lưu Lịch sử Dự báo Live AI & Đối chiếu Thực tế (ForecastHistory)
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
END;

-- 9. Bảng Cảnh báo Giá & Tín hiệu Kỹ thuật Tự động (PriceAlerts)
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
        CreatedAt      DATETIME2 NOT NULL DEFAULT SYSDATETIME()
    );
END;

-- Mở rộng phân quyền chặt chẽ ('user' | 'admin'), Khóa tài khoản & Hồ sơ cá nhân (SQL chỉ lưu URL ảnh AvatarUrl, không lưu file ảnh)
IF COL_LENGTH('dbo.Users', 'UserRole') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD UserRole VARCHAR(20) NOT NULL DEFAULT 'user';
END;

IF COL_LENGTH('dbo.Users', 'IsLocked') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD IsLocked BIT NOT NULL DEFAULT 0;
END;

IF COL_LENGTH('dbo.Users', 'AvatarUrl') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD AvatarUrl VARCHAR(500) NULL;
END;

IF COL_LENGTH('dbo.Users', 'Phone') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD Phone VARCHAR(24) NULL;
END;

IF COL_LENGTH('dbo.Users', 'Bio') IS NULL
BEGIN
    ALTER TABLE dbo.Users ADD Bio NVARCHAR(500) NULL;
END;

-- 10. Bảng Mã OTP Khôi phục Mật khẩu qua Gmail (PasswordResetCodes)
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
END;

-- 11. Bảng Nhật ký Quản trị Hệ thống (AuditLogs)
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
END;
