# PocketNimbus

_Formerly called Pixelwell. The repository keeps its old name for now._

101 image tools, 60 PDF tools, 6 Office tools, 37 audio and video tools and an API Tester that run entirely in your browser. Open, read and edit Word (.docx), Excel (.xlsx, .xls, .ods, .csv) and PowerPoint (.pptx) files. Compress, convert, resize, crop, edit, add effects, make mockups, favicons and GIFs, merge, split, compress, crop, resize and number PDFs, redact, sign, annotate, compare, lock and unlock, present and make booklets, manage attachments, read, organize, date-stamp and snapshot PDFs, count pages and measure page sizes, turn PDFs into JPG, PNG, WebP, text, Markdown, Excel or web pages and Word, PowerPoint, text, Markdown or HTML into PDFs, write on PDFs, check a PDF's version, fonts, structure, colours and what takes up its size, open any PDF in the PDF Studio, generate backgrounds and patterns, remove backgrounds, read or strip metadata, trim, convert, speed up, slow down, pitch-shift and tidy sound, make tones and noise, trim, crop, turn, compress and convert videos, make GIFs and stills from videos, record your screen, voice or camera, and more. Nothing is uploaded: every image, PDF, Office, sound and video file stays on your device, and the site works offline after the first visit.

- Plain HTML, CSS and JavaScript. No build step, no server code, no tracking, no network requests.
- Every library is bundled in `vendor/` with its licence.
- Each tool is one file in `tools/`, loaded only when you open it.

## Run it

**Windows (nothing to install):** double-click `run.bat`. It starts a small local server using PowerShell, which comes with Windows, and opens the site in your browser. Close the black window to stop it.

**Any computer:** you can also just double-click `index.html`. Everything works from the file too; a local server is only a little more reliable in some browsers.

**macOS or Linux with Node.js:** `node scripts/serve.mjs` then open http://localhost:8765/

**Python:** `python3 -m http.server 8765` in this folder, then open http://localhost:8765/

## Put it online

It is a static site, so any static host works. Upload the whole folder as it is.

- **GitHub Pages:** in the repository settings, open Pages, choose "Deploy from a branch", pick a branch (`main`, or a `gh-pages` copy of it) and `/ (root)`, and save. The site appears at `https://<user>.github.io/<repo>/`. The `.nojekyll` file is already there.
- **Netlify:** drag the folder onto app.netlify.com/drop, or connect the repository. `netlify.toml` already sets the publish folder and useful headers. No build command is needed.
- **Cloudflare Pages, Vercel, any web server:** publish the folder root. No build command, no output directory other than the root.

Links use the `#/t/<tool-id>` form, so no server rewrites are needed.

## Offline and on the home screen

After the first visit over https, a service worker (`sw.js`) keeps a copy of the whole site on the device: the page, the Word, Excel and PowerPoint tools and their libraries first, then every other tool and library in the background while the page is idle. After that the site opens and every tool works with no connection. The About page shows how much is stored. On a phone, "Add to Home Screen" (Safari's Share menu, or Chrome's menu) installs it like an app, using `manifest.webmanifest` and the icons in `assets/img/`.

`sw.js` is generated: after changing any file the site serves, run `node scripts/build-sw.mjs` so browsers pick up the new version (a new version takes over open tabs straight away; a page reloads itself at once, or on the next page change when a tool is open). Opening `index.html` straight from disk does not use the service worker, but works offline anyway because every file is already local. With Data Saver turned on, only the first part (the page and the Office tools) is stored.

## Buy me a coffee link

The footer has a "Buy me a coffee" link that stays hidden until you set its address. Open `assets/js/support.js`, put your page between the quotes (for example `window.PW_SUPPORT_URL = 'https://buymeacoffee.com/yourname';`), then run `node scripts/build-sw.mjs` and publish. It is a plain link, so nothing is loaded from Buy Me a Coffee and the site still works offline.

## The tools

