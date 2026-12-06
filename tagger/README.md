# Tagger service

Gives Danbooru tags for a picture: WD Tagger v3 (`SmilingWolf/wd-swinv2-tagger-v3`), CPU only.
About 0.6 s per picture on a Ryzen 5 5625U. Run it on a machine stronger than the NAS.

```
git clone https://github.com/akatsukinoyami/katsubooru.git && cd katsubooru/tagger
docker compose up -d --build
docker compose logs -f tagger   # first start downloads the model (~470 MB) into ./models
```

Then on the NAS, in `.env`: `TAGGER_URL=http://<this machine's IP>:8790`.

- `GET /` → `{"model", "ep", "upMs", "busy": {"tag", "ocr"}}` (is it up, what runs now; the admin log page shows it)
- `POST /tag` with the file as the body → `{"tags": [{"name", "category", "score"}]}`.
  Category: 0 general, 4 character, 9 rating. Tags below 0.2 are left out.
- `POST /ocr?w=<width>&h=<height>` with a picture → `{"boxes": [{"x", "y", "width", "height", "text"}]}`.
  Text boxes (`ogkalu/comic-text-and-bubble-detector`) read by manga-ocr (`l0wgear/manga-ocr-2025-onnx`), Japanese.
  The models (~150 MB) download on the first /ocr request.
- `TAGGER_EP=webgpu` env: run on the GPU (Vulkan; pass `/dev/dri` into the container).
- `MODEL` env: another WD v3 model, e.g. `SmilingWolf/wd-eva02-large-tagger-v3` (better, ~3× slower).

No password: keep port 8790 inside your home network.
