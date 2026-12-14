from fastapi import UploadFile, HTTPException
from PIL import Image, UnidentifiedImageError
from dataclasses import dataclass
from io import BytesIO


@dataclass
class ValidatedImage:
    original_bytes: bytes
    image: Image.Image

MAX_FILE_SIZE = 10 * 1024 * 1024
ALLOWED_FORMATS = {"JPEG", "PNG"}
MAX_PIXELS = 20_000_000


async def validate_image(file: UploadFile) -> ValidatedImage:

    contents = await file.read(MAX_FILE_SIZE + 1)

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="The image is empty"
        )

    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 10 MB limit"
        )

    try:
        with Image.open(BytesIO(contents)) as img:

            if img.format not in ALLOWED_FORMATS:
                raise HTTPException(
                    status_code=415,
                    detail="Unsupported image format"
                )

            if img.width * img.height > MAX_PIXELS:
                raise HTTPException(
                    status_code=413,
                    detail="Image dimensions are too large"
                )

            img.load()

            return ValidatedImage(
                original_bytes=contents,
                image=img.convert("RGB")
            )

    except (UnidentifiedImageError, OSError, ValueError,
            Image.DecompressionBombError):
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image"
        )