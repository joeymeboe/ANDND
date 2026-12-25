"""Local PNG preflight and contact sheets."""

import hashlib
import io
import warnings

from PIL import Image, ImageDraw


class ImageProblem(ValueError):
    pass


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_png(data):
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
            if not (64 <= image.width <= 1800 and 64 <= image.height <= 1800):
                raise ImageProblem("unexpected-image-dimensions")
            if getattr(image, "is_animated", False):
                raise ImageProblem("animated-image")
            image.verify()
        with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
            visible = Image.new("RGBA", image.size, "#14212f")
            visible.alpha_composite(image.convert("RGBA"))
            visible = visible.convert("RGB")
    bins = visible.getcolors(maxcolors=2048)
    if bins and max(count for count, _ in bins) >= visible.width * visible.height * 0.9995:
        raise ImageProblem("blank-image")
    return visible, sha(visible.width.to_bytes(4, "big") + visible.tobytes())


def sheet(images, source_images):
    shown = [item for item in images if "duplicateOf" not in item]
    columns = min(len(shown), 4)
    tile_w, tile_h = 400, 330
    height = ((len(shown) + columns - 1) // columns) * tile_h
    canvas = Image.new("RGB", (tile_w * columns, height), "#14212f")
    draw = ImageDraw.Draw(canvas)
    for idx, item in enumerate(shown):
        x, y = idx % columns * tile_w, idx // columns * tile_h
        aliases = sum(other.get("duplicateOf") == item["tile"] for other in images)
        title = f'{item["tile"]}   {item["width"]}   {item["phase"]}   {item["view"]}'
        draw.text((x + 8, y + 7), title, fill="#f2f3ee")
        hint = f'SHA-256 {item["sha256"][:12]}'
        if aliases:
            hint += f"   (+{aliases} identical view{'s' if aliases > 1 else ''})"
        draw.text((x + 8, y + 22), hint, fill="#afc1c8")
        image = source_images[item["path"]].copy()
        image.thumbnail((390, 286))
        canvas.paste(image, (x + (tile_w - image.width) // 2, y + 37))
    stream = io.BytesIO()
    canvas.save(stream, format="PNG", compress_level=6)
    return stream.getvalue()
