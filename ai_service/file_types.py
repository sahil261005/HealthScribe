# works out what kind of file the user uploaded and gets it ready for the AI.
# gemini and sarvam read photos and pdfs on their own, we convert the rest.

import html
import io
import re
import zipfile
from datetime import datetime
from xml.etree import ElementTree

from PIL import Image

MB = 1024 * 1024

# max size for each kind of file. render free tier only has 512 MB of memory
SIZE_LIMITS = {
    "image": 15 * MB,
    "pdf": 25 * MB,
    "office": 15 * MB,
    "text": 1 * MB,
    "dicom": 30 * MB,
    "audio": 25 * MB,
    "video": 50 * MB,
}
MAX_UPLOAD_SIZE = max(SIZE_LIMITS.values())

# a small image file can still be huge once it's opened (a 39 megapixel png needs ~400 MB)
MAX_PIXELS = 20 * 1000 * 1000
MAX_IMAGE_SIDE = 2000
MAX_IMAGE_PAGES = 10
MAX_OFFICE_IMAGES = 5
MAX_SHEET_ROWS = 2000

# text files don't have a signature at the start, so for these we go by the extension
TEXT_EXTENSIONS = ["txt", "md", "csv", "tsv", "json", "xml", "html", "htm", "hl7"]

# how a file starts -> (kind, mime type)
SIGNATURES = [
    (b"\xff\xd8\xff", "image", "image/jpeg"),
    (b"\x89PNG", "image", "image/png"),
    (b"GIF8", "image", "image/gif"),
    (b"II*\x00", "image", "image/tiff"),
    (b"MM\x00*", "image", "image/tiff"),
    (b"OggS", "audio", "audio/ogg"),
    (b"fLaC", "audio", "audio/flac"),
    (b"ID3", "audio", "audio/mpeg"),
]


class UnsupportedFile(Exception):
    # the message is shown to the user
    pass


def get_extension(filename):
    return filename.rsplit(".", 1)[-1].lower() if "." in filename else ""


def detect_file(file, filename, client_type=""):
    # returns (kind, mime type). we look at the first bytes of the file and don't trust the
    # extension or the type from the browser, both are easy to get wrong or fake
    ext = get_extension(filename)
    is_audio = (client_type or "").lower().startswith("audio/")
    file.seek(0)
    head = file.read(4096)
    file.seek(0)

    # some scanners write a few bytes before the %PDF
    if b"%PDF-" in head[:1024]:
        return "pdf", "application/pdf"

    # x-ray / ct / mri files
    if head[128:132] == b"DICM":
        return "dicom", "application/dicom"

    # webp and wav both start with RIFF
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image", "image/webp"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio", "audio/wav"

    # mp4, mov, m4a, heic and avif all have "ftyp" at the start, the 4 letters after it say which one it is
    if head[4:8] == b"ftyp":
        brand = head[8:12].lower()
        if brand in (b"heic", b"heix", b"hevc", b"heim", b"heis"):
            return "image", "image/heic"
        if brand in (b"mif1", b"msf1"):
            return "image", "image/heif"
        if brand in (b"avif", b"avis"):
            return "image", "image/avif"
        if brand == b"m4a " or is_audio or ext == "m4a":
            return "audio", "audio/m4a"
        if brand == b"qt  ":
            return "video", "video/quicktime"
        return "video", "video/mp4"

    # webm can be only sound (browser recordings) or a video
    if head.startswith(b"\x1aE\xdf\xa3") and b"webm" in head[:200]:
        return ("audio", "audio/webm") if is_audio else ("video", "video/webm")

    for start, kind, mime_type in SIGNATURES:
        if head.startswith(start):
            return kind, mime_type
    # these two also need the extension, "BM" could be a text file that starts with "BMI"
    if ext == "bmp" and head.startswith(b"BM"):
        return "image", "image/bmp"
    if ext == "mp3" and head[:1] == b"\xff":
        return "audio", "audio/mpeg"

    # word and excel files are zip files, the names inside say which one it is
    if head.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(file) as z:
                names = z.namelist()
        except zipfile.BadZipFile:
            raise UnsupportedFile("This file looks damaged, we could not open it.")
        file.seek(0)
        if "word/document.xml" in names:
            return "office", "docx"
        if "xl/workbook.xml" in names:
            return "office", "xlsx"

    # a file with zero bytes in it is not text (except utf-16, that starts with ff fe or fe ff)
    is_utf16 = head.startswith((b"\xff\xfe", b"\xfe\xff"))
    if ext in TEXT_EXTENSIONS and (is_utf16 or b"\x00" not in head):
        return "text", "text/plain"

    raise UnsupportedFile("We can't read this type of file. Try a photo, PDF, Word (DOCX) or Excel (XLSX) file, or a recording.")


