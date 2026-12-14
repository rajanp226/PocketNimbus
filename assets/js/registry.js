/*!
 * Pixelwell tool list. Each entry's code lives in tools/<id>.js and is loaded on demand.
 * To add a tool: add an entry here, then create tools/<id>.js (see README).
 */
(function (PW) {
  'use strict';

  PW.CATEGORIES = [
    { id: 'optimize', name: 'Optimize & batch', short: 'Optimize', icon: 'package', tint: 'pine', blurb: 'Smaller files, the right size, many at once.' },
    { id: 'convert', name: 'Formats & PDF', short: 'Formats', icon: 'file-image', tint: 'plum', blurb: 'One-click conversions, SVG to PNG, and images in and out of PDFs.' },
    { id: 'office', name: 'Office documents', short: 'Office', icon: 'file-type', tint: 'sky', blurb: 'Open, read and edit Word, Excel and PowerPoint files, even offline.' },
    { id: 'pdf', name: 'PDF tools', short: 'PDF', icon: 'file-text', tint: 'persimmon', blurb: 'Merge, split, compress, number and tidy up PDFs, page by page.' },
    { id: 'edit', name: 'Edit & adjust', short: 'Edit', icon: 'sliders-horizontal', tint: 'persimmon', blurb: 'Crop, rotate, retouch and fine-tune.' },
    { id: 'adjust', name: 'Quick adjustments', short: 'Adjust', icon: 'contrast', tint: 'sky', blurb: 'One job each: grayscale, invert, hue, gamma and more.' },
    { id: 'effects', name: 'Effects & filters', short: 'Effects', icon: 'sparkles', tint: 'plum', blurb: 'Looks, textures and stylised treatments.' },
    { id: 'compose', name: 'Compose & layout', short: 'Compose', icon: 'layout-grid', tint: 'ochre', blurb: 'Join, split, frame and arrange images.' },
    { id: 'frames', name: 'Frames & mockups', short: 'Mockups', icon: 'app-window', tint: 'sky', blurb: 'Present screenshots beautifully.' },
    { id: 'web', name: 'Icons & web', short: 'Web', icon: 'globe', tint: 'pine', blurb: 'Favicons, app icons, sprites and data URIs.' },
    { id: 'cutout', name: 'Cutouts & backgrounds', short: 'Cutouts', icon: 'scissors', tint: 'persimmon', blurb: 'Remove backgrounds and lift out subjects.' },
    { id: 'text', name: 'Text & fun', short: 'Text', icon: 'type', tint: 'ochre', blurb: 'Captions, memes, watermarks and ASCII art.' },
    { id: 'privacy', name: 'Inspect & privacy', short: 'Privacy', icon: 'shield-check', tint: 'sky', blurb: 'See what a file reveals, and hide it.' },
    { id: 'generate', name: 'Generators', short: 'Generate', icon: 'wallpaper', tint: 'ochre', blurb: 'Backgrounds, gradients, patterns and textures from scratch.' },
    { id: 'media', name: 'Audio & video', short: 'Media', icon: 'clapperboard', tint: 'plum', blurb: 'Trim, convert and tune sound, turn videos into GIFs and frames, record your screen, voice or camera.' },
    { id: 'files', name: 'Files & archives', short: 'Files', icon: 'files', tint: 'pine', blurb: 'ZIP files, checksums, encryption, renaming and a look inside any file.' },
    { id: 'business', name: 'Business', short: 'Business', icon: 'chart-no-axes-column', tint: 'ochre', blurb: 'Invoices, receipts and quotes as PDFs, QR codes and barcodes, plus calculators for prices, pay, loans and ads.' },
    { id: 'social', name: 'Social media', short: 'Social', icon: 'share', tint: 'plum', blurb: 'Post images, thumbnails, banners and profile pictures at the right sizes, plus tools to count, split and tidy posts.' },
    { id: 'dev', name: 'Developer tools', short: 'Developer', icon: 'code', tint: 'sky', blurb: 'Test web APIs and work with requests.' },
  ];

  // id, name, category, icon, one-line description, extra search keywords
  const T = [
    // Convert & optimize
    ['image-compress', 'Image Compressor', 'optimize', 'file-down', 'Shrink file size with a live before-and-after preview.', 'reduce size smaller jpeg webp avif quality'],
    ['image-convert', 'Image Converter', 'optimize', 'repeat-2', 'Convert between PNG, JPG, WebP, AVIF and BMP, one file or many.', 'png to jpg jpg to png webp avif bmp format batch'],
    ['image-resize', 'Image Resizer', 'optimize', 'scaling', 'Resize by pixels, percent or preset, with the aspect ratio locked.', 'scale dimensions width height social sizes batch'],
    ['batch-images', 'Batch Processor', 'optimize', 'layers', 'Resize, convert, compress and rename many images into one ZIP.', 'bulk folder zip rename many'],
    ['images-to-pdf', 'Images to PDF', 'optimize', 'file-text', 'Combine images into one PDF with page size, margins and order.', 'pdf document scan combine'],
    ['gif-maker', 'GIF Maker', 'optimize', 'film', 'Turn a sequence of images into an animated GIF.', 'animation animated loop frames'],
    ['gif-frames', 'GIF Frame Extractor', 'optimize', 'images', 'Split an animated GIF into frames, as PNGs or a sprite strip.', 'extract frames gif split'],
    ['image-to-base64', 'Image to Base64', 'optimize', 'binary', 'Encode an image as a data URI, HTML, CSS or Markdown, and back.', 'data uri encode decode embed'],

    // Office documents
    ['word-editor', 'Word Editor', 'office', 'file-pen-line', 'Open, edit and save Word .docx files, or start a new one.', 'word docx doc document edit editor write microsoft office offline open'],
    ['excel-editor', 'Excel Editor', 'office', 'sheet', 'Open, edit and save spreadsheets: .xlsx, .xls, .ods and .csv.', 'excel xlsx xls xlsm ods csv spreadsheet sheet cells formulas edit editor microsoft office offline open'],
    ['powerpoint-editor', 'PowerPoint Editor', 'office', 'presentation', 'Open a .pptx deck, edit its text, reorder slides and save it.', 'powerpoint pptx ppt slides deck presentation edit editor microsoft office offline open'],
    ['word-viewer', 'Word Viewer', 'office', 'file-text', 'Read a Word .docx file with its headings, tables and pictures.', 'word docx document read view viewer open microsoft office offline'],
    ['excel-viewer', 'Excel Viewer', 'office', 'table', 'Look through a spreadsheet\'s sheets, values and formulas.', 'excel xlsx xls ods csv spreadsheet read view viewer open microsoft office offline'],
    ['powerpoint-viewer', 'PowerPoint Viewer', 'office', 'monitor-play', 'Flip through a .pptx deck or present it full screen.', 'powerpoint pptx slides deck presentation view viewer slideshow present open microsoft office offline'],

    // Edit & adjust
    ['photo-editor', 'Photo Editor', 'edit', 'wand-sparkles', 'Adjust, filter, crop, draw, annotate and layer, with full undo.', 'edit photo exposure contrast draw text shapes layers'],
    ['image-crop', 'Image Cropper', 'edit', 'crop', 'Crop with handles, aspect presets and exact pixel values.', 'cut trim aspect ratio square'],
    ['image-rotate', 'Rotate & Flip', 'edit', 'rotate-cw', 'Rotate, flip and straighten, with auto-fill or expand.', 'rotate flip mirror straighten level angle'],
    ['blur-image', 'Blur Image', 'edit', 'droplets', 'Soft blur, motion blur or a tilt-shift focus band.', 'blur gaussian soften tilt shift motion background'],
    ['sharpen-image', 'Sharpen Image', 'edit', 'focus', 'Bring back detail with a controllable unsharp mask.', 'sharpen crisp detail unsharp'],
    ['vignette', 'Vignette', 'edit', 'circle-dot', 'Darken or lighten the edges to draw the eye inward.', 'vignette edges fade focus'],
    ['film-grain', 'Film Grain', 'edit', 'sparkle', 'Add fine analog grain in mono or colour.', 'grain noise analog film texture'],

    // Effects & filters
    ['image-filters', 'Photo Filters', 'effects', 'aperture', 'Sixteen hand-tuned film looks with adjustable strength.', 'filter preset look noir warm matte vintage'],
    ['image-effects', 'Image Effects', 'effects', 'sparkles', 'Twenty-eight effects, from duotone and halftone to glitch, each with settings.', 'grayscale sepia invert posterize threshold solarize emboss glitch duotone halftone sketch edges'],
    ['duotone', 'Duotone', 'effects', 'blend', 'Map shadows and highlights to two colours.', 'duotone two tone color gradient map'],
    ['halftone', 'Halftone', 'effects', 'grip', 'Comic and print-style dot screens in mono or CMYK.', 'halftone dots comic print cmyk pop art'],
    ['photo-to-sketch', 'Photo to Sketch', 'effects', 'pencil', 'Turn a photo into pencil, charcoal or coloured-pencil art.', 'sketch pencil drawing charcoal'],
    ['edge-detection', 'Edge Detection', 'effects', 'scan-line', 'Find outlines with Sobel, Prewitt or Laplacian operators.', 'edges outline sobel line art'],
    ['pixel-art', 'Pixel Art Maker', 'effects', 'grid-3x3', 'Blocky pixel art with retro palettes and dithering.', 'pixelate 8-bit retro palette dither mosaic'],
    ['color-blindness', 'Colour Vision Simulator', 'effects', 'eye', 'See an image the way people with colour vision deficiencies do.', 'color blind protanopia deuteranopia tritanopia accessibility'],

    // Compose & layout
    ['image-combine', 'Image Combiner', 'compose', 'columns-2', 'Join images side by side, stacked or in a grid.', 'merge join combine collage side by side'],
    ['stitch-images', 'Screenshot Stitcher', 'compose', 'panels-top-left', 'Stitch screenshots into one long image, trimming overlaps.', 'stitch long screenshot scroll vertical horizontal'],
    ['image-split', 'Image Splitter', 'compose', 'grid-2x2', 'Cut an image into a grid of tiles or a carousel.', 'split slice tiles grid instagram carousel'],
    ['contact-sheet', 'Contact Sheet', 'compose', 'layout-grid', 'Lay out many images in a labelled grid.', 'contact sheet thumbnails proof grid'],
    ['sprite-sheet', 'Sprite Sheet Generator', 'compose', 'boxes', 'Pack icons or frames into one PNG, with CSS and JSON.', 'sprite atlas css json game'],
    ['image-compare', 'Image Compare', 'compose', 'git-compare', 'Compare two images with a slider, onion skin or difference view.', 'diff compare before after difference'],
    ['add-border', 'Border & Frame', 'compose', 'square', 'Add borders, padding, mats, shadows and polaroid frames.', 'border frame padding polaroid mat shadow'],
    ['rounded-corners', 'Rounded Corners', 'compose', 'square-dashed', 'Round the corners, or make a squircle, with transparency.', 'rounded corners radius squircle transparent'],
    ['circle-crop', 'Avatar Crop', 'compose', 'circle-user', 'Crop to a circle or shape for avatars, with a ring.', 'circle avatar profile picture round'],

    // Frames & mockups
    ['screenshot-studio', 'Screenshot Studio', 'frames', 'monitor', 'Backgrounds, padding, shadows, tilt, frames and annotations.', 'screenshot beautify background shadow annotate'],
    ['window-frame', 'Browser & Window Frame', 'frames', 'app-window', 'Wrap a screenshot in a browser, macOS or Windows window.', 'browser mockup mac window chrome safari'],
    ['device-mockup', 'Device Mockup', 'frames', 'smartphone', 'Place a screenshot on a phone, tablet or laptop.', 'phone laptop tablet device mockup'],

    // Icons & web
    ['favicon-generator', 'Favicon Generator', 'web', 'badge', 'favicon.ico, PNGs, Apple and PWA icons from an image or letter.', 'favicon ico apple touch manifest pwa letter emoji'],
    ['image-to-ico', 'Image to ICO', 'web', 'file-image', 'Make a multi-size Windows .ico file.', 'ico icon windows'],
    ['app-icon-generator', 'App Icon Generator', 'web', 'layout-dashboard', 'Every iOS and Android launcher size from one image.', 'app icon ios android mipmap adaptive'],
    ['placeholder-image', 'Placeholder Image', 'web', 'image-plus', 'Dummy images of any size in PNG, JPG, WebP or SVG.', 'placeholder dummy mock size'],
    ['image-palette', 'Palette Extractor', 'web', 'palette', 'Pull the main colours and export them as CSS, Tailwind or JSON.', 'color palette extract dominant css tailwind'],

    // Cutouts & backgrounds
    ['remove-background', 'Remove Solid Background', 'cutout', 'eraser', 'Make a plain or white background transparent.', 'remove background transparent white cutout'],
    ['green-screen', 'Green Screen Remover', 'cutout', 'clapperboard', 'Key out green or blue with spill suppression.', 'chroma key green screen blue'],
    ['signature-extractor', 'Signature Extractor', 'cutout', 'signature', 'Lift a signature off paper as a clean transparent PNG.', 'signature sign handwriting transparent'],

    // Text & fun
    ['meme-generator', 'Meme Maker', 'text', 'laugh', 'Classic top and bottom captions, plus extra text boxes.', 'meme caption impact funny'],
    ['add-text', 'Add Text', 'text', 'type', 'Styled text layers, or a caption bar above or below.', 'text caption title overlay font'],
    ['image-watermark', 'Watermark', 'text', 'stamp', 'Stamp text or a logo on one image or a whole batch.', 'watermark copyright logo stamp brand'],
    ['image-to-ascii', 'ASCII Art', 'text', 'square-terminal', 'Turn an image into plain, block or coloured text art.', 'ascii text art characters'],

    // Inspect & privacy
    ['image-metadata', 'Metadata Viewer', 'privacy', 'info', 'Read EXIF, GPS, camera, IPTC and XMP details.', 'exif metadata gps camera iptc xmp'],
    ['remove-metadata', 'Remove Metadata', 'privacy', 'shield-off', 'Strip EXIF and GPS without re-encoding the image.', 'remove exif strip gps location privacy'],
    ['blur-redact', 'Blur & Redact', 'privacy', 'eye-off', 'Blur, pixelate or black out faces, names and numbers.', 'redact blur pixelate censor hide privacy'],

    // ---- Added in the second round ----
    // Convert & optimize: batch tools
    ['image-optimizer', 'Image Optimizer', 'optimize', 'gauge', 'Smart one-click optimizing that picks the best format and quality.', 'optimize optimise smaller web auto best format'],
    ['batch-resize', 'Batch Resize', 'optimize', 'maximize-2', 'Resize a whole set of images at once into one ZIP.', 'bulk resize many scale zip'],
    ['batch-convert', 'Batch Convert', 'optimize', 'repeat', 'Convert many images to one format in one go.', 'bulk convert many format zip png jpg webp'],
    ['batch-compress', 'Batch Compress', 'optimize', 'file-archive', 'Compress many images with one quality setting.', 'bulk compress many smaller zip'],
    ['batch-rotate', 'Batch Rotate', 'optimize', 'rotate-3d', 'Rotate or flip a stack of images the same way.', 'bulk rotate flip many'],
    ['batch-crop', 'Batch Crop to Ratio', 'optimize', 'square-dashed', 'Crop many images to the same aspect ratio.', 'bulk crop ratio square 16:9 many'],
    ['image-transform', 'Rotate, Flip & Crop', 'optimize', 'square-stack', 'Rotate, flip and crop in one pass, for one image or many.', 'transform rotate flip crop batch'],

    // Format converters & PDF
    ['jpg-to-png', 'JPG to PNG', 'convert', 'file-image', 'Turn JPG photos into lossless PNG files.', 'jpeg jpg png convert'],
    ['png-to-jpg', 'PNG to JPG', 'convert', 'file-image', 'Turn PNGs into smaller JPGs, with a fill for transparency.', 'png jpg jpeg convert transparent background'],
    ['jpg-to-webp', 'JPG to WebP', 'convert', 'file-image', 'Make lighter WebP files from JPG photos.', 'jpg jpeg webp convert'],
    ['png-to-webp', 'PNG to WebP', 'convert', 'file-image', 'Make WebP files from PNGs, keeping transparency.', 'png webp convert transparent'],
    ['webp-to-jpg', 'WebP to JPG', 'convert', 'file-image', 'Open WebP files anywhere by turning them into JPGs.', 'webp jpg jpeg convert'],
    ['webp-to-png', 'WebP to PNG', 'convert', 'file-image', 'Turn WebP into PNG, keeping transparency.', 'webp png convert'],
    ['avif-to-jpg', 'AVIF to JPG', 'convert', 'file-image', 'Turn AVIF images into widely supported JPGs.', 'avif jpg jpeg convert'],
    ['avif-to-png', 'AVIF to PNG', 'convert', 'file-image', 'Turn AVIF images into lossless PNGs.', 'avif png convert'],
    ['bmp-to-png', 'BMP to PNG', 'convert', 'file-image', 'Shrink old BMP bitmaps into PNGs with no quality loss.', 'bmp bitmap png convert'],
    ['gif-to-png', 'GIF to PNG', 'convert', 'file-image', 'Save a GIF, or any of its frames, as PNG.', 'gif png convert frame'],
    ['svg-to-png', 'SVG to PNG', 'convert', 'code-xml', 'Render SVG at any size or scale as a crisp PNG.', 'svg vector png rasterize render'],
    ['pdf-to-images', 'PDF to Images', 'convert', 'file-scan', 'Turn each PDF page into a PNG or JPG.', 'pdf pages png jpg render convert'],
    ['pdf-images', 'Extract Images from PDF', 'convert', 'file-box', 'Pull out the pictures embedded in a PDF.', 'pdf extract images pictures embedded'],

    // PDF tools
    ['pdf-merge', 'Merge PDF', 'pdf', 'files', 'Join several PDFs into one, in the order you choose.', 'pdf merge combine join append documents'],
    ['pdf-split', 'Split PDF', 'pdf', 'scissors', 'Split a PDF by page ranges, every page or every few pages.', 'pdf split separate break pages ranges'],
    ['pdf-compress', 'Compress PDF', 'pdf', 'file-down', 'Make a PDF smaller by tidying it and shrinking its pictures.', 'pdf compress reduce size smaller shrink optimize'],
    ['pdf-rotate', 'Rotate PDF', 'pdf', 'rotate-cw', 'Turn all pages, or just some, by 90, 180 or 270 degrees.', 'pdf rotate turn pages landscape portrait'],
    ['pdf-delete-pages', 'Delete PDF Pages', 'pdf', 'trash-2', 'Remove the pages you do not need.', 'pdf delete remove pages'],
    ['pdf-reorder', 'Reorder PDF Pages', 'pdf', 'arrow-down-up', 'Drag pages into a new order, or reverse them.', 'pdf reorder rearrange sort move pages organize reverse'],
    ['pdf-extract-pages', 'Extract PDF Pages', 'pdf', 'file-output', 'Copy chosen pages into a new PDF, or one PDF per page.', 'pdf extract pages select save copy'],
    ['pdf-page-numbers', 'Add Page Numbers', 'pdf', 'hash', 'Number the pages, with the position, style and start you choose.', 'pdf page numbers numbering paginate footer'],
    ['pdf-watermark', 'Watermark PDF', 'pdf', 'stamp', 'Stamp text across pages: angle, opacity, size and tiling.', 'pdf watermark stamp draft confidential text'],
    ['pdf-to-text', 'PDF to Text', 'pdf', 'text', 'Pull out the text of a PDF, page by page, to copy or save.', 'pdf text extract copy txt words'],
    ['pdf-header-footer', 'Header and Footer', 'pdf', 'panel-top', 'Add a header and footer to PDF pages: titles, dates, file name or page numbers.', 'pdf header footer date title running head text'],
    ['pdf-remove-metadata', 'Remove PDF Metadata', 'pdf', 'eraser', 'See and remove the title, author, app and dates stored in a PDF.', 'pdf metadata properties author title privacy clean strip'],
    ['pdf-crop', 'Crop PDF', 'pdf', 'crop', 'Trim the edges of PDF pages by the amount you set, with a live preview.', 'pdf crop trim margins cut edges'],
    ['pdf-margins', 'Add PDF Margins', 'pdf', 'square-dashed', 'Add white space around PDF pages for binding, notes or printing.', 'pdf margins padding white space binding gutter'],
    ['pdf-resize', 'Resize PDF Pages', 'pdf', 'scaling', 'Change PDF pages to A4, Letter or another size and fit the content.', 'pdf resize page size a4 letter scale fit'],
    ['pdf-n-up', 'N-up PDF', 'pdf', 'layout-grid', 'Put 2, 4, 6, 8 or 9 PDF pages on each sheet to save paper.', 'pdf n-up pages per sheet 2-up 4-up handout print'],
    ['pdf-interleave', 'Interleave PDFs', 'pdf', 'combine', 'Mix two PDFs page by page, such as scanned fronts and backs.', 'pdf interleave alternate collate fronts backs double sided scan'],
    ['pdf-delete-blank', 'Delete Blank Pages', 'pdf', 'file-x', 'Find empty pages in a PDF and remove them in one go.', 'pdf blank empty pages remove scan clean'],
    ['pdf-flatten', 'Flatten PDF', 'pdf', 'layers', 'Turn filled-in form fields into plain page content so they cannot be changed.', 'pdf flatten form fields fillable lock annotations'],
    ['text-to-pdf', 'Text to PDF', 'pdf', 'file-type', 'Turn plain text or a .txt file into a tidy PDF with the page size and font you pick.', 'text txt to pdf convert document notes'],
    ['pdf-reverse', 'Reverse PDF', 'pdf', 'arrow-down-up', 'Put the pages in the opposite order, last page first.', 'reverse flip order backwards pages scan'],
    ['pdf-odd-even', 'Odd or Even Pages', 'pdf', 'list-ordered', 'Keep only the odd or only the even pages, for printing two-sided by hand.', 'odd even pages duplex print double sided'],
    ['pdf-duplicate-pages', 'Duplicate PDF Pages', 'pdf', 'copy', 'Repeat pages: each one twice in a row, or the whole set again.', 'duplicate repeat copy pages twice'],
    ['pdf-bates', 'Bates Numbering', 'pdf', 'hash', 'Stamp a running label like CASE-000123 on every page.', 'bates numbering legal label stamp sequence discovery'],
    ['pdf-word-count', 'PDF Word Counter', 'pdf', 'whole-word', 'Count the words, characters and lines in a PDF, page by page.', 'word count counter characters statistics length reading time'],
    ['pdf-info', 'PDF Info', 'pdf', 'info', 'See everything about a PDF: version, page sizes, fonts, images, attachments, links and metadata.', 'info inspector structure version fonts page size dimensions attachments analyze'],
    ['pdf-booklet', 'PDF Booklet', 'pdf', 'book-open', 'Arrange pages so a printed, folded stack reads as a booklet.', 'booklet imposition saddle stitch fold print zine'],
    ['markdown-to-pdf', 'Markdown to PDF', 'pdf', 'file-code', 'Turn Markdown with headings, lists, bold, links and code into a clean PDF.', 'markdown md to pdf convert readme document'],
    ['pdf-redact', 'Redact PDF', 'pdf', 'eye-off', 'Black out parts of pages for good. The pages become pictures so nothing hidden is left.', 'redact black out hide censor remove sensitive privacy'],
    ['pdf-sign', 'Sign PDF', 'pdf', 'signature', 'Draw, type or upload your signature and place it on a page.', 'sign signature esign initials fill'],
    ['pdf-protect', 'Protect PDF', 'pdf', 'lock', 'Add a password that is needed to open the PDF, with optional limits on printing and copying.', 'password protect encrypt lock secure aes'],
    ['pdf-unlock', 'Unlock PDF', 'pdf', 'lock-open', 'Take the password and limits off a PDF you can open.', 'unlock remove password decrypt unprotect restrictions'],
    ['pdf-restrict', 'Restrict PDF', 'pdf', 'shield', 'Stop printing, copying or changes, while anyone can still open it.', 'restrict permissions no print no copy owner password'],
    ['pdf-change-password', 'Change PDF Password', 'pdf', 'key-round', 'Swap the password of a locked PDF for a new one.', 'change password new password update lock'],
    ['pdf-compare', 'Compare PDFs', 'pdf', 'file-diff', 'See what changed between two versions of a PDF: text, pages and details.', 'compare diff difference versions changes'],
    ['pdf-annotate', 'Annotate PDF', 'pdf', 'message-square-plus', 'Add notes, highlights, boxes and arrows to pages.', 'annotate comment note highlight markup draw arrow'],
    ['html-to-pdf', 'HTML to PDF', 'pdf', 'code', 'Turn HTML into a clean, paged PDF with real text.', 'html web page to pdf convert'],
    ['pdf-to-html', 'PDF to HTML', 'pdf', 'file-code-2', 'Turn the text of a PDF into a simple web page.', 'pdf to html web page convert text'],
    ['pdf-to-markdown', 'PDF to Markdown', 'pdf', 'file-text', 'Turn the text of a PDF into a Markdown file with headings, lists and links.', 'pdf to markdown md convert text headings notes'],
    ['pdf-to-excel', 'PDF to Excel', 'pdf', 'layout-dashboard', 'Turn the tables in a PDF into an Excel spreadsheet, with numbers you can add up.', 'pdf to excel xlsx spreadsheet table csv convert extract data sheet'],
    ['pdf-attachments', 'PDF Attachments', 'pdf', 'paperclip', 'See and save the files tucked inside a PDF.', 'attachments embedded files extract portfolio'],
    ['pdf-presentation', 'PDF Presentation', 'pdf', 'presentation', 'Show a PDF as full-screen slides, with a timer and keyboard controls.', 'presentation slides slideshow present fullscreen'],
    ['pdf-to-jpg', 'PDF to JPG', 'pdf', 'file-image', 'Save PDF pages as JPG pictures, at the sharpness you pick.', 'pdf to jpg jpeg image picture convert pages photo'],
    ['pdf-to-png', 'PDF to PNG', 'pdf', 'image', 'Save PDF pages as crisp PNG pictures, with a see-through background if you like.', 'pdf to png image picture convert pages lossless transparent'],
    ['pdf-to-webp', 'PDF to WebP', 'pdf', 'images', 'Save PDF pages as small WebP pictures for the web.', 'pdf to webp image picture convert pages web small'],
    ['pdf-viewer', 'PDF Viewer', 'pdf', 'book-open', 'Read a PDF in your browser, with zoom, search and bookmarks.', 'pdf viewer reader open read view zoom search find bookmarks'],
    ['pdf-organize', 'Organize PDF', 'pdf', 'layout-grid', 'Reorder, turn, remove, duplicate and add pages in one place.', 'organize organizer arrange pages manage sort insert blank duplicate rotate delete combine'],
    ['pdf-add-date', 'Add Date to PDF', 'pdf', 'calendar', 'Stamp today\'s date, or any date, on PDF pages, as text or a boxed stamp.', 'date stamp received signed time day timestamp'],
    ['pdf-screenshot', 'PDF Screenshot', 'pdf', 'camera', 'Save a sharp picture of a page, or of just the part you mark.', 'screenshot snapshot capture snip crop area picture high resolution page image'],
    ['pdf-page-counter', 'PDF Page Counter', 'pdf', 'files', 'Count the pages in one PDF or a whole pile, with the total.', 'page count counter how many pages total batch files print quote'],
    ['pdf-page-sizes', 'PDF Page Sizes', 'pdf', 'ruler', 'See the width, height and paper size of every page, with odd sizes grouped.', 'page size dimensions width height a4 letter paper analyzer measure'],
    ['pdf-version', 'PDF Version', 'pdf', 'file-code-2', 'See which PDF version a file is, what made it and whether any reader can open it.', 'pdf version 1.4 1.7 2.0 pdf/a pdf/x producer creator compatibility linearized'],
    ['pdf-fonts', 'PDF Fonts', 'pdf', 'type', 'List every font in a PDF and see which ones are built into the file.', 'pdf fonts embedded subset missing typeface print check font list'],
    ['pdf-structure', 'PDF Structure', 'pdf', 'layers', 'See how a PDF is built: pages, bookmarks, fields, notes and objects.', 'pdf structure objects tree outline bookmarks annotations tags json'],
    ['pdf-colour-space', 'PDF Colour Space', 'pdf', 'droplets', 'Check a PDF for print: RGB or CMYK colour, pictures and output intent.', 'pdf color colour space cmyk rgb print ready preflight spot output intent'],
    ['pdf-size-analyzer', 'PDF Size Analyzer', 'pdf', 'file-box', 'See what makes a PDF big: pictures, fonts or pages, with tips to shrink it.', 'pdf size analyzer file size why big heavy images fonts reduce'],
    ['pdf-studio', 'PDF Studio', 'pdf', 'layout-dashboard', 'Open a PDF once, see its pages and facts, then send it to any PDF tool.', 'pdf studio workspace all in one hub dashboard open overview'],
    ['powerpoint-to-pdf', 'PowerPoint to PDF', 'pdf', 'presentation', 'Turn a .pptx slide deck into a PDF, one page per slide.', 'pptx ppt powerpoint slides deck keynote presentation to pdf convert'],
    ['pdf-editor', 'PDF Editor', 'pdf', 'pen-tool', 'Write on a PDF: add text, a signature, ticks, crosses, white boxes and highlights.', 'pdf editor edit write add text fill form tick check cross whiteout highlight sign type'],
    ['word-to-pdf', 'Word to PDF', 'pdf', 'file-type', 'Turn a Word .docx file into a clean PDF with real text, right in your browser.', 'word docx doc to pdf convert document microsoft office'],

    // Quick adjustments
    ['grayscale-image', 'Grayscale', 'adjust', 'droplet', 'Turn colour into black and white, your way.', 'grayscale greyscale black white monochrome'],
    ['sepia-filter', 'Sepia', 'adjust', 'sunset', 'Warm, faded old-photo tones.', 'sepia vintage old brown'],
    ['invert-image', 'Invert Colours', 'adjust', 'sun-moon', 'Make a negative of any image.', 'invert negative reverse colours'],
    ['posterize-image', 'Posterize', 'adjust', 'swatch-book', 'Reduce to a few flat tones per channel.', 'posterize levels poster flat'],
    ['threshold-image', 'Threshold', 'adjust', 'contrast', 'Pure black and white at a cut-off you choose.', 'threshold black white binary bitmap scan'],
    ['emboss-image', 'Emboss', 'adjust', 'mountain', 'A raised, stamped relief look.', 'emboss relief stamp 3d'],
    ['colorize-image', 'Colorize', 'adjust', 'paint-bucket', 'Tint an image with one colour.', 'colorize colourise tint monotone'],
    ['gamma-correction', 'Gamma Correction', 'adjust', 'sun', 'Lift or deepen the midtones.', 'gamma midtones brightness curve'],
    ['hue-shift', 'Hue Shift', 'adjust', 'rainbow', 'Rotate every colour around the wheel.', 'hue shift rotate colours'],
    ['solarize-image', 'Solarize', 'adjust', 'sun-medium', 'The darkroom effect that flips the highlights.', 'solarize solarise darkroom'],
    ['image-pixelate', 'Pixelate', 'adjust', 'grid-3x3', 'Big square pixels over the whole image.', 'pixelate mosaic blocks censor'],
    ['image-flip', 'Flip Image', 'adjust', 'flip-horizontal-2', 'Mirror left to right or top to bottom.', 'flip mirror horizontal vertical'],

    // Generators
    ['background-generator', 'Background Generator', 'generate', 'wallpaper', 'Gradient and blob wallpapers at any size.', 'background wallpaper gradient generator'],
    ['mesh-gradient-generator', 'Mesh Gradient', 'generate', 'blend', 'Soft, flowing multi-colour gradients.', 'mesh gradient aurora blur generator'],
    ['pattern-generator', 'Pattern Generator', 'generate', 'shapes', 'Seamless dots, stripes, grids and more.', 'pattern seamless tile generator'],
    ['noise-texture-generator', 'Noise Texture', 'generate', 'waves', 'Grain, static and cloudy noise textures.', 'noise texture grain perlin generator'],
    ['css-pattern-generator', 'CSS Pattern Maker', 'generate', 'brackets', 'Pure CSS background patterns to copy.', 'css pattern background code'],

    // Frames & mockups (dedicated pages)
    ['macos-window-frame', 'Mac Window Frame', 'frames', 'app-window-mac', 'A Mac-style window around any screenshot.', 'mac macos window traffic lights screenshot'],
    ['windows-window-frame', 'Windows-Style Frame', 'frames', 'monitor', 'A Windows-style title bar around a screenshot.', 'windows window title bar screenshot'],
    ['browser-mockup', 'Browser Mockup', 'frames', 'globe', 'Put a screenshot in a browser window with an address bar.', 'browser mockup url address bar website'],
    ['phone-mockup', 'Phone Mockup', 'frames', 'smartphone', 'Show a screenshot on a phone.', 'phone mobile mockup iphone android'],
    ['laptop-mockup', 'Laptop Mockup', 'frames', 'laptop', 'Show a screenshot on a laptop screen.', 'laptop macbook mockup notebook'],

    // Compose
    ['screenshot-stitch-horizontal', 'Side-by-Side Stitcher', 'compose', 'columns-3', 'Join screenshots left to right, with overlap removed.', 'stitch horizontal side by side panorama'],

    // Icons & web
    ['text-favicon', 'Text Favicon', 'web', 'letter-text', 'Make a favicon from letters or an emoji.', 'favicon text letter emoji icon'],
    ['color-extractor', 'Colour Picker', 'web', 'pipette', 'Pick exact colours from any point of an image.', 'color picker eyedropper hex rgb extract'],

    // Cutouts
    ['remove-white-background', 'Remove White Background', 'cutout', 'eraser', 'Make white areas transparent, cleanly.', 'remove white background transparent logo'],

    // Text
    ['add-caption', 'Add Caption', 'text', 'captions', 'A clean caption above, below or on the image.', 'caption text title subtitle'],

    // Inspect
    ['image-dimensions', 'Image Dimensions', 'privacy', 'ruler', 'Width, height, ratio and size for any number of images.', 'dimensions size width height resolution ratio'],
    ['image-viewer', 'Image Viewer', 'privacy', 'scan-eye', 'Look closely: zoom, pan, pixel grid and colour readout.', 'viewer zoom inspect pixel'],

    // Effects
    ['color-blindness-simulator', 'Colour Vision Grid', 'effects', 'eye', 'See an image through eight types of colour vision at once.', 'color blindness simulator protanopia deuteranopia tritanopia grid'],

    // Edit
    ['webcam-photo', 'Webcam Photo', 'edit', 'webcam', 'Take a photo with your camera, with timer and filters.', 'webcam camera selfie photo capture'],

    // Audio & video
    ['audio-trimmer', 'Audio Trimmer', 'media', 'scissors', 'Keep one part of a sound file, or cut it out, with fades.', 'audio trim cut mp3 wav clip ringtone shorten crop sound'],
    ['audio-converter', 'Audio Converter', 'media', 'repeat-2', 'Turn MP3, M4A, OGG or FLAC into WAV, with the rate and channels you need.', 'audio convert mp3 to wav m4a ogg flac sample rate format'],
    ['extract-audio', 'Extract Audio', 'media', 'audio-lines', 'Take the sound out of a video and save it as WAV.', 'extract audio from video mp4 to wav sound track rip'],
    ['audio-speed', 'Audio Speed', 'media', 'gauge', 'Play a sound faster or slower, pitch moving with it.', 'audio speed up slow down playback rate faster slower'],
    ['audio-tempo', 'Audio Tempo', 'media', 'timer', 'Change the tempo and keep the pitch.', 'audio tempo time stretch slow down keep pitch practice bpm'],
    ['audio-pitch', 'Audio Pitch Shift', 'media', 'music', 'Raise or lower the pitch by semitones, same length.', 'audio pitch shift key transpose semitone higher lower voice'],
    ['audio-volume', 'Audio Volume', 'media', 'volume-2', 'Make a sound louder or quieter without clipping.', 'audio volume louder quieter gain boost amplify decibel'],
    ['audio-fade', 'Audio Fade', 'media', 'trending-up', 'Fade a sound in at the start and out at the end.', 'audio fade in fade out smooth start end'],
    ['normalize-audio', 'Normalize Audio', 'media', 'chart-no-axes-column', 'Bring a sound to a set peak or average level.', 'normalize audio loudness level peak rms podcast'],
    ['reverse-audio', 'Reverse Audio', 'media', 'rewind', 'Play a sound backwards and save it.', 'reverse audio backwards backward sound'],
    ['stereo-to-mono', 'Stereo to Mono', 'media', 'merge', 'Mix both sides into one, or keep only left or right.', 'stereo to mono channels left right mix downmix'],
    ['remove-silence', 'Remove Silence', 'media', 'volume-x', 'Take the quiet gaps out of a recording.', 'remove silence trim pauses gaps quiet podcast voice'],
    ['audio-joiner', 'Audio Joiner', 'media', 'combine', 'Join sound files into one, with gaps or crossfades.', 'audio join merge combine concatenate mp3 wav crossfade'],
    ['audio-waveform', 'Audio Waveform', 'media', 'audio-waveform', 'Turn a sound into a waveform picture, PNG or SVG.', 'audio waveform image picture png svg podcast visual'],
    ['audio-inspector', 'Audio Inspector', 'media', 'scan-search', 'Length, rate, channels, levels, clipping and pitch of a sound.', 'audio info inspector details sample rate bitrate peak level clipping'],
    ['audio-spectrogram', 'Audio Spectrogram', 'media', 'chart-spline', 'See which frequencies sound when, and save it as PNG.', 'audio spectrogram spectrum frequency fft analyzer'],
    ['tone-generator', 'Tone Generator', 'media', 'audio-waveform', 'Play or save a tone from 20 Hz to 20 kHz.', 'tone generator frequency sine square hz test sound beep'],
    ['noise-generator', 'Noise Generator', 'media', 'waves', 'White, pink and brown noise to play or save.', 'noise generator white pink brown sleep focus static'],
    ['frequency-sweep', 'Frequency Sweep', 'media', 'chart-spline', 'A tone that glides from low to high to test speakers.', 'frequency sweep chirp speaker test hearing range'],
    ['dtmf-generator', 'DTMF Generator', 'media', 'phone', 'The tones of a phone keypad, for any digits.', 'dtmf phone keypad tones dial touch tone'],
    ['binaural-beats', 'Binaural Beats', 'media', 'headphones', 'A slightly different tone in each ear, for headphones.', 'binaural beats alpha theta delta focus relax headphones'],
    ['metronome', 'Metronome', 'media', 'timer', 'A steady click with accents, tap tempo and a click track.', 'metronome bpm tempo click beat tap practice'],
    ['video-to-gif', 'Video to GIF', 'media', 'image-play', 'Turn part of a video into an animated GIF.', 'video to gif mp4 mov webm animated clip convert'],
    ['video-compress', 'Video Compressor', 'media', 'file-video', 'Make a video file smaller to send or share.', 'compress video smaller reduce size mp4 webm shrink'],
    ['video-trim', 'Video Trimmer', 'media', 'scissors', 'Keep just the part of a video you want.', 'trim cut video clip start end shorten'],
    ['video-frames', 'Video Frames', 'media', 'images', 'Save still pictures from a video, one or many.', 'video frames extract stills screenshot jpg png zip'],
    ['mute-video', 'Mute Video', 'media', 'volume-x', 'Take the sound out of a video.', 'mute video remove audio sound silent'],
    ['video-converter', 'Video Converter', 'media', 'file-video', 'Turn a video into MP4 or WebM.', 'convert video mp4 webm mov format'],
    ['video-resize', 'Video Resizer', 'media', 'scaling', 'Change a video’s width and height.', 'resize video scale 1080p 720p 480p dimensions'],
    ['video-inspector', 'Video Inspector', 'media', 'scan-search', 'Length, frame rate, codecs, sound and more about a video file.', 'video info metadata codec fps bitrate resolution inspector'],
    ['video-thumbnails', 'Video Thumbnails', 'media', 'layout-grid', 'A sheet of evenly spaced frames with their times.', 'video thumbnails contact sheet preview grid storyboard'],
    ['video-crop', 'Crop Video', 'media', 'crop', 'Cut the edges off a video, for example to make it square.', 'crop video square vertical 9:16 1:1 reels'],
    ['video-rotate', 'Rotate Video', 'media', 'rotate-cw', 'Turn a video a quarter or half turn, or flip it.', 'rotate video turn flip sideways portrait landscape'],
    ['video-speed', 'Video Speed', 'media', 'gauge', 'Speed a video up or slow it down.', 'video speed fast slow motion timelapse playback rate'],
    ['screen-recorder', 'Screen Recorder', 'media', 'monitor', 'Record your screen, a window or a tab, with sound.', 'screen recorder capture record screencast tab window'],
    ['voice-recorder', 'Voice Recorder', 'media', 'mic', 'Record from your microphone and save it.', 'voice recorder microphone record audio memo dictation'],
    ['webcam-recorder', 'Webcam Recorder', 'media', 'video', 'Record video from your camera with sound.', 'webcam recorder camera video record selfie'],

    // Files & archives
    ['zip-extract', 'ZIP Extractor', 'files', 'folder-down', 'Open a ZIP, TAR or GZ file and save what is inside.', 'zip unzip extract unpack archive tar gz tgz decompress open'],
    ['zip-create', 'ZIP Creator', 'files', 'file-archive', 'Pack files, or a whole folder, into one ZIP.', 'zip create compress pack archive folder bundle make zip'],
    ['zip-browser', 'ZIP Browser', 'files', 'folder', 'Look through a ZIP’s folders, preview files and take out just the ones you need.', 'zip browse view explore archive list preview folder tree select'],
    ['file-encrypt', 'Encrypt File', 'files', 'lock', 'Lock any file with a passphrase (AES-256).', 'encrypt file password passphrase aes 256 gcm lock secure protect private'],
    ['file-decrypt', 'Decrypt File', 'files', 'lock-open', 'Open a file locked with Encrypt File, using its passphrase.', 'decrypt file password passphrase aes unlock open encrypted pnenc'],
    ['file-hash', 'File Hash', 'files', 'hash', 'MD5, SHA-1, SHA-256, SHA-512 and CRC32 checksums, and check a download.', 'hash checksum md5 sha1 sha256 sha512 crc32 verify integrity digest'],
    ['hex-viewer', 'Hex Viewer', 'files', 'binary', 'See a file’s raw bytes in hex and text, page by page, with search.', 'hex viewer binary bytes dump inspect offset search editor'],
    ['file-inspector', 'File Inspector', 'files', 'scan-search', 'Size, real type, first bytes, text or binary, and a SHA-256 for one file.', 'file info inspector details magic bytes mime type size sha256 encoding entropy'],
    ['file-type-detector', 'File Type Detector', 'files', 'file-scan', 'Find out what a file really is, and fix a wrong extension.', 'file type detector identify format magic bytes extension wrong unknown mime what is this file'],
    ['file-compare', 'File Compare', 'files', 'git-compare', 'Check whether files are exactly the same, and where they differ.', 'compare files identical same difference diff binary byte checksum'],
    ['duplicate-files', 'Duplicate Finder', 'files', 'copy', 'Find files that are exact copies of each other.', 'duplicate files finder copies same identical dedupe clean up'],
    ['batch-rename', 'Batch Rename', 'files', 'text-cursor-input', 'Rename many files at once with numbers, find and replace and more.', 'batch rename bulk files names numbering sequence find replace prefix suffix'],
    ['file-size-analyzer', 'File Size Analyzer', 'files', 'scale', 'Exact sizes, what takes the most space, and how much zipping would save.', 'file size analyzer bytes kb mb kib mib space largest breakdown storage compress'],
    ['folder-inspector', 'Folder Inspector', 'files', 'files', 'List a folder’s files with sizes, real types and checksums.', 'folder inspector directory list files sizes types sha256 inventory manifest'],
    ['mime-lookup', 'MIME Type Lookup', 'files', 'search', 'Look up MIME types and extensions, HTTP status codes and headers.', 'mime type lookup content type extension http status codes headers reference'],

    // Business
    ['invoice-generator', 'Invoice Generator', 'business', 'file-text', 'Make a clean PDF invoice with tax, discounts and what is still owed.', 'invoice generator bill client pdf tax gst hst vat freelance billing template'],
    ['receipt-generator', 'Receipt Generator', 'business', 'scroll', 'Make a PDF receipt for a payment you received.', 'receipt generator payment proof paid pdf template'],
    ['quote-generator', 'Quote Generator', 'business', 'quote', 'Make an itemised PDF quote or estimate.', 'quote estimate quotation generator pdf price proposal'],
    ['purchase-order', 'Purchase Order', 'business', 'package', 'Make a PDF purchase order with vendor and delivery details.', 'purchase order po generator vendor supplier pdf'],
    ['proforma-invoice', 'Proforma Invoice', 'business', 'file-output', 'Make a PDF proforma invoice to send before goods ship.', 'proforma invoice pro forma export shipping pdf'],
    ['bill-generator', 'Bill Generator', 'business', 'file-spreadsheet', 'Make a simple PDF bill with rates and tax.', 'bill generator rate tax pdf customer'],
    ['expense-report', 'Expense Report', 'business', 'file-minus', 'List expenses by date and category, and get a PDF to submit.', 'expense report reimbursement claim receipts travel pdf'],
    ['packing-slip', 'Packing Slip', 'business', 'box', 'Make a PDF packing slip listing what is in a parcel.', 'packing slip shipping list order parcel pdf'],
    ['credit-note', 'Credit Note', 'business', 'file-x', 'Make a PDF credit note for a refund or a correction.', 'credit note memo refund return pdf'],
    ['profit-margin', 'Profit Margin', 'business', 'percent', 'Profit, margin and markup from a cost and a price.', 'profit margin calculator gross markup price cost'],
    ['markup-calculator', 'Markup Calculator', 'business', 'tag', 'Selling price, profit and margin from a cost and a markup.', 'markup calculator price cost margin retail'],
    ['break-even-calculator', 'Break-even Calculator', 'business', 'scale', 'How many sales cover your fixed costs.', 'break even calculator units fixed variable cost'],
    ['roi-calculator', 'ROI Calculator', 'business', 'trending-up', 'Return on investment, net gain and how many times your money grew.', 'roi return on investment calculator gain annualised'],
    ['roas-calculator', 'ROAS Calculator', 'business', 'target', 'Return on ad spend, cost per conversion and revenue after ads.', 'roas return on ad spend calculator ads cpa marketing'],
    ['vat-calculator', 'Sales Tax Calculator', 'business', 'sigma', 'Add tax to a price, or take it out of a total. VAT, GST, HST.', 'vat gst hst sales tax calculator add remove inclusive'],
    ['salary-calculator', 'Salary Calculator', 'business', 'calendar', 'Turn pay per year, month, week or hour into all the others.', 'salary calculator hourly annual monthly weekly wage pay'],
    ['freelance-rate-calculator', 'Freelance Rate', 'business', 'timer', 'The hourly and day rate you need to earn what you want.', 'freelance rate calculator hourly day consultant contractor'],
    ['mortgage-calculator', 'Mortgage Calculator', 'business', 'map', 'Monthly payment and total interest on a home loan.', 'mortgage calculator home loan monthly payment interest amortization'],
    ['revenue-calculator', 'Revenue Calculator', 'business', 'chart-no-axes-column', 'Revenue, total cost and gross profit from units and prices.', 'revenue calculator sales gross profit units'],
    ['commission-calculator', 'Commission Calculator', 'business', 'percent', 'Commission per sale and in total, with base pay.', 'commission calculator sales payout rate'],
    ['invoice-hours', 'Invoice Hours', 'business', 'timer', 'Turn hours and minutes worked into an amount to bill.', 'invoice hours billable time rate calculator timesheet'],
    ['conversion-rate-calculator', 'Conversion Rate', 'business', 'gauge', 'Conversion rate and cost per conversion for a campaign.', 'conversion rate calculator cpa cost per acquisition campaign'],
    ['ctr-calculator', 'CTR Calculator', 'business', 'mouse-pointer-2', 'Click-through rate, cost per click and cost per 1,000 views.', 'ctr click through rate calculator ads cpc cpm'],
    ['cpm-calculator', 'CPM Calculator', 'business', 'monitor', 'Cost per 1,000 impressions for an ad campaign.', 'cpm cost per mille thousand impressions calculator ads'],
    ['cpc-calculator', 'CPC Calculator', 'business', 'mouse', 'Average cost per click for an ad campaign.', 'cpc cost per click calculator ads ppc'],
    ['interest-calculator', 'Interest Calculator', 'business', 'chart-spline', 'Simple and compound interest side by side.', 'simple compound interest calculator savings growth'],
    ['amount-in-words', 'Amount in Words', 'business', 'pen', 'Write a number out in words, for cheques and contracts.', 'amount in words number to words cheque check writer'],
    ['utm-builder', 'UTM Builder', 'business', 'link', 'Add campaign tracking tags to a link.', 'utm builder campaign url tracking google analytics source medium'],
    ['qr-generator', 'QR Generator', 'business', 'scan', 'QR codes for links, text, Wi-Fi, email, phone numbers and contacts.', 'qr code generator link url wifi email phone sms text scan png svg'],
    ['vcard-qr', 'vCard QR', 'business', 'circle-user', 'A QR code that saves your contact details to a phone.', 'vcard qr contact card business card phone save scan'],
    ['barcode-generator', 'Barcode Generator', 'business', 'scan-line', 'Code 128, EAN-13 and UPC-A barcodes as SVG or PNG.', 'barcode generator code 128 ean 13 upc a label sku product svg png'],
    // Social media
    ['social-character-counter', 'Social Character Counter', 'social', 'whole-word', 'Check a post against the limits on X, Threads, Instagram, LinkedIn and more.', 'character count counter limit twitter x tweet threads bluesky instagram linkedin tiktok youtube length words'],
    ['thread-splitter', 'Thread Splitter', 'social', 'list-ordered', 'Split a long draft into numbered posts that each fit.', 'thread splitter tweetstorm twitter x threads bluesky mastodon long post split numbered'],
    ['caption-formatter', 'Caption Formatter', 'social', 'captions', 'Tidy a caption and gather its hashtags at the end.', 'caption formatter instagram tidy clean hashtags spacing format post'],
    ['line-break-formatter', 'Line Break Formatter', 'social', 'align-left', 'Keep the blank lines in a caption when Instagram would remove them.', 'line break formatter instagram spacing blank lines invisible character caption paragraphs'],
    ['hashtag-formatter', 'Hashtag Formatter', 'social', 'hash', 'Turn a list of words into clean, unique hashtags.', 'hashtag formatter generator list dedupe lowercase instagram tiktok tags'],
    ['url-cleaner', 'Link Cleaner', 'social', 'link', 'Remove tracking tags from links before you share them.', 'url cleaner link clean remove tracking utm fbclid gclid si share privacy'],
    ['extract-hashtags', 'Extract Hashtags', 'social', 'hash', 'Pull every unique hashtag out of posts or captions.', 'extract hashtags find list pull unique tags posts captions'],
    ['extract-mentions', 'Extract Mentions', 'social', 'circle-user', 'Pull every unique @handle out of posts or comments.', 'extract mentions handles usernames at find list unique'],
    ['fancy-text', 'Fancy Text', 'social', 'sparkles', 'Bold, italic, cursive, bubble, strikethrough and more Unicode styles to copy.', 'fancy text generator bold italic cursive script bubble circled small caps strikethrough underline font unicode instagram bio'],
    ['upside-down-text', 'Upside Down Text', 'social', 'flip-vertical-2', 'Flip text upside down or mirror it.', 'upside down text flip reverse mirror backwards unicode'],
    ['social-image-maker', 'Social Image Maker', 'social', 'image', 'Make a post image for any site, with a headline on colours or your photo.', 'social media image maker post graphic headline photo gradient instagram facebook pinterest threads tiktok'],
    ['og-image-maker', 'OG Image Maker', 'social', 'panel-top', 'Make the 1200 × 630 picture that shows when your link is shared.', 'og image open graph link preview social card meta twitter card 1200x630'],
    ['youtube-thumbnail', 'YouTube Thumbnail Maker', 'social', 'monitor-play', 'Make a bold 1280 × 720 thumbnail with outlined text.', 'youtube thumbnail maker video cover 1280x720 clickbait text outline'],
    ['social-image-resizer', 'Social Image Resizer', 'social', 'scaling', 'Fit photos to Instagram, X, LinkedIn, YouTube and more sizes at once.', 'social media image resizer resize crop instagram story x linkedin youtube sizes batch zip blur fill'],
    ['instagram-post', 'Instagram Post Maker', 'social', 'square', 'Make a square or portrait Instagram post with a headline.', 'instagram post image maker square portrait 1080x1080 1080x1350 carousel quote'],
    ['instagram-story', 'Instagram Story Maker', 'social', 'smartphone', 'Make a 1080 × 1920 story or reel cover, with safe-area guides.', 'instagram story image maker reel cover tiktok 1080x1920 vertical'],
    ['x-post-image', 'X Post Image Maker', 'social', 'image-play', 'Make a 1600 × 900 picture card for a post on X.', 'x twitter post image card maker 1600x900 tweet graphic'],
    ['x-header', 'X Header Maker', 'social', 'panel-top', 'Make a 1500 × 500 header for your X profile.', 'x twitter header banner cover profile 1500x500'],
    ['linkedin-post-image', 'LinkedIn Post Maker', 'social', 'layout', 'Make a 1200 × 627 picture for a LinkedIn post.', 'linkedin post image maker 1200x627 hiring announcement graphic'],
    ['linkedin-banner', 'LinkedIn Banner Maker', 'social', 'panels-top-left', 'Make a 1584 × 396 cover for your LinkedIn profile.', 'linkedin banner background cover profile 1584x396 header'],
    ['youtube-banner', 'YouTube Banner Maker', 'social', 'app-window', 'Make 2560 × 1440 channel art with the safe area marked.', 'youtube banner channel art header 2560x1440 safe area'],
    ['profile-picture-maker', 'Profile Picture Maker', 'social', 'circle-user', 'Put your photo on a colour background with a ring, ready for any profile.', 'profile picture maker avatar pfp photo ring background circle linkedin x instagram'],
    ['code-to-image', 'Code to Image', 'social', 'code-xml', 'Turn a code snippet into a clean picture to share.', 'code to image screenshot snippet carbon syntax highlight share picture'],

    // Developer
    ['api-tester', 'API Tester', 'dev', 'square-terminal', 'Send web requests, keep them in collections and test the responses.', 'api rest http request client curl json graphql collection environment test endpoint webhook openapi swagger'],
  ];

  PW.REGISTRY = T.map(([id, name, cat, icon, blurb, keywords]) => ({ id, name, cat, icon, blurb, keywords }));
  PW.toolMeta = (id) => PW.REGISTRY.find((t) => t.id === id);
  PW.category = (id) => PW.CATEGORIES.find((c) => c.id === id);
})(window.PW);
