import JSZip from 'jszip';
import { SlideData, SlideElement } from '../types/document';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hexNoHash(hex: string, fallback = 'FFFFFF'): string {
  const clean = (hex || fallback).replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return clean.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return clean
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  return fallback;
}

export async function importPptxToSlides(buffer: ArrayBuffer): Promise<SlideData[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (!slidePaths.length) {
    return [createDefaultSlide('title', 'Imported Presentation', 'No slide XML detected.')];
  }

  const parser = new DOMParser();
  const slides: SlideData[] = [];

  for (let idx = 0; idx < slidePaths.length; idx++) {
    const path = slidePaths[idx];
    const xmlStr = await zip.file(path)!.async('text');
    const doc = parser.parseFromString(xmlStr, 'application/xml');

    // Extract background color if solidFill exists in bg
    let background = '#FFFFFF';
    const bgFill = doc.getElementsByTagName('p:bg')[0];
    if (bgFill) {
      const srgb = bgFill.getElementsByTagName('a:srgbClr')[0];
      const val = srgb?.getAttribute('val');
      if (val && /^[0-9A-Fa-f]{6}$/.test(val)) background = `#${val}`;
    }

    // Determine readable text color based on background luminance
    const r = parseInt(background.slice(1, 3), 16);
    const g = parseInt(background.slice(3, 5), 16);
    const b = parseInt(background.slice(5, 7), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const textColor = lum < 0.45 ? '#F8FAFC' : '#0F172A';

    // Extract shapes / text boxes
    const spNodes = Array.from(doc.getElementsByTagName('p:sp'));
    const elements: SlideElement[] = [];

    spNodes.forEach((sp, sIdx) => {
      const paragraphs = Array.from(sp.getElementsByTagName('a:p'));
      const lines = paragraphs
        .map((p) =>
          Array.from(p.getElementsByTagName('a:t'))
            .map((t) => t.textContent || '')
            .join('')
        )
        .filter((l) => l.trim().length > 0);
      if (!lines.length) return;

      const text = lines.join('\n');
      const isFirst = elements.length === 0;
      // Read position if present in xfrm (EMU: 914400 per inch, 16:9 slide ~ 9144000 x 5143500 or 12192000 x 6858000)
      const off = sp.getElementsByTagName('a:off')[0];
      const ext = sp.getElementsByTagName('a:ext')[0];
      let x = 8;
      let y = isFirst ? 10 : 28 + Math.min(sIdx * 16, 48);
      let w = 84;
      let h = isFirst ? 18 : 54;

      if (off && ext) {
        const ox = parseInt(off.getAttribute('x') || '0', 10);
        const oy = parseInt(off.getAttribute('y') || '0', 10);
        const cx = parseInt(ext.getAttribute('cx') || '0', 10);
        const cy = parseInt(ext.getAttribute('cy') || '0', 10);
        if (cx > 0 && cy > 0) {
          const slideW = 12192000;
          const slideH = 6858000;
          x = Math.max(2, Math.min(90, Math.round((ox / slideW) * 100)));
          y = Math.max(2, Math.min(88, Math.round((oy / slideH) * 100)));
          w = Math.max(15, Math.min(96 - x, Math.round((cx / slideW) * 100)));
          h = Math.max(10, Math.min(94 - y, Math.round((cy / slideH) * 100)));
        }
      }

      elements.push({
        id: `el_${idx}_${sIdx}_${Math.random().toString(36).slice(2, 6)}`,
        type: isFirst ? 'title' : 'body',
        text,
        x,
        y,
        w,
        h,
        fontSize: isFirst ? 34 : 20,
        color: textColor,
        align: 'left',
        bold: isFirst,
      });
    });

    if (!elements.length) {
      elements.push({
        id: `el_${idx}_empty`,
        type: 'title',
        text: `Slide ${idx + 1}`,
        x: 8,
        y: 38,
        w: 84,
        h: 20,
        fontSize: 34,
        color: textColor,
        align: 'center',
        bold: true,
      });
    }

    // Try reading speaker notes
    let notes = '';
    const slideNum = path.match(/slide(\d+)\.xml/i)?.[1];
    if (slideNum && zip.file(`ppt/notesSlides/notesSlide${slideNum}.xml`)) {
      const notesXml = await zip.file(`ppt/notesSlides/notesSlide${slideNum}.xml`)!.async('text');
      const notesDoc = parser.parseFromString(notesXml, 'application/xml');
      notes = Array.from(notesDoc.getElementsByTagName('a:t'))
        .map((t) => t.textContent || '')
        .join(' ')
        .trim();
    }

    slides.push({
      id: `slide_${idx}_${Date.now().toString(36)}`,
      layout: idx === 0 ? 'title' : 'content',
      background,
      textColor,
      accentColor: '#2563EB',
      notes,
      elements,
    });
  }

  return slides;
}

export async function exportSlidesToPptxBlob(title: string, slides: SlideData[]): Promise<Blob> {
  const zip = new JSZip();
  const slideW = 12192000; // 13.333 in (16:9 widescreen)
  const slideH = 6858000; // 7.5 in

  const slideContentTypes = slides
    .map(
      (_, i) =>
        `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join('');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.theme+xml"/>
  ${slideContentTypes}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const slideIdList = slides
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join('');

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${slideIdList}</p:sldIdLst>
  <p:sldSz cx="${slideW}" cy="${slideH}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  const presRels = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...slides.map(
      (_, i) =>
        `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    ),
  ].join('');

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presRels}
</Relationships>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${escapeXml(title)}">
  <a:themeElements>
    <a:clrScheme name="FolioPro">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="2563EB"/></a:accent1><a:accent2><a:srgbClr val="059669"/></a:accent2>
      <a:accent3><a:srgbClr val="D97706"/></a:accent3><a:accent4><a:srgbClr val="E11D48"/></a:accent4>
      <a:accent5><a:srgbClr val="0284C7"/></a:accent5><a:accent6><a:srgbClr val="475569"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="4F46E5"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="FolioProFonts">
      <a:majorFont><a:latin typeface="Calibri"/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Simple"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  slides.forEach((slide, idx) => {
    const bgHex = hexNoHash(slide.background, 'FFFFFF');
    const shapesXml = slide.elements
      .map((el, eIdx) => {
        const ox = Math.round((el.x / 100) * slideW);
        const oy = Math.round((el.y / 100) * slideH);
        const cx = Math.max(457200, Math.round((el.w / 100) * slideW));
        const cy = Math.max(300000, Math.round((el.h / 100) * slideH));
        const colorHex = hexNoHash(el.color, '0F172A');
        const fillXml = el.bgColor
          ? `<a:solidFill><a:srgbClr val="${hexNoHash(el.bgColor)}"/></a:solidFill>`
          : `<a:noFill/>`;
        const alignMap = { left: 'l', center: 'ctr', right: 'r' } as const;
        const sz = Math.round(el.fontSize * 100);
        const paras = (el.text || ' ').split('\n').map(
          (line) => `<a:p>
            <a:pPr algn="${alignMap[el.align] || 'l'}"/>
            <a:r>
              <a:rPr lang="en-US" sz="${sz}" b="${el.bold ? 1 : 0}" i="${el.italic ? 1 : 0}">
                <a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>
              </a:rPr>
              <a:t>${escapeXml(line)}</a:t>
            </a:r>
          </a:p>`
        );

        return `<p:sp>
          <p:nvSpPr><p:cNvPr id="${eIdx + 2}" name="Shape ${eIdx + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
          <p:spPr>
            <a:xfrm><a:off x="${ox}" y="${oy}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
            <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
            ${fillXml}
          </p:spPr>
          <p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${paras.join('')}</p:txBody>
        </p:sp>`;
      })
      .join('');

    zip.file(
      `ppt/slides/slide${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      ${shapesXml}
    </p:spTree>
  </p:cSld>
</p:sld>`
    );

    zip.file(
      `ppt/slides/_rels/slide${idx + 1}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`
    );
  });

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