# ---------- pictures ----------

def shrink_to_jpeg(image):
    # gemini doesn't need more than this and big images only make it slower
    image = image.convert("RGB")
    image.thumbnail((MAX_IMAGE_SIDE, MAX_IMAGE_SIDE))
    out = io.BytesIO()
    image.save(out, format="JPEG", quality=88)
    return {"mime_type": "image/jpeg", "data": out.getvalue()}


def convert_image(file):
    # tiff, bmp, gif, avif and webp -> jpeg. a tiff from a scanner can have many pages
    image = Image.open(file)
    page_count = getattr(image, "n_frames", 1)
    if image.format == "GIF":
        page_count = 1  # an animated gif is the same picture over and over
    pages = []
    for page in range(min(page_count, MAX_IMAGE_PAGES)):
        image.seek(page)
        if image.width * image.height > MAX_PIXELS:
            raise UnsupportedFile("This image is too large. Please upload a smaller version.")
        pages.append(shrink_to_jpeg(image))
    return pages


DICOM_FIELDS = {
    "Modality": "Modality", "Body part": "BodyPartExamined", "Study date": "StudyDate", "Study": "StudyDescription",
    "Series": "SeriesDescription", "Doctor": "ReferringPhysicianName", "Hospital": "InstitutionName",
}


