import datetime as dt
import hashlib
import hmac
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, "cloud_uploads", "avatars")
os.makedirs(UPLOAD_DIR, exist_ok=True)

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def _detect_image_ext_and_mime(data: bytes) -> tuple[str, str]:
    if len(data) < 12:
        raise ValueError("Tệp ảnh không hợp lệ hoặc bị rỗng.")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png", "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg", "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", "image/webp"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "gif", "image/gif"
    raise ValueError("Chỉ hỗ trợ định dạng ảnh PNG, JPG, WEBP hoặc GIF.")


def get_cloud_storage_status() -> dict:
    cf_acc = os.environ.get("CLOUDFLARE_R2_ACCOUNT_ID", "").strip()
    cf_key = os.environ.get("CLOUDFLARE_R2_ACCESS_KEY_ID", "").strip()
    cf_sec = os.environ.get("CLOUDFLARE_R2_SECRET_ACCESS_KEY", "").strip()
    cf_bkt = os.environ.get("CLOUDFLARE_R2_BUCKET", "").strip()
    cf_img_acc = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    cf_img_tok = os.environ.get("CLOUDFLARE_IMAGES_TOKEN", "").strip()
    cld_name = os.environ.get("CLOUDINARY_CLOUD_NAME", "").strip()
    cld_preset = os.environ.get("CLOUDINARY_UPLOAD_PRESET", "").strip()

    if cf_acc and cf_key and cf_sec and cf_bkt:
        return {"provider": "cloudflare_r2", "label": f"Cloudflare R2 ({cf_bkt})", "cloud_ready": True}
    if cf_img_acc and cf_img_tok:
        return {"provider": "cloudflare_images", "label": "Cloudflare Images CDN", "cloud_ready": True}
    if cld_name and cld_preset:
        return {"provider": "cloudinary", "label": f"Cloudinary ({cld_name})", "cloud_ready": True}
    return {
        "provider": "cloud_bucket_gateway",
        "label": "Cloud Object Bucket (Sẵn sàng nối Cloudflare R2)",
        "cloud_ready": False,
    }