| Group | Tools |
|---|---|
| File viewers | Universal File Viewer (opens any file in the best viewer here, or as hex: also ebooks, OpenDocument, RTF, old Word and PowerPoint text, emails and Outlook MSG, contacts, calendars, subtitles, GPS tracks, SQLite, torrents, HAR, diffs, RAR lists, 3D models and Photoshop, RAW, TGA, QOI and Netpbm pictures), DICOM Viewer (CT, MR and other scans, with every tag as a table or text), DWG Viewer (AutoCAD DWG and DXF drawings in 2D and 3D) |
| Office documents | Word Editor, Excel Editor, PowerPoint Editor, Word Viewer, Excel Viewer, PowerPoint Viewer |
| Optimize and batch | Image Compressor, Image Converter, Image Resizer, Batch Processor, Images to PDF, GIF Maker, GIF Frame Extractor, Image to Base64, Image Optimizer, Batch Resize, Batch Convert, Batch Compress, Batch Rotate, Batch Crop to Ratio, Rotate Flip and Crop |
| PDF tools | Merge PDF, Split PDF, Compress PDF, Rotate PDF Pages, Delete PDF Pages, Reorder PDF Pages, Extract PDF Pages, Add Page Numbers, Watermark PDF, PDF to Text, Header and Footer, Remove PDF Metadata, Crop PDF, Add PDF Margins, Resize PDF Pages, N-up PDF, Interleave PDFs, Delete Blank Pages, Flatten PDF, Text to PDF, Reverse PDF, Odd or Even Pages, Duplicate PDF Pages, Bates Numbering, PDF Word Counter, PDF Info, PDF Booklet, Markdown to PDF, Redact PDF, Sign PDF, Protect PDF, Unlock PDF, Restrict PDF, Change PDF Password, Compare PDFs, Annotate PDF, HTML to PDF, PDF to HTML, PDF Attachments, PDF Presentation, PDF to JPG, PDF to PNG, PDF to WebP, PDF Viewer, Organize PDF, Add Date to PDF, PDF Screenshot, PDF Page Counter, PDF Page Sizes, Word to PDF |
| Formats and PDF | JPG to PNG, PNG to JPG, JPG to WebP, PNG to WebP, WebP to JPG, WebP to PNG, AVIF to JPG, AVIF to PNG, BMP to PNG, GIF to PNG, SVG to PNG, PDF to Images, Extract Images from PDF |
| Edit and adjust | Photo Editor, Image Cropper, Rotate and Flip, Blur Image, Sharpen Image, Vignette, Film Grain, Webcam Photo |
| Quick adjustments | Grayscale, Sepia, Invert Colours, Posterize, Threshold, Emboss, Colorize, Gamma Correction, Hue Shift, Solarize, Pixelate, Flip Image |
| Effects and filters | Photo Filters, Image Effects, Duotone, Halftone, Photo to Sketch, Edge Detection, Pixel Art Maker, Colour Vision Simulator, Colour Vision Grid |
| Compose and layout | Image Combiner, Screenshot Stitcher, Side-by-Side Stitcher, Image Splitter, Contact Sheet, Sprite Sheet Generator, Image Compare, Border and Frame, Rounded Corners, Avatar Crop |
| Frames and mockups | Screenshot Studio, Browser and Window Frame, Device Mockup, Mac Window Frame, Windows-Style Frame, Browser Mockup, Phone Mockup, Laptop Mockup |
| Icons and web | Favicon Generator, Text Favicon, Image to ICO, App Icon Generator, Placeholder Image, Palette Extractor, Colour Picker |
| Cutouts and backgrounds | Remove Solid Background, Remove White Background, Green Screen Remover, Signature Extractor |
| Captions and memes | Meme Maker, Add Text, Add Caption, Watermark, ASCII Art |
| Inspect and privacy | Metadata Viewer, Remove Metadata, Blur and Redact, Image Dimensions, Image Viewer |
| Generators | Background Generator, Mesh Gradient, Pattern Generator, Noise Texture, CSS Pattern Maker |
| Audio and video | Audio Trimmer, Audio Converter, Extract Audio, Audio Speed, Audio Tempo, Audio Pitch Shift, Audio Volume, Audio Fade, Normalize Audio, Reverse Audio, Stereo to Mono, Remove Silence, Audio Joiner, Audio Waveform, Audio Inspector, Audio Spectrogram, Tone Generator, Noise Generator, Frequency Sweep, DTMF Generator, Binaural Beats, Metronome, Video to GIF, Video Compressor, Video Trimmer, Video Frames, Mute Video, Video Converter, Video Resizer, Video Inspector, Video Thumbnails, Crop Video, Rotate Video, Video Speed, Screen Recorder, Voice Recorder, Webcam Recorder |
| Files and archives | ZIP Extractor, ZIP Creator, ZIP Browser, Encrypt File, Decrypt File, File Hash, Hex Viewer, File Inspector, File Type Detector, File Compare, Duplicate Finder, Batch Rename, File Size Analyzer, Folder Inspector, MIME Type Lookup |
| Developer tools | API Tester, Regex Tester, Regex Library, Regex Match Extractor, Regex Escape, Regex Splitter, SQL Formatter, SQL Minifier, SQL IN Clause Builder, XML Formatter, XML Validator, YAML Formatter, HTML Formatter, HTML Minifier, URL Encoder and Decoder, HTML Entities Encoder and Decoder, Hex Encoder and Decoder, Binary, ASCII, Octal, Unicode Escape and Code Point Converters, Base32, ROT13 and Caesar, Morse Code, Nano ID, HTTP Status Codes, HTTP Headers, URL Parser, Query String Builder and Parser, GitHub URL Parser, User Agent Parser, Browser Info, Keyboard Tester, ASCII Table, cURL Converter, cURL, Fetch, Axios and HTTPie Generators, Git Commands, Gitignore Generator, Conventional Commit Builder, Git Branch Name Generator, Semver Calculator and Parser, Subnet Calculator, CIDR Splitter, IP Range to CIDR, IPv6 Calculator, IP Address Converter, Chmod Calculator, Cron Helper, HTML Playground, JavaScript Playground. The category also lists matching tools from other categories, such as JWT Decoder, JSON Formatter and Diff Checker |
| Social media | Social Image Maker, OG Image Maker, YouTube Thumbnail Maker, Social Image Resizer, Instagram Post and Story Makers, X Post Image and X Header Makers, LinkedIn Post and Banner Makers, YouTube Banner Maker, Profile Picture Maker, Code to Image; Social Character Counter, Thread Splitter, Caption Formatter, Line Break Formatter, Hashtag Formatter, Link Cleaner, Extract Hashtags, Extract Mentions, Fancy Text (bold, italic, cursive, bubble, small caps, strikethrough and more), Upside Down Text |
| Security | Password Generator, Passphrase Generator, PIN Generator, Random String, Random Hex, Random Base64, Secret Generator, UUID Generator, Hash Generator, Base64 Encoder & Decoder, TOTP Code Generator, Encrypt Text, Decrypt Text, JWT Decoder, JWT Inspector, JWT Generator, SSH Key Generator, RSA Key Generator, Key Pair Generator, Text Redactor |
| Data | CSV Studio, CSV Analyzer, CSV Cleaner, CSV Chart, CSV Duplicates, CSV Missing Values, CSV Split Column, CSV Merge Columns, CSV Sort & Filter, CSV to JSON, JSON to CSV, TSV to CSV, CSV to TSV, CSV Delimiter Converter, CSV Validator, CSV Formatter, CSV to SQL, JSON to SQL, JSON Studio, JSON Formatter, JSON Minifier, JSON Validator, JSON Viewer, JSON Schema, JSON Diff, JSON Sort Keys, JSON Flatten, JSON Unflatten, JSON Escape, JSON Unescape, JSON Path, JSON to TypeScript, YAML to JSON Converter, Statistics Calculator, Standard Deviation Calculator, Percentile Calculator, Mock Data Generator, Mock CSV Generator |
| Design | Colour Converter, Palette Generator, Contrast Checker, Gradient Generator, Box Shadow, Border Radius, Text Shadow, Glassmorphism, Neumorphism, Neo Brutalism, CSS Button, CSS Blob, CSS Noise, Type Scale, Font Pairing, Font Inspector, SVG Studio, SVG Optimizer, SVG Inspector, Spacing Scale, Clamp Generator, Responsive Font Size, PX to REM, Viewport Units, Grid Calculator, Golden Ratio, Aspect Ratio, DPI Calculator, CSS Formatter, CSS Playground, Lorem Ipsum. Also listed here: SVG to PNG, Colour Vision Simulator, Colour Vision Grid, Background Generator, Mesh Gradient, Pattern Generator, Noise Texture, CSS Pattern Maker, Palette Extractor, Colour Picker, Favicon Generator, Text Favicon, Sprite Sheet Generator, Placeholder Image, Code to Image |
| Text | Markdown Editor, Markdown Preview, Text Cleaner, Text Analyzer, Word Counter, Case Converter, Text Diff, Find and Replace, Remove Duplicate Lines, Sort Lines, Slug Generator, Reading Time, Markdown to HTML, HTML to Markdown, Reverse Lines, Remove Empty Lines, Extract URLs, Extract Emails, camelCase Converter, PascalCase Converter, snake_case Converter, kebab-case Converter, Add Line Numbers, Whitespace Visualizer, Markdown Table of Contents, Markdown Link Extractor, Markdown Formatter, Duplicate Word Finder, Repeated Phrase Finder, Shuffle Lines, Trim Whitespace, Remove Extra Spaces, Strip HTML Tags, Smart Quotes, Extract Numbers, Extract Phone Numbers, CONSTANT_CASE Converter, dot.case Converter, path/case Converter, Lowercase, Uppercase, Title Case, Sentence Case, Sentence Counter, Paragraph Counter, Line Counter, Markdown Diff, Fancy to Plain Text, Unicode Inspector. Also listed here: Social Character Counter, Extract Hashtags, Extract Mentions, Fancy Text, Upside Down Text, Lorem Ipsum, ASCII Art, PDF to Text, Text to PDF, Markdown to PDF, Text Redactor, Encrypt Text, Decrypt Text |
| Utilities | Unit Converter, Length, Weight, Temperature, Speed, Area, Volume and Bytes Converters, Number Base Converter, Roman Numerals, Percentage Calculator, Percentage Change, Ratio Calculator, Proportion Calculator, Average Calculator, Weighted Average, Fraction Calculator, GCD and LCM, Prime Checker, Factorial Calculator, Exponent Calculator, Logarithm Calculator, Modulo Calculator, Quadratic Solver, Scientific Calculator, Loan Calculator, EMI Calculator, SIP Calculator, CAGR Calculator, Inflation Calculator, Savings Goal, Rule of 72, Unit Price, Split Bill, Tip Calculator, Discount Calculator, Fuel Cost Calculator, Electricity Cost Calculator, BMI Calculator, Calorie Calculator, Pace Calculator, Resolution Calculator, Age Calculator, Date Difference, Working Days, Add Days to a Date, Week Number, ISO-8601 Date Formatter, Relative Time, Time Calculator, Duration Calculator, Timestamp Converter, Time Zone Converter, World Clock, Countdown Timer, Pomodoro Timer, Stopwatch, Timer, QR Scanner, Random Number, Random Picker, Random Colour, Random Name, Dice Roller. Also listed here: QR Generator, vCard QR, Barcode Generator, Mortgage Calculator, Interest Calculator, VAT Calculator, Salary Calculator, ROI Calculator, Freelance Rate Calculator, Amount in Words, Statistics Calculator, PX to REM, Aspect Ratio, DPI Calculator, Grid Calculator, Golden Ratio, Viewport Units, Tone Generator, Noise Generator, Metronome |
| Business | Invoice, Receipt, Quote, Purchase Order, Proforma Invoice, Bill, Expense Report, Packing Slip and Credit Note PDFs; Profit Margin, Markup, Break-even, ROI, ROAS, Sales Tax, Salary, Freelance Rate, Mortgage, Revenue, Commission, Invoice Hours, Conversion Rate, CTR, CPM, CPC and Interest calculators; Amount in Words; UTM Builder; QR Generator, vCard QR and Barcode Generator |

