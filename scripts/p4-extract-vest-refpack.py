#!/usr/bin/env python3
"""Extract the 15 raw JPEG images from the owner's Slime Vest reference PDF.

Standard library only. Every page in the PDF holds one DCTDecode JPEG stream.
This script reads the page tree in order, takes each image stream's exact
`/Length` bytes without decoding or re-encoding, checks the JPEG markers and
SOF dimensions, writes the canonical reference images and evidence copies, and
writes the base manifest. `scripts/p4-refpack-overlays.mjs` adds the observed
pixel measurements, overlays and measurement records afterwards.

Run: python3 scripts/p4-extract-vest-refpack.py
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import struct
import sys
from pathlib import Path

PDF_PATH = Path("docs/LELU_Slime_Vest_Visual_Reference_Pack_under25MB.pdf")
CANONICAL_DIR = Path("docs/missions/h1-58/reference/vest-reference-pack")
EVIDENCE_DIR = Path("docs/missions/universal-creative-engineering-autonomy/evidence/ref-pack")
EVIDENCE_IMAGES_DIR = EVIDENCE_DIR / "images"
CANONICAL_MANIFEST = CANONICAL_DIR / "ref-pack-manifest.json"
EVIDENCE_MANIFEST = EVIDENCE_DIR / "ref-pack-manifest.json"

# Owner decision (Heru): leave the black base-only pages out of the registered
# vest reference set. The extracted images and overlays stay on disk and in
# this manifest as extracted evidence, marked excluded.
EXCLUDED_PAGES = {4, 5, 10, 11, 12}
EXCLUSION_REASON = "base garment only, no vest"

# One entry per PDF page, in page order. Descriptions come from looking at each
# extracted image; they are observations, not measurements.
PAGES = [
    {
        "page": 1,
        "filename": "refpack-01-original-concept-reference.jpg",
        "title": "Original concept reference board",
        "view": "concept-board",
        "whatItShows": "A concept board shows a male model wearing the lime slime vest beside copy text, core, buckle, back and material callouts, six state colour swatches and eight capability icons.",
        "settles": [
            "concept overview of the vest worn on a model with callouts for the core node, side buckle, back and details",
            "shows six state colour swatches and eight capability icons; cue colours are not a swatch material spec",
            "shape and concept reference only: no readable scale or numeric dimension, so sizes stay unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 2,
        "filename": "refpack-02-front-elevation-standalone.jpg",
        "title": "Front elevation, standalone lime gel vest",
        "view": "front-elevation",
        "whatItShows": "A standalone lime gel vest on black shows a deep rounded neckline, two pairs of shoulder and chest discs (a large black leaf-marked disc and a smaller ringed green-light node each side), a black vertical sternum core module, one buckle each side, organic oval openings and a drip hem.",
        "settles": [
            "front silhouette shape: deep rounded neckline, shoulder straps, organic oval openings and drip hem",
            "wearable hardware layout on the front: two pairs of shoulder/chest discs, one vertical sternum core module and one buckle each side",
            "shape reference only: no readable scale or numeric dimension, so sizes stay unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 3,
        "filename": "refpack-03-front-elevation-alternate.jpg",
        "title": "Front elevation, alternate glowing render",
        "view": "front-elevation-alternate",
        "whatItShows": "An alternate standalone front view on black shows glowing green gel, two glowing circular chest nodes, a longer vertical core module with leaf mark and green stripe, side buckles and a drip hem.",
        "settles": [
            "alternate front render with glowing gel and chest nodes",
            "longer sternum core module with leaf mark and green stripe, plus side buckles and drip hem",
            "shape reference only: no readable scale or numeric dimension, so sizes stay unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 4,
        "filename": "refpack-04-left-side-profile.jpg",
        "title": "Left side profile (base bodysuit only)",
        "view": "base-bodysuit-side-profile",
        "whatItShows": "A side-profile view shows a black long-sleeve base bodysuit on a light grey background, with no slime vest visible.",
        "settles": [
            "PDF page 4 is a base-bodysuit side profile, not a slime vest view",
            "no slime vest is visible: 0 green gel pixels detected, so this page cannot settle vest side shape, hardware or size",
        ],
        "scaleStatus": "no-vest-visible",
        "vestVisible": False,
    },
    {
        "page": 5,
        "filename": "refpack-05-right-side-profile.jpg",
        "title": "Right side profile (base bodysuit only)",
        "view": "base-bodysuit-side-profile",
        "whatItShows": "The opposite side-profile view shows the same black long-sleeve base bodysuit on a light grey background, with no slime vest visible.",
        "settles": [
            "PDF page 5 is the opposite base-bodysuit side profile, not a slime vest view",
            "no slime vest is visible: 0 green gel pixels detected, so this page cannot settle vest side shape, hardware or size",
        ],
        "scaleStatus": "no-vest-visible",
        "vestVisible": False,
    },
    {
        "page": 6,
        "filename": "refpack-06-back-elevation.jpg",
        "title": "Back elevation on base top",
        "view": "back-elevation",
        "whatItShows": "A back view shows a green gel back panel on a black long-sleeve top with a high neckline, large oval openings and a drip hem, with no core module or nodes visible.",
        "settles": [
            "back panel shape on a wearer: high neckline, large oval openings and drip hem",
            "no core module or nodes are visible on the back in this view",
            "shape reference only: no readable scale or numeric dimension, so sizes and back opening count stay unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 7,
        "filename": "refpack-07-top-down-shoulders-neckline.jpg",
        "title": "Standalone shoulder and neckline view",
        "view": "shoulders-neckline-standalone",
        "whatItShows": "A standalone vest view on a dark background shows four shoulder and chest nodes (two large black leaf-marked discs and two smaller ringed nodes), two buckles per side, a black sternum core module and a drip hem.",
        "settles": [
            "standalone front/shoulder view showing four visible shoulder and chest nodes and two buckles per side",
            "black sternum core module and drip hem are visible",
            "note: two buckles per side here differ from the one buckle per side on pages 2, 3 and 9; shape reference only, no scale, sizes unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 8,
        "filename": "refpack-08-bottom-underside-interior.jpg",
        "title": "Front exterior on light background (PDF label says bottom/underside interior)",
        "view": "front-exterior-mislabeled",
        "whatItShows": "Despite the PDF label 'bottom underside interior', this image shows a front exterior view of the lime gel vest on a light grey background with the black sternum core module and side buckles, and no underside or interior is visible.",
        "settles": [
            "visual check contradicts the PDF label: this is a front exterior view, not a bottom/underside or interior view",
            "settles an alternate front exterior shape on a light background with sternum core and side buckles",
            "does not settle underside or interior geometry; no readable scale, sizes unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 9,
        "filename": "refpack-09-top-down-alternate-frame.jpg",
        "title": "Alternate standalone front frame with glowing nodes",
        "view": "front-elevation-alternate",
        "whatItShows": "An alternate standalone front frame on dark grey shows four glowing green node lights (two each side), one buckle per side, a vertical black core module with leaf mark and green light bar, and a drip hem.",
        "settles": [
            "alternate front frame with four glowing node lights (two each side) and one buckle per side",
            "vertical black core module with leaf mark and green light bar, and drip hem",
            "shape reference only: no readable scale or numeric dimension, so sizes stay unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 10,
        "filename": "refpack-10-shoulder-neckline-detail.jpg",
        "title": "Shoulder and neckline detail (base top only)",
        "view": "base-top-shoulder-detail",
        "whatItShows": "A close-up shows the shoulder and neckline of a black long-sleeve base top, with no slime vest visible.",
        "settles": [
            "PDF page 10 is a base-top shoulder and neckline detail, not a slime vest detail",
            "no slime vest is visible: 0 green gel pixels detected, so this page cannot settle vest neckline or shoulder geometry",
        ],
        "scaleStatus": "no-vest-visible",
        "vestVisible": False,
    },
    {
        "page": 11,
        "filename": "refpack-11-lower-torso-hem-detail.jpg",
        "title": "Lower torso and hem detail (base top only)",
        "view": "base-top-hem-detail",
        "whatItShows": "A close-up shows the lower torso and hem of a black long-sleeve base top against a light grey background, with no slime vest visible.",
        "settles": [
            "PDF page 11 is a base-top lower torso and hem detail, not a slime vest detail",
            "no slime vest is visible: 0 green gel pixels detected, so this page cannot settle vest hem geometry",
        ],
        "scaleStatus": "no-vest-visible",
        "vestVisible": False,
    },
    {
        "page": 12,
        "filename": "refpack-12-shoulder-armhole-transition.jpg",
        "title": "Base top front torso view (PDF label shoulder/armhole transition)",
        "view": "base-top-front-torso",
        "whatItShows": "A front torso view shows a black long-sleeve base top with shoulder seams, ruched waist and hem against a light grey background, with no slime vest visible.",
        "settles": [
            "PDF page 12 is a base-top front torso view (its PDF label says shoulder/armhole transition), not a slime vest detail",
            "no slime vest is visible: 0 green gel pixels detected, so this page cannot settle vest armhole geometry",
        ],
        "scaleStatus": "no-vest-visible",
        "vestVisible": False,
    },
    {
        "page": 13,
        "filename": "refpack-13-technical-turnaround-geometry-board.jpg",
        "title": "Technical turnaround and geometry board",
        "view": "technical-turnaround-board",
        "whatItShows": "A 20-panel technical turnaround board shows front, back, left, right, top, interior, underside, shoulder, armhole, side buckle, core front and rear, hem, material, modular component, shell and layer-breakdown panels, with no numeric dimensions or scale.",
        "settles": [
            "multi-angle shape reference: turnaround, interior/underside panels, shoulder and armhole close-ups, buckle, core, hem, material and component breakdown",
            "confirms side buckle and core module are separate components; no numeric dimensions or scale are printed, so sizes stay unknown",
        ],
        "scaleStatus": "no-scale-shape-only",
        "vestVisible": True,
    },
    {
        "page": 14,
        "filename": "refpack-14-design-modular-component-board.jpg",
        "title": "Design and modular component board with measured specifications panel",
        "view": "design-component-board",
        "whatItShows": "A 35-panel design board shows model views, interior, side, buckle, core, node, hem and material details, four mood states and a nine-part component map; panel 34 'MEASURED SPECIFICATIONS (BASE SIZE - MEDIUM)' states shoulder width 42 cm (16.5 in), adjustable chest 88-112 cm (34.6-44.1 in) and length 50 cm (19.7 in).",
        "settles": [
            "35-panel design reference: model, 3/4, back, side, interior, details, buckle, core, node, hem, material cross-section, four mood states and nine named components",
            "panel 34 states base size Medium reference dimensions: shoulder width 420 mm, adjustable chest 880-1120 mm and length 500 mm",
            "shape and component reference; dimensions are stated design-reference values, not measurements of a physical vest",
        ],
        "scaleStatus": "stated-dimensions",
        "vestVisible": True,
        "statedDimensions": [
            {
                "id": "shoulderWidthMm",
                "label": "Shoulder Width",
                "value": 420,
                "unit": "mm",
                "display": "42 cm (16.5 in)",
                "source": "page 14 panel 34 (BASE SIZE - MEDIUM) text",
            },
            {
                "id": "chestAdjustableRangeMm",
                "label": "Chest (Adj.)",
                "minValue": 880,
                "maxValue": 1120,
                "unit": "mm",
                "display": "88 - 112 cm (34.6 - 44.1 in)",
                "source": "page 14 panel 34 (BASE SIZE - MEDIUM) text",
            },
            {
                "id": "lengthMm",
                "label": "Length",
                "value": 500,
                "unit": "mm",
                "display": "50 cm (19.7 in)",
                "source": "page 14 panel 34 (BASE SIZE - MEDIUM) text",
            },
        ],
    },
    {
        "page": 15,
        "filename": "refpack-15-material-surface-layer-reference.jpg",
        "title": "Full design set with dimension drawings and colour variants",
        "view": "material-dimensions-board",
        "whatItShows": "A full design reference sheet shows on-model and product views, flat layout, interior and bottom views, detail closeups, component breakdown, line drawings labelled 42 cm (16.5 in) wide and 50 cm (19.7 in) long for reference size M, and six colour variants: slime green, electric blue, violet, amber, clear pearl and obsidian.",
        "settles": [
            "full multi-view design reference: on-model views, product views, flat layout, interior/bottom views, details, component breakdown and six colour variants",
            "dimension drawings labelled REFERENCE - SIZE M: front and back width 420 mm (42 cm) and length 500 mm (50 cm)",
            "dimensions are stated reference values on the board; the two width arrows and length arrow do not share one exact pixel scale",
        ],
        "scaleStatus": "stated-dimensions",
        "vestVisible": True,
        "statedDimensions": [
            {
                "id": "widthFrontMm",
                "label": "Front width",
                "value": 420,
                "unit": "mm",
                "display": "42 cm (16.5 in)",
                "source": "page 15 DIMENSIONS (REFERENCE - SIZE M) arrow under front line drawing",
            },
            {
                "id": "widthBackMm",
                "label": "Back width",
                "value": 420,
                "unit": "mm",
                "display": "42 cm (16.5 in)",
                "source": "page 15 DIMENSIONS (REFERENCE - SIZE M) arrow under back line drawing",
            },
            {
                "id": "lengthMm",
                "label": "Length",
                "value": 500,
                "unit": "mm",
                "display": "50 cm (19.7 in)",
                "source": "page 15 DIMENSIONS (REFERENCE - SIZE M) vertical arrow at right",
            },
        ],
    },
]


def parse_objects(data: bytes) -> dict[int, dict]:
    """Return object number -> {dict, stream} using /Length for stream objects."""
    objects: dict[int, dict] = {}
    starts = list(re.finditer(rb"(?m)^(\d+)\s+0\s+obj\b", data))
    for index, match in enumerate(starts):
        number = int(match.group(1))
        body_start = match.end()
        limit = starts[index + 1].start() if index + 1 < len(starts) else len(data)
        endobj = data.find(b"endobj", body_start, limit)
        if endobj < 0:
            endobj = limit
        stream_at = data.find(b"stream", body_start, endobj)
        if stream_at >= 0:
            dictionary = data[body_start:stream_at]
            length_match = re.search(rb"/Length\s+(\d+)\b", dictionary)
            if not length_match:
                raise ValueError(f"object {number}: stream without numeric /Length")
            length = int(length_match.group(1))
            stream_start = stream_at + len(b"stream")
            if data[stream_start:stream_start + 2] == b"\r\n":
                stream_start += 2
            elif data[stream_start:stream_start + 1] in (b"\n", b"\r"):
                stream_start += 1
            stream = data[stream_start:stream_start + length]
            if len(stream) != length:
                raise ValueError(f"object {number}: short stream ({len(stream)} != {length})")
            objects[number] = {"dict": dictionary, "stream": stream}
        else:
            objects[number] = {"dict": data[body_start:endobj], "stream": None}
    return objects


def jpeg_dimensions(jpeg: bytes) -> tuple[int, int]:
    """Read width and height from a JPEG SOF marker (no decode)."""
    if jpeg[:2] != b"\xff\xd8":
        raise ValueError("missing JPEG SOI marker")
    if jpeg[-2:] != b"\xff\xd9":
        raise ValueError("missing JPEG EOI marker")
    i = 2
    sof_markers = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
    while i < len(jpeg) - 1:
        if jpeg[i] != 0xFF:
            i += 1
            continue
        while i < len(jpeg) and jpeg[i] == 0xFF:
            i += 1
        if i >= len(jpeg):
            break
        marker = jpeg[i]
        i += 1
        if marker in (0xD8, 0xD9) or 0xD0 <= marker <= 0xD7:
            continue
        if marker == 0x01:
            continue
        if i + 1 >= len(jpeg):
            break
        segment_length = struct.unpack(">H", jpeg[i:i + 2])[0]
        if segment_length < 2 or i + segment_length > len(jpeg):
            raise ValueError(f"bad JPEG segment length at marker 0x{marker:02X}")
        if marker in sof_markers:
            if segment_length < 7:
                raise ValueError("short JPEG SOF segment")
            height, width = struct.unpack(">HH", jpeg[i + 3:i + 7])
            return width, height
        i += segment_length
    raise ValueError("no JPEG SOF marker found")


def page_list(objects: dict[int, dict]) -> list[int]:
    page_tree = None
    for number, obj in objects.items():
        if re.search(rb"/Type\s*/Pages\b", obj["dict"]):
            page_tree = obj["dict"]
            break
    if page_tree is None:
        raise ValueError("PDF has no /Type /Pages object")
    kids_match = re.search(rb"/Kids\s*\[(.*?)\]", page_tree, re.S)
    if not kids_match:
        raise ValueError("PDF page tree has no /Kids array")
    return [int(value) for value in re.findall(rb"(\d+)\s+0\s+R", kids_match.group(1))]


def image_for_page(objects: dict[int, dict], page_number: int) -> tuple[int, dict]:
    page = objects[page_number]["dict"]
    if not re.search(rb"/Type\s*/Page\b", page):
        raise ValueError(f"object {page_number} is not a page")
    xobject_match = re.search(rb"/XObject\s+(\d+)\s+0\s+R", page)
    if not xobject_match:
        raise ValueError(f"page object {page_number} has no XObject resource object")
    resources = objects[int(xobject_match.group(1))]["dict"]
    refs = [int(value) for value in re.findall(rb"/\w+\s+(\d+)\s+0\s+R", resources)]
    image_ids = [ref for ref in refs if ref in objects and re.search(rb"/Subtype\s*/Image\b", objects[ref]["dict"])]
    if len(image_ids) != 1:
        raise ValueError(f"page object {page_number}: expected 1 image XObject, found {len(image_ids)}")
    image_id = image_ids[0]
    image_obj = objects[image_id]
    if image_obj["stream"] is None:
        raise ValueError(f"image object {image_id} has no stream")
    return image_id, image_obj


def main() -> int:
    if not PDF_PATH.exists():
        print(f"missing PDF: {PDF_PATH}", file=sys.stderr)
        return 1
    pdf_bytes = PDF_PATH.read_bytes()
    pdf_sha = hashlib.sha256(pdf_bytes).hexdigest()
    objects = parse_objects(pdf_bytes)
    pages = page_list(objects)
    if len(pages) != len(PAGES):
        print(f"PDF has {len(pages)} pages, expected {len(PAGES)}", file=sys.stderr)
        return 1

    CANONICAL_DIR.mkdir(parents=True, exist_ok=True)
    EVIDENCE_IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    manifest_images = []
    total_bytes = 0
    for index, page_number in enumerate(pages):
        meta = PAGES[index]
        image_id, image_obj = image_for_page(objects, page_number)
        dict_bytes = image_obj["dict"]
        stream = image_obj["stream"]
        if not re.search(rb"/Filter\s*/DCTDecode\b", dict_bytes):
            raise ValueError(f"page {index + 1}: image {image_id} is not DCTDecode")
        width_match = re.search(rb"/Width\s+(\d+)\b", dict_bytes)
        height_match = re.search(rb"/Height\s+(\d+)\b", dict_bytes)
        if not width_match or not height_match:
            raise ValueError(f"page {index + 1}: image {image_id} has no Width/Height")
        pdf_width, pdf_height = int(width_match.group(1)), int(height_match.group(1))
        jpeg_width, jpeg_height = jpeg_dimensions(stream)
        if (jpeg_width, jpeg_height) != (pdf_width, pdf_height):
            raise ValueError(
                f"page {index + 1}: JPEG SOF {jpeg_width}x{jpeg_height} != PDF {pdf_width}x{pdf_height}"
            )
        digest = hashlib.sha256(stream).hexdigest()
        canonical_path = CANONICAL_DIR / meta["filename"]
        evidence_path = EVIDENCE_IMAGES_DIR / meta["filename"]

        if canonical_path.exists() and canonical_path.read_bytes() != stream:
            raise ValueError(f"existing canonical image differs from PDF stream: {canonical_path}")
        canonical_path.write_bytes(stream)
        shutil.copyfile(canonical_path, evidence_path)
        if evidence_path.read_bytes() != stream:
            raise ValueError(f"evidence copy failed byte check: {evidence_path}")

        excluded = meta["page"] in EXCLUDED_PAGES
        if excluded == meta["vestVisible"]:
            raise ValueError(
                f"page {meta['page']}: excluded pages must have vestVisible false and active pages true"
            )
        total_bytes += len(stream)
        manifest_images.append(
            {
                "page": meta["page"],
                "pageIndex": index,
                "pdfPageObject": page_number,
                "pdfImageObject": image_id,
                "filename": meta["filename"],
                "path": canonical_path.as_posix(),
                "evidencePath": evidence_path.as_posix(),
                "widthPx": jpeg_width,
                "heightPx": jpeg_height,
                "bytes": len(stream),
                "sha256": digest,
                "title": meta["title"],
                "view": meta["view"],
                "whatItShows": meta["whatItShows"],
                "settles": meta["settles"],
                "scaleStatus": meta["scaleStatus"],
                "vestVisible": meta["vestVisible"],
                "excluded": excluded,
                **({"exclusionReason": EXCLUSION_REASON} if excluded else {}),
                "statedDimensions": meta.get("statedDimensions", []),
                "measurements": [],
            }
        )
        print(
            f"page {meta['page']:2d} image {image_id:3d} {jpeg_width}x{jpeg_height} "
            f"{len(stream):7d} B sha256 {digest[:12]} {meta['filename']}"
        )

    view_images = [entry for entry in manifest_images if not entry["excluded"]]
    excluded_images = [entry for entry in manifest_images if entry["excluded"]]
    view_bytes = sum(entry["bytes"] for entry in view_images)
    manifest = {
        "kind": "vest-reference-pack-manifest",
        "family": "slime-vest",
        "date": "2026-12-16",
        "sourcePdf": {
            "path": PDF_PATH.as_posix(),
            "bytes": len(pdf_bytes),
            "sha256": pdf_sha,
            "pageCount": len(pages),
            "note": "Owner-uploaded reference PDF; read-only reference data, never edited.",
        },
        "extraction": {
            "method": "raw DCTDecode JPEG streams taken with exact /Length; no rescale and no re-encode",
            "pageTree": pages,
            "imageObjects": [entry["pdfImageObject"] for entry in manifest_images],
            "canonicalDirectory": CANONICAL_DIR.as_posix(),
            "evidenceImagesDirectory": EVIDENCE_IMAGES_DIR.as_posix(),
            "verification": "JPEG SOI/EOI and SOF width/height match PDF width/height; sha256 recorded",
        },
        "imageCount": len(manifest_images),
        "totalBytes": total_bytes,
        "vestViewCount": len(view_images),
        "vestViewPages": [entry["page"] for entry in view_images],
        "viewBytes": view_bytes,
        "excludedCount": len(excluded_images),
        "excludedPages": [entry["page"] for entry in excluded_images],
        "exclusionPolicy": (
            "Pages 4, 5, 10, 11 and 12 show the black base garment only and no vest. Their extracted "
            "JPEGs and overlays stay on disk and in this manifest as extracted evidence, but they are "
            "excluded from the registered vest reference views with reason 'base garment only, no vest'."
        ),
        "measurementPolicy": (
            "Only pages 14 and 15 state numeric dimensions; their arrow spans are measured in pixels in "
            "measurements. The other 8 registered vest views are shape reference only with no readable "
            "scale; sizes stay unknown. Pages 4, 5, 10, 11 and 12 are extracted evidence only, excluded "
            "from the vest reference set (base garment only, no vest). No H1-59 value is used."
        ),
        "notes": [
            "All 15 PDF page images were extracted at full resolution with no rescale and no lossy re-encode.",
            "Owner decision (Heru): leave the black base pages out of the vest reference set. Pages 4, 5, 10, 11 and 12 are marked excluded with reason 'base garment only, no vest'; their extracted images and overlays stay as evidence. The registered vest reference views are the 10 pages 1, 2, 3, 6, 7, 8, 9, 13, 14 and 15.",
            "Pages 4, 5, 10, 11 and 12 show a black base bodysuit/top without a slime vest; 0 green gel pixels.",
            "Page 8 carries the PDF label 'bottom underside interior' but shows a front exterior view, not an underside or interior.",
            "Page 7 shows two buckles per side, while pages 2, 3 and 9 show one buckle per side; the pack is not fully consistent across renders.",
            "Pages 14 and 15 state reference dimensions for a base/reference size Medium/M; the arrows do not share one exact pixel scale.",
        ],
        "images": manifest_images,
    }

    text = json.dumps(manifest, indent=2) + "\n"
    CANONICAL_MANIFEST.write_text(text, encoding="utf-8")
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    EVIDENCE_MANIFEST.write_text(text, encoding="utf-8")
    print(
        f"wrote {len(manifest_images)} images, {total_bytes} bytes total, PDF sha256 {pdf_sha}"
    )
    print(f"manifest: {CANONICAL_MANIFEST} and {EVIDENCE_MANIFEST}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
