# Third-party software and fonts

Everything below is bundled in `vendor/` so the site works offline. Each folder holds the original licence text.

| Component | Version | Licence | Used for | Files |
|---|---|---|---|---|
| pdf.js (pdfjs-dist, legacy build) | 3.11.174 | Apache-2.0 | PDF to Images, Extract Images from PDF, PDF to Text and the previews in every PDF tool | `vendor/pdfjs/` |
| pdf-lib | 1.17.1 | MIT | Images to PDF, Contact Sheet PDF, Extract Images from PDF and the PDF tools | `vendor/pdf-lib/` |
| UTIF.js | 3.1.0 | MIT (Photopea) | Reading and writing TIFF files in the TIFF tools, and opening TIFF pictures in every image tool | `vendor/utif/` |
| pako | 1.0.11 | MIT and Zlib | Deflate inside TIFF files (used by UTIF.js) | `vendor/utif/` |
| fflate | 0.8.4 | MIT | ZIP downloads, reading and writing Word, Excel and PowerPoint files | `vendor/fflate/` |
| SheetJS Community Edition (xlsx) | 0.18.5 | Apache-2.0 | Excel Editor and Excel Viewer (.xlsx, .xls, .ods, .csv) | `vendor/sheetjs/` |
| gifenc | 1.0.3 | MIT | GIF Maker, GIF export | `vendor/gifenc/` |
| gifuct-js | 2.1.2 | MIT | GIF Frame Extractor | `vendor/gifuct/` |
| exifr | 7.1.3 | MIT | Metadata Viewer, Remove Metadata | `vendor/exifr/` |
| EFF Large Wordlist for Passphrases | 2016 | CC BY 3.0 US (Electronic Frontier Foundation) | Passphrase Generator. Dice numbers removed, words unchanged | `vendor/eff-wordlist/` |
| js-yaml | 4.3.3 | MIT (Vitaly Puzrin) | YAML to JSON Converter, JSON Studio’s YAML export. Unchanged minified build | `vendor/js-yaml/` |
| jsQR | 1.4.0 | Apache-2.0 (Cosmo Wolfe) | QR Scanner, unchanged build | `vendor/jsqr/` |
| libheif-js (libheif, libde265) | 1.23.7 | LGPL-3.0 | HEIC to JPG, and opening HEIC photos in Image to Text. Unchanged build from npm; the library stays a separate file you can swap for your own build of the same version | `vendor/libheif/` |
| LibreDWG, as built to WebAssembly by @mlightcad/libredwg-web | 0.9.12 | GPL-3.0 (Free Software Foundation; libredwg-web by mlightcad) | DWG Viewer: reading DWG and DXF drawings. Loaded only when a drawing is opened. The two JavaScript files were changed so they load as plain scripts (the ES module export and `import.meta.url` were replaced); the WebAssembly file is unchanged. Source: https://github.com/mlightcad/libredwg-web and https://www.gnu.org/software/libredwg/ | `vendor/libredwg/` |
| DICOM data dictionary (tag names, VRs and UID names), generated from pydicom's dictionary, which follows DICOM PS3.6 | pydicom 3.0.2 | MIT (pydicom contributors); the DICOM standard is © NEMA | DICOM Viewer: naming every tag | `tools/_dicom-dict.js`, licence in `vendor/pydicom-dict/` |
| tesseract.js | 7.0.0 | Apache-2.0 | Image to Text (OCR) and OCR PDF | `vendor/tesseract/` |
| tesseract.js-core (Tesseract OCR engine) | 7.0.0 | Apache-2.0 | The reading engine behind the OCR tools, with and without SIMD | `vendor/tesseract/` |
| Tesseract trained data (tessdata 4.0.0 best, integer build, from the @tesseract.js-data packages) | 1.0.0 | Apache-2.0 | English, Spanish, French, German, Portuguese, Italian and Hindi for the OCR tools | `vendor/tesseract/lang/` |
| Lucide icons (lucide-static) | 1.91.0 | ISC | Interface icons (`assets/js/icons.js`) | `vendor/LICENSE-lucide.txt` |
| Fraunces | variable | SIL Open Font License 1.1 | Display type | `vendor/fonts/` |
| Instrument Sans | variable | SIL Open Font License 1.1 | Interface type | `vendor/fonts/` |
| JetBrains Mono | variable | SIL Open Font License 1.1 | Numbers and code | `vendor/fonts/` |
| Anton | 400 | SIL Open Font License 1.1 | Meme text | `vendor/fonts/` |
| Caveat | variable | SIL Open Font License 1.1 | Handwritten captions | `vendor/fonts/` |

gifenc, gifuct-js and fflate were bundled into browser scripts with esbuild without changes to their code.

The test drawing `tests/samples/drawing-3d.dwg` is `test/test-data/2000/entities-3d.dwg` from LibreDWG's source (GPL-3.0), used unchanged to test the DWG Viewer.