The home page lists every tool with search (press `/`), and `Ctrl+K` (or `Cmd+K`) opens a quick tool switcher from anywhere.

## Project layout

```
index.html            the page shell
assets/css/style.css  the design system (light theme)
assets/css/nimbus.css the animated look: water, ripples, cursor glow, scroll reveals
assets/js/core.js     helpers: DOM, image reading and encoding, pixel operations, ZIP, storage
assets/js/ui.js       UI kit: dropzone, settings panel, preview stage, export bar, crop box, simple-tool runner
assets/js/registry.js the list of tools (id, name, group, icon, description)
assets/js/app.js      home page, tool pages, About page and tool guide, search, router
assets/js/fx.js       the animations (water hero, ripples, tilt, counters, scroll reveals)
assets/js/smartdrop.js the "drop any file" card that suggests the tools that fit
assets/js/guide.js    one line on how to use each tool, for the About page
assets/js/icons.js    Lucide icons used by the site (generated)
tools/<id>.js         one file per tool
tools/_pdf-kit.js     shared code for the PDF tools (page grid, previews, text and page placement)
tools/_pdf-crypt.js   PDF password locking and unlocking (RC4 and AES), used by the password tools
tools/_pdf-pages-out.js  shared code for PDF to JPG, PDF to PNG and PDF to WebP
tools/_office-kit.js  shared code for the Word, Excel and PowerPoint tools (reading and writing Office files)
tools/word-editor.js, excel-editor.js, powerpoint-editor.js  each holds an editor and its read-only viewer
tools/_dev-core.js    logic for the Developer tools (encoders, regex, SQL, XML and HTML, semver, IP maths, cron and more)
tools/_dev-kit.js     screens for the Developer tools, built on the Text kit
tools/_api-kit.js     the API Tester's request engine: variables, auth, sending, scripts, cURL, code snippets, import and export
sw.js                 the service worker for offline use (generated by scripts/build-sw.mjs)
manifest.webmanifest  name and icons for "Add to Home Screen"
assets/js/support.js  the address for the Buy me a coffee link (empty hides it)
tools/_audio-kit.js   shared code for the audio tools: reading and writing WAV, decoding, effects, tempo and pitch, drawing and playing
tools/_video-kit.js   shared code for the video tools and recorders: opening videos, frames, making new files with the browser’s own recorder, GIFs, reading MP4 headers
tools/_pdf-scan.js    reads a PDF's insides for the Version, Fonts, Structure, Colour Space and Size tools
tools/_util-core.js   maths for the Utilities tools: units, number bases, fractions, primes, dates, time zones, money and the calculator parser
tools/_util-kit.js    screens for the Utilities tools: the calculator forms, Scientific Calculator, timers and World Clock
vendor/               bundled libraries and fonts, each with its licence
tests/                headless tests for every tool
docs/TOOL-GUIDE.md    how to write a tool
run.bat, scripts/     local servers, the icon build script and the service worker build script
```

