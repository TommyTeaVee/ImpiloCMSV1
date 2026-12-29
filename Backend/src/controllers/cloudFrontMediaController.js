const {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand
} = require("@aws-sdk/client-s3");

const s3 = new S3Client({
  region: process.env.R2_REGION || "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY
  }
});

const BUCKET = process.env.S3_BUCKETS;

const { publicUrl } = require("../lib/mediaUrl");


// ==================================================
// NORMALISE FOLDER
// ==================================================

function normalizeFolder(folder) {
  if (!folder) {
    return "";
  }

  return String(folder)
    .trim()
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
}


// ==================================================
// BUILD MEDIA URL
// ==================================================

const toMediaUrl = publicUrl;


// ==================================================
// LIST MEDIA FOLDER
// ==================================================

async function listMediaFolder(req, res) {
  try {
    const folder = normalizeFolder(
      req.query.folder
    );

    if (!folder) {
      return res.status(400).json({
        message: "Folder name is required"
      });
    }

    const prefix = `${folder}/`;

    const command = new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: prefix
    });

    const result = await s3.send(command);

    // which images already have a small preview stored (one quick listing, no per-image checks)
    const thumbPrefix = `${THUMB_DIR}/${prefix}`;
    const haveThumb = new Set();
    try {
      let token;
      do {
        const page = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: thumbPrefix, ContinuationToken: token }));
        for (const o of page.Contents || []) haveThumb.add(o.Key);
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
    } catch (e) {
      console.warn("Thumb listing skipped:", e.message);
    }

    const objects =
      (result.Contents || [])
        .filter(
          (object) =>
            object.Key &&
            object.Key !== prefix
        )
        .filter(
          (object) =>
            !object.Key.endsWith("/")
        )
        .map((object) => {
          const key = object.Key;

          const filename =
            key.split("/").pop();

          const extension =
            filename.includes(".")
              ? filename
                  .split(".")
                  .pop()
                  .toLowerCase()
              : "";

          return {
            key,
            filename,
            extension,

            url: toMediaUrl(key),

            // small preview: the stored one if it exists, otherwise ask the API to make it (once)
            thumbUrl: THUMB_EXT.has(extension)
              ? haveThumb.has(thumbKey(key))
                ? toMediaUrl(thumbKey(key))
                : `/cloudfront-media/thumb?key=${encodeURIComponent(key)}`
              : null,

            size:
              object.Size ?? null,

            lastModified:
              object.LastModified ?? null,

            etag:
              object.ETag ?? null
          };
        });

    return res.json({
      folder,
      prefix,
      count: objects.length,
      objects
    });

  } catch (error) {
    console.error(
      "Media folder error:",
      error
    );

    return res.status(500).json({
      message:
        "Unable to retrieve media folder"
    });
  }
}

// ==================================================
// SMALL PREVIEWS ("thumbs")
// --------------------------------------------------
// R2 has no image resizing, so the media library would load every
// full-size photo. The first time a preview is asked for, it is made
// here (480 px on the long side, WebP) and stored in R2 next to the
// originals under thumbs/w480/... Every later visit loads the stored
// preview straight from R2.
// ==================================================

const THUMB_SIZE = 480;
const THUMB_DIR = `thumbs/w${THUMB_SIZE}`;
const THUMB_EXT = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "tif", "tiff", "heic", "heif"]);
const thumbKey = (key) => `${THUMB_DIR}/${key}.webp`;

let sharp = null;
try {
  sharp = require("sharp");
} catch {
  console.warn("sharp is not installed: media previews fall back to the full-size images (npm install sharp)");
}

// at most two previews are made at once, and the same one is never made twice in parallel
const making = new Map();
let running = 0;
const waiting = [];
const slot = () => (running < 2 ? (running++, Promise.resolve()) : new Promise((r) => waiting.push(r)));
const release = () => (waiting.length ? waiting.shift()() : running--);

async function makeThumb(key) {
  const out = thumbKey(key);
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: out }));
    return out; // already there
  } catch {}
  await slot();
  try {
    const original = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const input = Buffer.from(await original.Body.transformToByteArray());
    const body = await sharp(input, { failOn: "none", limitInputPixels: 268402689 })
      .rotate() // respect the camera's orientation
      .resize({ width: THUMB_SIZE, height: THUMB_SIZE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 74 })
      .toBuffer();
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: out,
      Body: body,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }));
    return out;
  } finally {
    release();
  }
}

async function mediaThumb(req, res) {
  const key = String(req.query.key || "").replace(/^\/+/, "");
  const ext = key.includes(".") ? key.split(".").pop().toLowerCase() : "";
  if (!key || key.includes("..") || key.startsWith("thumbs/") || !THUMB_EXT.has(ext)) {
    return res.status(400).json({ message: "Not an image" });
  }
  if (!sharp) return res.redirect(302, toMediaUrl(key));
  try {
    if (!making.has(key)) making.set(key, makeThumb(key).finally(() => making.delete(key)));
    const out = await making.get(key);
    res.set("Cache-Control", "public, max-age=86400");
    return res.redirect(302, toMediaUrl(out));
  } catch (error) {
    // unreadable or missing original: show the original rather than a broken tile
    console.warn("Preview not made for", key, "-", error.message);
    return res.redirect(302, toMediaUrl(key));
  }
}


module.exports = {
  listMediaFolder,
  mediaThumb
};