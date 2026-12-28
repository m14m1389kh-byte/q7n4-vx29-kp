const ICON_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function cleanSocialLinks(value) {
  if (!Array.isArray(value) || value.length > 12) return null;
  const seen = new Set();
  const links = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const id = String(item.id || "").trim().toLowerCase();
    const fa = String(item.title?.fa || "").trim().slice(0, 40);
    const en = String(item.title?.en || "").trim().slice(0, 40);
    const url = String(item.url || "").trim();
    const icon = String(item.icon || "").trim();
    const legacyIcon = /^[a-z0-9][a-z0-9-]*\.(webp|png|jpe?g|svg)$/.test(icon);
    const uploadedIcon = /^media\/social-icons\/[a-z0-9][a-z0-9-]{0,31}\.(jpg|jpeg|png|webp|gif|avif)$/.test(icon);
    if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(id) || seen.has(id) || !fa) return null;
    if (url && (url.length > 300 || !/^https:\/\/[^\s"'<>]+$/.test(url))) return null;
    if (icon && !legacyIcon && !uploadedIcon) return null;
    seen.add(id);
    links.push({ id, title: { fa, en: en || fa }, url, icon });
  }
  return links;
}

export function validateSocialIcon({ id, mime, bytes, maxBytes = 2 * 1024 * 1024 }) {
  const key = String(id || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(key)) throw new Error("invalid_social_icon_id");
  const extension = ICON_EXTENSIONS[mime];
  if (!extension || !(bytes instanceof Uint8Array) || bytes.byteLength < 16 || bytes.byteLength > maxBytes) {
    throw new Error("invalid_social_icon");
  }
  const ascii = (start, end) => String.fromCharCode(...bytes.slice(start, end));
  const valid = mime === "image/jpeg" ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : mime === "image/png" ? ascii(0, 8) === String.fromCharCode(137, 80, 78, 71, 13, 10, 26, 10)
    : mime === "image/webp" ? ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP"
    : mime === "image/gif" ? ["GIF87a", "GIF89a"].includes(ascii(0, 6))
    : mime === "image/avif" ? ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))
    : false;
  if (!valid) throw new Error("invalid_social_icon_file");
  return { path: "media/social-icons/" + key + "." + extension, extension, mime, bytes: bytes.byteLength };
}