## Add a tool

1. Add a line to `assets/js/registry.js` with the id, name, group, Lucide icon name and a one-line description.
2. Create `tools/<id>.js`. Most tools are a few dozen lines with `PW.simpleTool`; see `docs/TOOL-GUIDE.md` and the reference tools `tools/vignette.js` and `tools/image-crop.js`.
3. Add a one-line "how to use" to `assets/js/guide.js`, so the tool shows up properly in the tool guide on the About page.
4. If you used new icons, rebuild the icon file: `npm i lucide-static` somewhere, then `node scripts/build-icons.mjs <path to lucide-static/icons>`.
5. Run `node scripts/build-sw.mjs` so the new tool is stored for offline use.

## Tests

```
cd tests
npm install
node run-tools.cjs            # every tool
node run-tools.cjs vignette   # just one
```

The runner loads the real site in jsdom with a real canvas. For every tool it tries each option value, mounts the tool with a sample image, and runs the tool's own checks on the output (pixel values, file bytes, ZIP and PDF contents, GIF frames, and so on). Sample images and PDFs are in `tests/samples`; `tests/make-pdf-samples.py` rebuilds the PDFs (needs Python with reportlab and Pillow, and LibreOffice for `office.pdf`). WebP and AVIF encoding cannot be tested in Node, so those paths are covered only in real browsers.

