# Reference derivation — not accepted as the reference yet

I tried to reproduce the owner's two PNGs from the source PDF, as he asked.

- PDF: downloaded from
  `https://raw.githubusercontent.com/lapheezy/LeluV1.1/f0db1dce/docs/Lelu_Product_Concept_References_with_Descriptions.pdf`
  - 2,003,327 bytes, sha256 `728802cf285bee88370d3528ccb4df77ad08673a4674acd1257ff1a97314dda5`
  - matches the size and hash the owner gave.
- Render: mupdf 1.28.6, `toPixmap(Matrix.scale(8,8), ColorSpace.DeviceRGB, false)`,
  then sharp 0.35.6 `extract({left:1437, top:662, width:1894, height:3904})`, PNG.
- Page order: the PDF has two pages and page index 0 is the PENDANT, index 1 is
  the VEST. The owner's "page 1 = vest" is therefore the second page by index.

| File | Page index | Pixels | Channels | sha256 here | sha256 the owner gave | Match |
|---|---|---|---|---|---|---|
| `lelu-vest-sheet.png` | 1 | 1894 x 3904 | 3 | `129a689c441d185158e9ed6223e02f5284a1e35784467b1af2627389bfba02de` | `6a1a378c56adfc518e2b95f4e452b20108e8985e7f559c10580b9b7d42c1d2dd` | **no** |
| `lelu-pendant-front.png` | 0 | 1894 x 3904 | 3 | `32834cc78881dde2848c8aeed13e76285f1f9a155907e5e9388a9760abe7f702` | `638b197964ae2d40ccb908115a33118912d5012f092465dffc4eb4e9705cc2b6` | **no** |

I tried the same crop with `alpha=true` as well (4 channels, hash `f01a4b6e...` and
`21aa6f8b...`), also no match.

The content is right: I opened both files and they are the vest sheet and the
pendant front at the stated size. The byte difference is therefore in the
encoder or the mupdf version, not in the crop. The owner's rule is that a
mismatch means stop, so these two files stay in `wip/`, they are **not** in
`reference/`, `MANIFEST.json` keeps both sheets `described-by-owner-file-missing`
with no SHA, and the harness refuses a score.
