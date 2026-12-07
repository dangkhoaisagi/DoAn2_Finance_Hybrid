-- =====================================================================
-- HỆ QUẢN TRỊ CSDL: MICROSOFT SQL SERVER (FinQuantPRO_DB)
-- Lưu trữ Thành viên, Phiên đăng nhập, Bài viết Cộng đồng, Bình luận & Watchlist
-- =====================================================================

IF DB_ID(N'FinQuantPRO_DB') IS NULL
BEGIN
    CREATE DATABASE [FinQuantPRO_DB];
END
GO

USE [FinQuantPRO_DB];
GO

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
END
GO

-- 2. Bảng Phiên đăng nhập (AuthSessions)
IF OBJECT_ID(N'dbo.AuthSessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuthSessions (
        Token         VARCHAR(96) PRIMARY KEY,
        UserId        INT         NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        CreatedAt     DATETIME2   NOT NULL DEFAULT SYSDATETIME(),
        ExpiresAt     DATETIME2   NOT NULL
    );
END
GO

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
END
GO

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
END
GO

-- 5. Bảng Lượt thích Bài viết (PostLikes)
IF OBJECT_ID(N'dbo.PostLikes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PostLikes (
        PostId     INT NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
        UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY (PostId, UserId)
    );
END
GO

-- 6. Bảng Lưu Bài viết (PostBookmarks)
IF OBJECT_ID(N'dbo.PostBookmarks', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PostBookmarks (
        PostId     INT NOT NULL FOREIGN KEY REFERENCES dbo.CommunityPosts(PostId) ON DELETE CASCADE,
        UserId     INT NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        CreatedAt  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY (PostId, UserId)
    );
END
GO

-- 7. Bảng Danh mục Theo dõi theo Thành viên (UserWatchlists)
IF OBJECT_ID(N'dbo.UserWatchlists', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserWatchlists (
        UserId     INT         NOT NULL FOREIGN KEY REFERENCES dbo.Users(UserId) ON DELETE CASCADE,
        Ticker     VARCHAR(24) NOT NULL,
        CreatedAt  DATETIME2   NOT NULL DEFAULT SYSDATETIME(),
        PRIMARY KEY (UserId, Ticker)
    );
END
GO