## Browser support

Current Chrome, Edge, Firefox and Safari. PDF pages are drawn with pdf.js and PDFs are edited with pdf-lib. Password-locked PDFs can be read by PDF to Text and PDF to Images if you know the password, but the editing tools cannot change them. Page numbers and watermarks use the standard PDF fonts, which cover Latin letters only; a PDF that relies on fonts it does not embed is drawn with your system's fonts. Webcam Photo needs camera permission and a secure page (https or localhost, which run.bat gives you). AVIF export appears only in browsers that can encode it (Chrome and Edge at the time of writing); WebP export is not available in older Safari versions. The site hides formats your browser cannot save.

### Office files

- **Word:** opens .docx (not old .doc). Saving keeps the original file and rewrites only the body text, so headers, footers, page size, margins, styles, footnotes, equations and shapes stay as they were. Text, bold, italic, underline, strikethrough, colours, highlight, sizes, headings, lists, alignment, links, tables, pictures and page breaks survive the round trip. Comments are not shown and lose their place in the text when you save, and tracked changes are saved as accepted.
- **Excel:** opens .xlsx, .xlsm, .xls, .ods and .csv with the bundled SheetJS library. When you only change cells in an .xlsx, the edited cells are written straight into the original file, so fonts, colours, borders, charts, pictures and macros stay. Inserting or deleting rows, columns or sheets saves a fresh file with values, formulas, number formats, widths and merged cells, but without fonts, colours, borders or charts. About 50 common functions (SUM, AVERAGE, IF, VLOOKUP, SUMIF, ROUND, text and date functions) are worked out live; other formulas are kept and Excel works them out when the file is opened.
- **PowerPoint:** opens .pptx. Slides are drawn with their backgrounds, theme colours, shapes, text, bullets, pictures and tables; charts and SmartArt show as grey boxes but stay in the file. Editing changes text, adds text boxes and duplicates, reorders or deletes slides. Saving writes into the original file, so animations, transitions, notes and charts are kept. Edited text keeps the look of the words around it.
- **Documents like Word:** Word's shortcuts work (Ctrl+B/I/U, Ctrl+E/L/R/J, Ctrl+Alt+1/2/3 headings, Ctrl+Shift+N, Ctrl+Shift+L, Ctrl+M, Ctrl+K, Ctrl+Enter page break, Ctrl+]/[ and Ctrl+Shift+>/<, Ctrl+= and Ctrl+Shift+=, Ctrl+1/2/5 line spacing, Ctrl+Space, Ctrl+F, Ctrl+H, Ctrl+S, Ctrl+P; Tab moves between table cells and indents lists). Fonts, point sizes 8 to 72, subscript, superscript, line spacing, table rows and columns, find and replace with match case, and page size, orientation and margins are all saved into the .docx.
- **Spreadsheet like Excel:** click selects, double-click or typing edits, drag or Shift+arrows select a block, and the usual shortcuts work (F2, Enter, Tab, Escape, Ctrl+C/X/V with formulas that move their references, Ctrl+Z/Y, Ctrl+B/I/U, Ctrl+D/R, Ctrl+A, Ctrl+arrows, Home, Ctrl+Home/End, Ctrl+F/H, Ctrl+T, Ctrl+S, Ctrl+;, Alt+=). Bold, italic, underline, fill colour, alignment, Merge & Center, Unmerge and Format as table are saved into the original .xlsx. A summary table (pivot) goes on a new sheet with live SUMIF, COUNTIF or AVERAGEIF formulas; it is not an Excel PivotTable object. Newer functions (IFS, XLOOKUP, MAXIFS and others) are saved with the prefix Excel needs.
- **Slides like PowerPoint:** click text to type, click a shape or press Esc to select it, then drag to move, drag a handle to resize (Shift keeps its shape) or nudge with the arrow keys. Shortcuts: Ctrl+M new slide (Title and Content after a title slide), Ctrl+D duplicate, Delete, Ctrl+Up/Down to move a slide, Page Up/Down, Ctrl+C/X/V and Ctrl+D for objects (pictures keep their image when pasted onto another slide), Ctrl+Shift+] and [ for bring to front and send to back, Ctrl+B/I/U, Ctrl+E/L/R/J, Ctrl+] and [ for font size, Ctrl+Z/Y, Ctrl+S, F5 and Shift+F5 (N, P, B and W work in the show). Formatting from the keyboard applies to the whole box. Everything is saved into the .pptx.
- **App window:** the three editors (not the viewers) open full screen in a window with minimize, maximize and close, and a PocketNimbus taskbar with the three editors, a menu, the connection status, a full screen button and a clock. The tap that opens the editor switches to full screen, because browsers only allow it after a tap; if the browser says no, a tip offers a Full screen button. Close (or the back button) leaves full screen and goes back to the site, and asks first if there are unsaved changes. iPhone Safari has no full screen for web pages, so there the window fills the page under Safari's own bars. Checked by `node tests/office-window.cjs`.

### Audio and video

- **No big libraries:** the browser decodes and plays the files, so the site stays small and works offline. There is no ffmpeg; it would add about 30 MB, which is too much for a phone and for the offline copy.
- **Sound:** opens whatever the browser can play (MP3, WAV, M4A/AAC, OGG, FLAC; older Safari cannot open OGG or WebM sound) and saves WAV, because browsers can't write MP3 without an extra library. A whole file is held in memory while you work on it, so very long recordings (an hour or more) can be too much for a phone. On an iPhone, sound from a web page follows the ring and silent switch.
- **Making a new video** (Compressor, Trimmer, Converter, Resizer, Crop, Rotate, Speed, Mute) plays the part you picked through once while the browser's recorder writes the new file, so it takes about as long as the clip (less when you speed it up), and the tab must stay open and in front. Chrome, Edge and Firefox write WebM (newer Chrome also MP4); Safari writes MP4. The new file is re-encoded, so it is never a byte-for-byte copy. Videos the browser cannot play (HEVC in Chrome or Firefox on many computers, MKV or AVI) cannot be opened.
- **Recorders:** Voice and Webcam Recorder need microphone or camera permission and a secure page. Screen Recorder works on computers only; phones and tablets do not let web pages record the screen. Chrome and Edge can also record a tab's sound.

### API Tester

- **Where requests go:** straight from the browser to the API, with no server in between, so a page can only read the answer when the API allows calls from other sites (CORS, the `Access-Control-Allow-Origin` header). Many public APIs do; many private ones do not, and then the request fails with no details. The fixes are on the API's side (allow this site or `*`), testing your own API from localhost with CORS on, or running the request outside the browser with the copied cURL or code snippet. There is no proxy, because a proxy would see every request and token.
- **Browser rules:** a page cannot set User-Agent, Cookie, Host, Origin, Referer or Content-Length, cannot read Set-Cookie or headers the server does not expose, cannot send a body with GET or HEAD, and an https page cannot call plain http except localhost.
- **What it covers:** every HTTP method, query parameters kept in step with the address, headers, Bearer, Basic, API key, OAuth 2.0 (client credentials and password grants, or a pasted token) and AWS Signature v4 auth, raw (JSON, text, XML, HTML, JavaScript), URL-encoded, multipart (with files), file and GraphQL bodies, environments, collection and global variables with `{{name}}` and built-in random values, collections with folders and inherited auth and scripts, tabs, history, pre-request and test scripts in a Web Worker (with `api.test`, `api.expect`, `api.sendRequest` and a `pm` alias so scripts from exported collections run), a collection runner with iterations and CSV or JSON data files, code snippets in 13 languages, and import of cURL, v2.0 and v2.1 collection files, environment files, OpenAPI 3 and Swagger 2 (JSON), HAR and its own backups. Collections export as v2.1 collection files.
- **Not included:** Digest, NTLM and OAuth 1.0 auth, OAuth sign-ins that open the provider's own page, OpenAPI in YAML, and cookie management (the browser keeps cookies itself). Saved data stays in the browser's local storage on that device.

## Credits and licences

PocketNimbus's own code is released under the MIT licence (see `LICENSE`). Bundled third-party software and fonts keep their own licences, listed in `THIRD_PARTY.md`.
