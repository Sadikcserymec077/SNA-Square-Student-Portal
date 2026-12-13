import assert from "node:assert/strict";
import { Writable } from "node:stream";
import { v2 as cloudinary } from "cloudinary";

process.env.STORAGE_DRIVER = "cloudinary";
process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
process.env.CLOUDINARY_API_KEY = "123456789012345";
process.env.CLOUDINARY_API_SECRET = "super-secret-demo-key";

async function main(): Promise<void> {
  const { env } = await import("../src/config/env");
  const {
    createSignedAccessUrl,
    deleteObjectQuietly,
    detectAllowedMagicType,
    ensureCloudinaryConfigured,
    parseCloudinaryObjectKey,
    storeValidatedObject,
  } = await import("../src/services/storage.service");

  assert.equal(env.STORAGE_DRIVER, "cloudinary");

  // 1. Magic-byte validation remains active before Cloudinary upload
  assert.throws(
    () =>
      detectAllowedMagicType(
        Buffer.from("<script>alert(1)</script>"),
        "resume"
      ),
    /valid PDF/i
  );

  const validPdfBuffer = Buffer.from("%PDF-1.4\n%mock-pdf-content\n", "utf-8");
  const detected = detectAllowedMagicType(validPdfBuffer, "resume");
  assert.equal(detected.ext, "pdf");

  // 2. Verify private upload options via upload_stream mock
  let capturedUploadOptions: Record<string, unknown> | undefined;
  let capturedBuffer: Buffer | undefined;

  const originalUploadStream = cloudinary.uploader.upload_stream;
  const originalDestroy = cloudinary.uploader.destroy;

  try {
    cloudinary.uploader.upload_stream = ((
      options: Record<string, unknown>,
      callback: (err: unknown, result?: { public_id: string }) => void
    ) => {
      capturedUploadOptions = options;
      const chunks: Buffer[] = [];
      const stream = new Writable({
        write(chunk, _encoding, next) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          next();
        },
        final(done) {
          capturedBuffer = Buffer.concat(chunks);
          done();
          callback(null, { public_id: String(options.public_id) });
        },
      });
      return stream as unknown as ReturnType<typeof originalUploadStream>;
    }) as unknown as typeof originalUploadStream;

    const studentId = "test-user-123";
    const objectKey = await storeValidatedObject(
      studentId,
      "resume",
      detected.ext,
      validPdfBuffer,
      detected.contentType
    );

    assert.ok(capturedUploadOptions, "upload_stream options should be captured");
    assert.equal(capturedUploadOptions.resource_type, "image");
    assert.equal(
      capturedUploadOptions.type,
      "private",
      "Cloudinary upload must always use type: 'private'"
    );
    assert.equal(capturedUploadOptions.overwrite, false);
    assert.match(
      String(capturedUploadOptions.public_id),
      /^private\/students\/test-user-123\/resume-[0-9a-f-]+$/
    );
    assert.equal(
      capturedBuffer?.equals(validPdfBuffer),
      true,
      "Uploaded buffer must match original validated file"
    );
    assert.match(
      objectKey,
      /^cloudinary:private\/students\/test-user-123\/resume-[0-9a-f-]+:pdf$/
    );

    // 3. Verify real 60-second signed private_download_url generation
    const parsed = parseCloudinaryObjectKey(objectKey);
    assert.ok(parsed, "Object key should parse cleanly");

    const beforeEpoch = Math.floor(Date.now() / 1000);
    const signedUrl = await createSignedAccessUrl(
      objectKey,
      studentId,
      detected.ext,
      detected.contentType
    );
    const afterEpoch = Math.floor(Date.now() / 1000);

    const parsedUrl = new URL(signedUrl);
    assert.equal(parsedUrl.protocol, "https:");
    assert.equal(parsedUrl.hostname, "api.cloudinary.com");
    assert.ok(
      parsedUrl.pathname.includes("/demo-cloud/image/download"),
      `Unexpected download path: ${parsedUrl.pathname}`
    );
    assert.equal(parsedUrl.searchParams.get("type"), "private");
    assert.equal(parsedUrl.searchParams.get("public_id"), parsed.publicId);
    assert.equal(parsedUrl.searchParams.get("format"), "pdf");
    assert.equal(parsedUrl.searchParams.get("attachment"), "false");
    assert.ok(
      parsedUrl.searchParams.get("signature"),
      "Signed URL must contain a Cloudinary signature"
    );

    const expiresAt = Number(parsedUrl.searchParams.get("expires_at"));
    assert.ok(
      expiresAt >= beforeEpoch + 55 && expiresAt <= afterEpoch + 65,
      `Expected expires_at ~60s from now, got ${expiresAt}`
    );

    // 4. Verify destroy uses resource_type: "image", type: "private", invalidate: true
    let destroyCall:
      | { publicId: string; options: Record<string, unknown> }
      | undefined;

    cloudinary.uploader.destroy = (async (
      publicId: string,
      options?: Record<string, unknown>
    ) => {
      destroyCall = { publicId, options: options ?? {} };
      return { result: "ok" };
    }) as unknown as typeof originalDestroy;

    await deleteObjectQuietly(objectKey);
    assert.equal(destroyCall?.publicId, parsed.publicId);
    assert.equal(destroyCall?.options.resource_type, "image");
    assert.equal(destroyCall?.options.type, "private");
    assert.equal(destroyCall?.options.invalidate, true);

    // 5. Verify missing credentials fail cleanly
    const savedSecret = env.CLOUDINARY_API_SECRET;
    try {
      (env as { CLOUDINARY_API_SECRET: string }).CLOUDINARY_API_SECRET = "";
      assert.throws(() => ensureCloudinaryConfigured(), /CLOUDINARY_API_SECRET/);
    } finally {
      (env as { CLOUDINARY_API_SECRET: string }).CLOUDINARY_API_SECRET =
        savedSecret;
    }

    console.log("Cloudinary private storage verification passed:", {
      objectKey,
      signedUrlOrigin: parsedUrl.origin,
      signedUrlPath: parsedUrl.pathname,
      type: parsedUrl.searchParams.get("type"),
      expiresInSeconds: expiresAt - beforeEpoch,
    });
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
    cloudinary.uploader.destroy = originalDestroy;
  }
}

main().catch((err) => {
  console.error("Cloudinary verification failed:", err);
  process.exit(1);
});
