const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable, PassThrough } = require("node:stream");
require("./helpers");
const cloudinary = require("cloudinary").v2;
const cloudinaryStorage = require("../utils/cloudinary-storage");

function fakeUpload(t, outcome) {
  const received = [];
  const upload = t.mock.method(cloudinary.uploader, "upload_stream", (options, done) => {
    const stream = new PassThrough();
    stream.on("data", (chunk) => received.push(chunk));
    stream.on("end", () => done(...outcome));
    return stream;
  });
  return { upload, received };
}

const handle = (storage) =>
  new Promise((resolve) => {
    storage._handleFile({}, { stream: Readable.from([Buffer.from("isi-gambar")]) }, (err, info) =>
      resolve({ err, info })
    );
  });

test("berkas dialirkan ke Cloudinary dengan aturan yang ditentukan server", async (t) => {
  const { upload, received } = fakeUpload(t, [undefined, { secure_url: "https://x/a.jpg", public_id: "a", bytes: 10 }]);
  const params = { folder: "sabangkarsa/rental", allowed_formats: ["jpg"] };

  const { err, info } = await handle(cloudinaryStorage(params));

  assert.ifError(err);
  assert.deepEqual(info, { path: "https://x/a.jpg", filename: "a", size: 10 });
  assert.deepEqual(upload.mock.calls[0].arguments[0], params);
  assert.equal(Buffer.concat(received).toString(), "isi-gambar");
});

test("kegagalan unggah diteruskan sebagai error", async (t) => {
  fakeUpload(t, [new Error("ditolak")]);

  const { err } = await handle(cloudinaryStorage({}));

  assert.equal(err.message, "ditolak");
});

test("berkas yang batal dipakai dihapus sesuai tipenya", async (t) => {
  const destroy = t.mock.method(cloudinary.uploader, "destroy", async () => ({}));

  await new Promise((resolve) =>
    cloudinaryStorage({ type: "authenticated" })._removeFile({}, { filename: "a" }, resolve)
  );

  assert.deepEqual(destroy.mock.calls[0].arguments, ["a", { type: "authenticated", invalidate: true }]);
});

test("library cloudinary sudah di versi yang tidak rentan", () => {
  const [major, minor] = require("cloudinary/package.json").version.split(".").map(Number);

  assert.ok(major > 2 || (major === 2 && minor >= 7), `${major}.${minor}`);
});