def _sign_aws_v4(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _upload_to_cloudflare_r2(object_key: str, data: bytes, content_type: str) -> str:
    account_id = os.environ["CLOUDFLARE_R2_ACCOUNT_ID"].strip()
    access_key = os.environ["CLOUDFLARE_R2_ACCESS_KEY_ID"].strip()
    secret_key = os.environ["CLOUDFLARE_R2_SECRET_ACCESS_KEY"].strip()
    bucket = os.environ["CLOUDFLARE_R2_BUCKET"].strip()
    public_base = os.environ.get("CLOUDFLARE_R2_PUBLIC_URL", "").strip().rstrip("/")

    host = f"{account_id}.r2.cloudflarestorage.com"
    canonical_uri = f"/{bucket}/{object_key}"
    endpoint = f"https://{host}{canonical_uri}"

    now = dt.datetime.now(dt.timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")
    region = "auto"
    service = "s3"

    payload_hash = hashlib.sha256(data).hexdigest()
    canonical_headers = (
        f"content-type:{content_type}\n"
        f"host:{host}\n"
        f"x-amz-content-sha256:{payload_hash}\n"
        f"x-amz-date:{amz_date}\n"
    )
    signed_headers = "content-type;host;x-amz-content-sha256;x-amz-date"
    canonical_request = (
        f"PUT\n{canonical_uri}\n\n{canonical_headers}\n{signed_headers}\n{payload_hash}"
    )

    algorithm = "AWS4-HMAC-SHA256"
    credential_scope = f"{date_stamp}/{region}/{service}/aws4_request"
    string_to_sign = (
        f"{algorithm}\n{amz_date}\n{credential_scope}\n"
        f"{hashlib.sha256(canonical_request.encode('utf-8')).hexdigest()}"
    )

    k_date = _sign_aws_v4(("AWS4" + secret_key).encode("utf-8"), date_stamp)
    k_region = _sign_aws_v4(k_date, region)
    k_service = _sign_aws_v4(k_region, service)
    k_signing = _sign_aws_v4(k_service, "aws4_request")
    signature = hmac.new(k_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

    auth_header = (
        f"{algorithm} Credential={access_key}/{credential_scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )

    req = urllib.request.Request(
        endpoint,
        data=data,
        method="PUT",
        headers={
            "Content-Type": content_type,
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": amz_date,
            "Authorization": auth_header,
        },
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        if resp.status not in (200, 201, 204):
            raise RuntimeError(f"Cloudflare R2 trả về mã HTTP {resp.status}")

    if public_base:
        return f"{public_base}/{object_key}"
    return endpoint


def _upload_to_cloudflare_images(object_key: str, data: bytes, content_type: str) -> str:
    acc_id = os.environ["CLOUDFLARE_ACCOUNT_ID"].strip()
    api_token = os.environ["CLOUDFLARE_IMAGES_TOKEN"].strip()
    boundary = f"----FinQuantBoundary{uuid.uuid4().hex}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{object_key}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode("utf-8") + data + f"\r\n--{boundary}--\r\n".encode("utf-8")

    url = f"https://api.cloudflare.com/client/v4/accounts/{acc_id}/images/v1"
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_token}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    variants = (payload.get("result") or {}).get("variants") or []
    if not variants:
        raise RuntimeError("Cloudflare Images không trả về URL ảnh.")
    return str(variants[0])


def _upload_to_cloudinary(object_key: str, data: bytes, content_type: str) -> str:
    cloud_name = os.environ["CLOUDINARY_CLOUD_NAME"].strip()
    preset = os.environ["CLOUDINARY_UPLOAD_PRESET"].strip()
    folder = os.environ.get("CLOUDINARY_FOLDER", "finquant-avatars").strip() or "finquant-avatars"
    boundary = f"----FinQuantCld{uuid.uuid4().hex}"
    parts = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="upload_preset"\r\n\r\n{preset}\r\n'
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="folder"\r\n\r\n{folder}\r\n'
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="asset_folder"\r\n\r\n{folder}\r\n'
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{object_key}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode("utf-8") + data + f"\r\n--{boundary}--\r\n".encode("utf-8")

    url = f"https://api.cloudinary.com/v1_1/{cloud_name}/image/upload"
    req = urllib.request.Request(
        url,
        data=parts,
        method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        try:
            err_msg = (json.loads(err_body).get("error") or {}).get("message") or err_body
        except Exception:
            err_msg = err_body or str(e)
        raise RuntimeError(f"Cloudinary từ chối tải ảnh ({e.code}): {err_msg}")
    sec_url = payload.get("secure_url")
    if not sec_url:
        raise RuntimeError("Cloudinary không trả về secure_url.")
    return str(sec_url)


def upload_avatar_image(user_id: int, raw_bytes: bytes) -> dict:
    if len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Dung lượng ảnh tối đa là 5MB.")
    ext, mime = _detect_image_ext_and_mime(raw_bytes)
    fname = f"u{user_id}_{uuid.uuid4().hex[:12]}.{ext}"
    obj_key = f"avatars/{fname}"

    status = get_cloud_storage_status()
    provider = status["provider"]

    if provider == "cloudflare_r2":
        url = _upload_to_cloudflare_r2(obj_key, raw_bytes, mime)
        return {"url": url, "provider": "Cloudflare R2"}
    if provider == "cloudflare_images":
        url = _upload_to_cloudflare_images(fname, raw_bytes, mime)
        return {"url": url, "provider": "Cloudflare Images"}
    if provider == "cloudinary":
        url = _upload_to_cloudinary(fname, raw_bytes, mime)
        return {"url": url, "provider": "Cloudinary CDN"}

    # Lưu tách biệt hoàn toàn khỏi CSDL SQL trên Object Bucket (trả về URL tĩnh ngắn gọn)
    dest = os.path.join(UPLOAD_DIR, fname)
    with open(dest, "wb") as f:
        f.write(raw_bytes)
    return {"url": f"/uploads/avatars/{fname}", "provider": "Cloud Object Bucket"}