def convert_dicom(file):
    # hospital scan file (x-ray, ct, mri): one picture + the text details saved inside it.
    # imported here and not at the top, so it only takes memory when someone uploads a scan
    import pydicom
    from pydicom.pixels import apply_voi_lut, pixel_array

    scan = pydicom.dcmread(file)
    details = [f"{label}: {scan.get(field)}" for label, field in DICOM_FIELDS.items() if scan.get(field)]
    parts = ["Details saved in the DICOM file:\n" + "\n".join(details)]

    if int(scan.get("Rows") or 0) * int(scan.get("Columns") or 0) > MAX_PIXELS:
        raise UnsupportedFile("This scan is too large. Please upload the written report as a PDF.")
    try:
        # a ct has many pictures, we take the one in the middle
        frames = int(scan.get("NumberOfFrames") or 1)
        pixels = pixel_array(scan, index=frames // 2 if frames > 1 else None)
        if pixels.ndim == 2:
            # scans are not saved as 0-255 like a normal photo, so we stretch the values to that
            pixels = apply_voi_lut(pixels, scan).astype("float32")
            pixels = pixels - pixels.min()
            pixels = pixels / (pixels.max() or 1) * 255
            if scan.get("PhotometricInterpretation") == "MONOCHROME1":
                pixels = 255 - pixels  # this type stores black and white the other way round
        parts.insert(0, shrink_to_jpeg(Image.fromarray(pixels.astype("uint8"))))
    except Exception as e:
        # some compressed scans need extra decoders, the details are still useful without the picture
        print(f"could not read dicom pixels: {e}")
    return parts


# ---------- text ----------

def read_text_file(data, ext):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        text = data.decode("utf-16", errors="replace")
    else:
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = data.decode("cp1252", errors="replace")  # old windows programs

    if ext in ("html", "htm"):
        # take out scripts and styles first, then all the tags
        text = re.sub(r"<(script|style)\b.*?</\1>", " ", text, flags=re.IGNORECASE | re.DOTALL)
        text = html.unescape(re.sub(r"<[^>]+>", "\n", text))
    # hl7 messages (from hospital systems) use \r for new lines
    return text.replace("\r\n", "\n").replace("\r", "\n")


def word_to_text(node):
    # word keeps the text in <t>, paragraphs in <p>, table rows in <tr> and table cells in <tc>
    tag = node.tag.rsplit("}", 1)[-1]
    if tag == "t":
        return node.text or ""
    if tag in ("tab", "br"):
        return " "
    if tag == "Fallback":
        return ""  # a second copy of text boxes for old versions of word
    text = "".join(word_to_text(child) for child in node)
    if tag == "tc":
        return text.strip().replace("\n", " ") + " | "
    if tag in ("p", "tr"):
        return text + "\n"
    return text


def read_word(z):
    # the clinic name is often in the header, so that one comes first
    names = [name for name in z.namelist() if re.fullmatch(r"word/header\d*\.xml", name)]
    names.append("word/document.xml")
    return "\n".join(word_to_text(ElementTree.fromstring(z.read(name))) for name in names)


def read_excel(file):
    from openpyxl import load_workbook  # here for the same reason as pydicom

    lines = []
    workbook = load_workbook(file, read_only=True, data_only=True)
    for sheet in workbook.worksheets[:10]:
        lines.append(f"Sheet: {sheet.title}")
        for row in sheet.iter_rows(max_row=MAX_SHEET_ROWS, values_only=True):
            cells = []
            for cell in row:
                if isinstance(cell, datetime):
                    # write the month as a word, so nobody can mix up day and month
                    cell = cell.strftime("%d %B %Y")
                # empty cells stay in, otherwise the values move to the wrong column
                cells.append("" if cell is None else str(cell))
            if any(cells):
                lines.append(" | ".join(cells).rstrip(" |"))
    workbook.close()
    return "\n".join(lines)


def convert_office(file, file_type):
    # the text of the file, plus the pictures in it (people paste a photo of the report into word)
    with zipfile.ZipFile(file) as z:
        # a small zip can unpack to gigabytes
        if sum(info.file_size for info in z.infolist()) > 100 * MB:
            raise UnsupportedFile("This file is too large. Please save it as PDF and try again.")
        text = read_excel(file) if file_type == "xlsx" else read_word(z)

        parts = []
        for info in z.infolist():
            is_picture = re.search(r"/media/.+\.(png|jpe?g|gif|bmp|tiff?|webp)$", info.filename, re.IGNORECASE)
            # very small ones are logos and icons
            if is_picture and 10 * 1024 < info.file_size < SIZE_LIMITS["image"] and len(parts) < MAX_OFFICE_IMAGES:
                parts.append(convert_image(io.BytesIO(z.read(info)))[0])

    text = re.sub(r"\n\s*\n+", "\n", text).strip()
    if text:
        parts.append(wrap_text(text))
    return parts


def wrap_text(text):
    if len(text) > SIZE_LIMITS["text"]:
        raise UnsupportedFile("This file has too much text in it. Please upload only the pages you need.")
    return f"CONTENT OF THE FILE:\n<<<\n{text}\n>>>"


def prepare_file(file, filename, kind, file_type):
    # returns the list of parts we send to the AI: files as {mime_type, data}, text as normal text.
    # (recordings don't come here, extraction.py uploads them)
    try:
        if kind == "text":
            text = read_text_file(file.read(), get_extension(filename)).strip()
            parts = [wrap_text(text)] if text else []
        elif kind == "office":
            parts = convert_office(file, file_type)
        elif kind == "dicom":
            parts = convert_dicom(file)
        elif file_type in ("image/tiff", "image/bmp", "image/gif", "image/avif", "image/webp"):
            parts = convert_image(file)
        else:
            parts = [{"mime_type": file_type, "data": file.read()}]
    except UnsupportedFile:
        raise
    except Exception as e:
        print(f"could not convert {file_type}: {e}")
        raise UnsupportedFile("This file looks damaged or has a password, we could not open it.")
    if not parts:
        raise UnsupportedFile("This file is empty.")
    return parts