export function createDefaultSlide(
  layout: SlideData['layout'],
  heading = 'Slide Title',
  body = 'Tap to edit slide content'
): SlideData {
  const id = `slide_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  switch (layout) {
    case 'title':
      return {
        id,
        layout,
        background: '#0F172A',
        textColor: '#FFFFFF',
        accentColor: '#3B82F6',
        notes: 'Opening title slide.',
        elements: [
          {
            id: `${id}_t`,
            type: 'title',
            text: heading,
            x: 10,
            y: 30,
            w: 80,
            h: 22,
            fontSize: 44,
            color: '#FFFFFF',
            align: 'center',
            bold: true,
          },
          {
            id: `${id}_b`,
            type: 'body',
            text: body,
            x: 16,
            y: 56,
            w: 68,
            h: 18,
            fontSize: 20,
            color: '#94A3B8',
            align: 'center',
          },
        ],
      };
    case 'metric':
      return {
        id,
        layout,
        background: '#FFFFFF',
        textColor: '#0F172A',
        accentColor: '#2563EB',
        notes: 'Key metric highlight.',
        elements: [
          {
            id: `${id}_t`,
            type: 'title',
            text: heading,
            x: 8,
            y: 10,
            w: 84,
            h: 14,
            fontSize: 30,
            color: '#0F172A',
            align: 'left',
            bold: true,
          },
          {
            id: `${id}_m`,
            type: 'metric',
            text: '38 MB RAM',
            x: 8,
            y: 32,
            w: 40,
            h: 36,
            fontSize: 42,
            color: '#2563EB',
            bgColor: '#EFF6FF',
            align: 'center',
            bold: true,
          },
          {
            id: `${id}_b`,
            type: 'body',
            text: body,
            x: 52,
            y: 34,
            w: 40,
            h: 44,
            fontSize: 20,
            color: '#334155',
            align: 'left',
          },
        ],
      };
    case 'split':
      return {
        id,
        layout,
        background: '#F8FAFC',
        textColor: '#0F172A',
        accentColor: '#059669',
        notes: 'Two-column comparison.',
        elements: [
          {
            id: `${id}_t`,
            type: 'title',
            text: heading,
            x: 8,
            y: 8,
            w: 84,
            h: 14,
            fontSize: 32,
            color: '#0F172A',
            align: 'left',
            bold: true,
          },
          {
            id: `${id}_l`,
            type: 'body',
            text: '• Zero-bloat architecture\n• Instant document hydration\n• Gesture page navigation',
            x: 8,
            y: 28,
            w: 40,
            h: 56,
            fontSize: 19,
            color: '#1E293B',
            bgColor: '#FFFFFF',
            align: 'left',
          },
          {
            id: `${id}_r`,
            type: 'body',
            text: body,
            x: 52,
            y: 28,
            w: 40,
            h: 56,
            fontSize: 19,
            color: '#1E293B',
            bgColor: '#FFFFFF',
            align: 'left',
          },
        ],
      };
    case 'quote':
      return {
        id,
        layout,
        background: '#1E3A8A',
        textColor: '#FFFFFF',
        accentColor: '#60A5FA',
        notes: 'Editorial pull quote.',
        elements: [
          {
            id: `${id}_q`,
            type: 'quote',
            text: `“${heading}”`,
            x: 12,
            y: 26,
            w: 76,
            h: 34,
            fontSize: 34,
            color: '#FFFFFF',
            align: 'center',
            italic: true,
          },
          {
            id: `${id}_b`,
            type: 'body',
            text: body,
            x: 20,
            y: 66,
            w: 60,
            h: 12,
            fontSize: 18,
            color: '#BFDBFE',
            align: 'center',
          },
        ],
      };
    case 'blank':
      return {
        id,
        layout,
        background: '#FFFFFF',
        textColor: '#0F172A',
        accentColor: '#2563EB',
        notes: '',
        elements: [],
      };
    default:
      return {
        id,
        layout: 'content',
        background: '#FFFFFF',
        textColor: '#0F172A',
        accentColor: '#2563EB',
        notes: 'Standard content slide.',
        elements: [
          {
            id: `${id}_t`,
            type: 'title',
            text: heading,
            x: 8,
            y: 9,
            w: 84,
            h: 15,
            fontSize: 34,
            color: '#0F172A',
            align: 'left',
            bold: true,
          },
          {
            id: `${id}_b`,
            type: 'body',
            text: body,
            x: 8,
            y: 28,
            w: 84,
            h: 58,
            fontSize: 21,
            color: '#334155',
            align: 'left',
          },
        ],
      };
  }
}
