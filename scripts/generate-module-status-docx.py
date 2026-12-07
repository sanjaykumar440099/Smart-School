"""Create the shareable DOCX from docs/architecture/module-status.md.

Uses only the Python standard library: python scripts/generate-module-status-docx.py
"""

import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
CORE = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
DC = "http://purl.org/dc/elements/1.1/"
DCTERMS = "http://purl.org/dc/terms/"
XSI = "http://www.w3.org/2001/XMLSchema-instance"
XML = "http://www.w3.org/XML/1998/namespace"

ET.register_namespace("w", W)
ET.register_namespace("r", R)
ET.register_namespace("rel", PKG_REL)
ET.register_namespace("ct", CT)
ET.register_namespace("cp", CORE)
ET.register_namespace("dc", DC)
ET.register_namespace("dcterms", DCTERMS)


def w(tag):
    return f"{{{W}}}{tag}"


def add_run(paragraph, text, bold=False, code=False, color=None, size=None):
    run = ET.SubElement(paragraph, w("r"))
    properties = ET.SubElement(run, w("rPr"))
    if bold:
        ET.SubElement(properties, w("b"))
    if code:
        fonts = ET.SubElement(properties, w("rFonts"))
        fonts.set(w("ascii"), "Consolas")
        fonts.set(w("hAnsi"), "Consolas")
        shade = ET.SubElement(properties, w("shd"))
        shade.set(w("fill"), "EEF2F6")
        shade.set(w("val"), "clear")
        color = color or "334155"
    if color:
        item = ET.SubElement(properties, w("color"))
        item.set(w("val"), color)
    if size:
        item = ET.SubElement(properties, w("sz"))
        item.set(w("val"), str(size))
    node = ET.SubElement(run, w("t"))
    if text.startswith(" ") or text.endswith(" ") or "  " in text:
        node.set(f"{{{XML}}}space", "preserve")
    node.text = text


def add_inline(paragraph, text, font_size=None, color=None):
    code_mark = chr(96)
    pattern = re.compile(r"(\*\*[^*]+\*\*|" + re.escape(code_mark) + r"[^" + re.escape(code_mark) + r"]+" + re.escape(code_mark) + r")")
    for part in pattern.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            add_run(paragraph, part[2:-2], bold=True, size=font_size, color=color)
        elif part.startswith(code_mark) and part.endswith(code_mark):
            add_run(paragraph, part[1:-1], code=True, size=font_size, color=color)
        else:
            add_run(paragraph, part, size=font_size, color=color)


def add_paragraph(parent, text, style=None, bullet=False):
    paragraph = ET.SubElement(parent, w("p"))
    properties = ET.SubElement(paragraph, w("pPr"))
    if style:
        style_element = ET.SubElement(properties, w("pStyle"))
        style_element.set(w("val"), style)
    if bullet:
        indent = ET.SubElement(properties, w("ind"))
        indent.set(w("left"), "360")
        indent.set(w("hanging"), "240")
        add_run(paragraph, "• ", color="2F6B55")
        add_inline(paragraph, text, font_size=20)
    else:
        add_inline(paragraph, text)
    return paragraph


def shade_cell(cell, fill):
    properties = cell.find(w("tcPr"))
    if properties is None:
        properties = ET.SubElement(cell, w("tcPr"))
    shading = ET.SubElement(properties, w("shd"))
    shading.set(w("fill"), fill)
    shading.set(w("val"), "clear")


def table_rows(parent, rows):
    column_count = max(len(row) for row in rows)
    widths = {
        3: [1100, 2400, 11900],
        4: [2500, 1700, 5300, 5900],
    }.get(column_count, [15400 // column_count] * column_count)
    widths[-1] += 15400 - sum(widths)

    table = ET.SubElement(parent, w("tbl"))
    properties = ET.SubElement(table, w("tblPr"))
    table_width = ET.SubElement(properties, w("tblW"))
    table_width.set(w("w"), "15400")
    table_width.set(w("type"), "dxa")
    layout = ET.SubElement(properties, w("tblLayout"))
    layout.set(w("type"), "fixed")
    borders = ET.SubElement(properties, w("tblBorders"))
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        border = ET.SubElement(borders, w(side))
        border.set(w("val"), "single")
        border.set(w("sz"), "5")
        border.set(w("space"), "0")
        border.set(w("color"), "D8E0E9")
    margins = ET.SubElement(properties, w("tblCellMar"))
    for side, value in (("top", "70"), ("bottom", "70"), ("start", "95"), ("end", "95")):
        margin = ET.SubElement(margins, w(side))
        margin.set(w("w"), value)
        margin.set(w("type"), "dxa")
    grid = ET.SubElement(table, w("tblGrid"))
    for value in widths:
        column = ET.SubElement(grid, w("gridCol"))
        column.set(w("w"), str(value))

    for row_index, values in enumerate(rows):
        row = ET.SubElement(table, w("tr"))
        row_properties = ET.SubElement(row, w("trPr"))
        ET.SubElement(row_properties, w("cantSplit"))
        if row_index == 0:
            ET.SubElement(row_properties, w("tblHeader"))
        for column_index in range(column_count):
            value = values[column_index] if column_index < len(values) else ""
            cell = ET.SubElement(row, w("tc"))
            cell_properties = ET.SubElement(cell, w("tcPr"))
            cell_width = ET.SubElement(cell_properties, w("tcW"))
            cell_width.set(w("w"), str(widths[column_index]))
            cell_width.set(w("type"), "dxa")

            fill = "1F3B5B" if row_index == 0 else ("F4F7FA" if row_index % 2 == 0 else "FFFFFF")
            if row_index > 0 and column_index == 1:
                status = value.strip().lower()
                if status.startswith("implemented"):
                    fill = "E5F3EA"
                elif status.startswith("foundation"):
                    fill = "E8F0FA"
                elif status.startswith("pending"):
                    fill = "F1F3F5"
                elif status.startswith("external"):
                    fill = "FFF3D8"
            shade_cell(cell, fill)

            paragraph = ET.SubElement(cell, w("p"))
            paragraph_properties = ET.SubElement(paragraph, w("pPr"))
            spacing = ET.SubElement(paragraph_properties, w("spacing"))
            spacing.set(w("after"), "0")
            spacing.set(w("line"), "220")
            add_inline(paragraph, value.strip(), font_size=17, color="FFFFFF" if row_index == 0 else "243447")

    spacer = ET.SubElement(parent, w("p"))
    spacing = ET.SubElement(ET.SubElement(spacer, w("pPr")), w("spacing"))
    spacing.set(w("after"), "80")


def split_table_row(line):
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def add_styles():
    styles = ET.Element(w("styles"))
    defaults = ET.SubElement(styles, w("docDefaults"))
    run_defaults = ET.SubElement(defaults, w("rPrDefault"))
    run_properties = ET.SubElement(run_defaults, w("rPr"))
    fonts = ET.SubElement(run_properties, w("rFonts"))
    fonts.set(w("ascii"), "Calibri")
    fonts.set(w("hAnsi"), "Calibri")
    ET.SubElement(run_properties, w("sz")).set(w("val"), "21")
    ET.SubElement(run_properties, w("color")).set(w("val"), "243447")
    paragraph_defaults = ET.SubElement(defaults, w("pPrDefault"))
    spacing = ET.SubElement(ET.SubElement(paragraph_defaults, w("pPr")), w("spacing"))
    spacing.set(w("after"), "125")
    spacing.set(w("line"), "276")
    spacing.set(w("lineRule"), "auto")

    style_data = [
        ("Normal", "Normal", "21", "243447", False, "0", "125"),
        ("Title", "Title", "36", "17365D", True, "0", "240"),
        ("Heading1", "Heading 1", "29", "17365D", True, "360", "120"),
        ("Heading2", "Heading 2", "24", "245A81", True, "260", "100"),
        ("Heading3", "Heading 3", "22", "245A81", True, "200", "80"),
    ]
    for style_id, name, font_size, font_color, bold, before, after in style_data:
        style = ET.SubElement(styles, w("style"))
        style.set(w("type"), "paragraph")
        style.set(w("styleId"), style_id)
        ET.SubElement(style, w("name")).set(w("val"), name)
        if style_id == "Normal":
            ET.SubElement(style, w("qFormat"))
        paragraph_properties = ET.SubElement(style, w("pPr"))
        style_spacing = ET.SubElement(paragraph_properties, w("spacing"))
        style_spacing.set(w("before"), before)
        style_spacing.set(w("after"), after)
        if style_id.startswith("Heading"):
            ET.SubElement(paragraph_properties, w("keepNext"))
        run_properties = ET.SubElement(style, w("rPr"))
        style_fonts = ET.SubElement(run_properties, w("rFonts"))
        style_fonts.set(w("ascii"), "Calibri")
        style_fonts.set(w("hAnsi"), "Calibri")
        ET.SubElement(run_properties, w("sz")).set(w("val"), font_size)
        ET.SubElement(run_properties, w("color")).set(w("val"), font_color)
        if bold:
            ET.SubElement(run_properties, w("b"))
    return styles


def add_footer():
    footer = ET.Element(w("ftr"))
    paragraph = ET.SubElement(footer, w("p"))
    paragraph_properties = ET.SubElement(paragraph, w("pPr"))
    ET.SubElement(paragraph_properties, w("jc")).set(w("val"), "center")
    add_run(paragraph, "SMART SCHOOL  •  MODULE STATUS  |  Page ", color="66788A", size=17)
    begin = ET.SubElement(ET.SubElement(paragraph, w("r")), w("fldChar"))
    begin.set(w("fldCharType"), "begin")
    instruction = ET.SubElement(ET.SubElement(paragraph, w("r")), w("instrText"))
    instruction.set(f"{{{XML}}}space", "preserve")
    instruction.text = " PAGE "
    end = ET.SubElement(ET.SubElement(paragraph, w("r")), w("fldChar"))
    end.set(w("fldCharType"), "end")
    return footer


def build_document(markdown):
    document = ET.Element(w("document"))
    body = ET.SubElement(document, w("body"))
    lines = markdown.splitlines()
    index = 0
    title_written = False
    while index < len(lines):
        line = lines[index].strip()
        if not line:
            index += 1
            continue
        if line.startswith("|"):
            raw_rows = []
            while index < len(lines) and lines[index].strip().startswith("|"):
                raw_rows.append(split_table_row(lines[index]))
                index += 1
            if len(raw_rows) > 1 and all(re.fullmatch(r":?-{3,}:?", cell.replace(" ", "")) for cell in raw_rows[1]):
                raw_rows.pop(1)
            if raw_rows:
                table_rows(body, raw_rows)
            continue
        if line.startswith("#"):
            level = len(line) - len(line.lstrip("#"))
            heading = line[level:].strip()
            if level == 1 and not title_written:
                add_paragraph(body, heading, "Title")
                title_written = True
            else:
                add_paragraph(body, heading, f"Heading{min(level, 3)}")
            index += 1
            continue
        if line.startswith("- "):
            add_paragraph(body, line[2:].strip(), bullet=True)
        else:
            add_paragraph(body, line)
        index += 1

    section = ET.SubElement(body, w("sectPr"))
    footer_reference = ET.SubElement(section, w("footerReference"))
    footer_reference.set(w("type"), "default")
    footer_reference.set(f"{{{R}}}id", "rId2")
    page_size = ET.SubElement(section, w("pgSz"))
    page_size.set(w("w"), "16838")
    page_size.set(w("h"), "11906")
    page_size.set(w("orient"), "landscape")
    margins = ET.SubElement(section, w("pgMar"))
    for key, value in (("top", "760"), ("right", "720"), ("bottom", "760"), ("left", "720"), ("header", "360"), ("footer", "360"), ("gutter", "0")):
        margins.set(w(key), value)
    return document


def build_package(source, destination):
    markdown = source.read_text(encoding="utf-8")
    document = build_document(markdown)
    footer = add_footer()
    styles = add_styles()

    content_types = ET.Element(f"{{{CT}}}Types")
    for extension, content_type in (
        ("rels", "application/vnd.openxmlformats-package.relationships+xml"),
        ("xml", "application/xml"),
    ):
        item = ET.SubElement(content_types, f"{{{CT}}}Default")
        item.set("Extension", extension)
        item.set("ContentType", content_type)
    for name, content_type in (
        ("/word/document.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"),
        ("/word/styles.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"),
        ("/word/footer1.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"),
        ("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"),
        ("/docProps/app.xml", "application/vnd.openxmlformats-officedocument.extended-properties+xml"),
    ):
        item = ET.SubElement(content_types, f"{{{CT}}}Override")
        item.set("PartName", name)
        item.set("ContentType", content_type)

    package_relationships = ET.Element(f"{{{PKG_REL}}}Relationships")
    for rel_id, rel_type, target in (
        ("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument", "word/document.xml"),
        ("rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"),
        ("rId3", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties", "docProps/app.xml"),
    ):
        relationship = ET.SubElement(package_relationships, f"{{{PKG_REL}}}Relationship")
        relationship.set("Id", rel_id)
        relationship.set("Type", rel_type)
        relationship.set("Target", target)

    document_relationships = ET.Element(f"{{{PKG_REL}}}Relationships")
    for rel_id, rel_type, target in (
        ("rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles", "styles.xml"),
        ("rId2", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer", "footer1.xml"),
    ):
        relationship = ET.SubElement(document_relationships, f"{{{PKG_REL}}}Relationship")
        relationship.set("Id", rel_id)
        relationship.set("Type", rel_type)
        relationship.set("Target", target)

    core = ET.Element(f"{{{CORE}}}coreProperties")
    ET.SubElement(core, f"{{{DC}}}title").text = "Smart School module status"
    ET.SubElement(core, f"{{{DC}}}subject").text = "Completed and pending module roadmap"
    ET.SubElement(core, f"{{{DC}}}creator").text = "Smart School"
    created = ET.SubElement(core, f"{{{DCTERMS}}}created")
    created.set(f"{{{XSI}}}type", "dcterms:W3CDTF")
    created.text = datetime.now().astimezone().isoformat()

    app = ET.Element("Properties", {"xmlns": "http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"})
    ET.SubElement(app, "Application").text = "Smart School documentation"

    destination.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(destination, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", ET.tostring(content_types, encoding="utf-8", xml_declaration=True))
        archive.writestr("_rels/.rels", ET.tostring(package_relationships, encoding="utf-8", xml_declaration=True))
        archive.writestr("word/document.xml", ET.tostring(document, encoding="utf-8", xml_declaration=True))
        archive.writestr("word/styles.xml", ET.tostring(styles, encoding="utf-8", xml_declaration=True))
        archive.writestr("word/footer1.xml", ET.tostring(footer, encoding="utf-8", xml_declaration=True))
        archive.writestr("word/_rels/document.xml.rels", ET.tostring(document_relationships, encoding="utf-8", xml_declaration=True))
        archive.writestr("docProps/core.xml", ET.tostring(core, encoding="utf-8", xml_declaration=True))
        archive.writestr("docProps/app.xml", ET.tostring(app, encoding="utf-8", xml_declaration=True))

    with zipfile.ZipFile(destination) as archive:
        bad_member = archive.testzip()
        if bad_member:
            raise RuntimeError(f"Invalid DOCX member: {bad_member}")
        for name in ("word/document.xml", "word/styles.xml", "word/footer1.xml"):
            ET.fromstring(archive.read(name))
    print(f"Created and validated {destination} ({destination.stat().st_size:,} bytes)")


if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parents[1]
    default_source = repo_root / "docs" / "architecture" / "module-status.md"
    default_destination = repo_root / "docs" / "architecture" / "module-status.docx"
    source_path = Path(sys.argv[1]) if len(sys.argv) > 1 else default_source
    destination_path = Path(sys.argv[2]) if len(sys.argv) > 2 else default_destination
    build_package(source_path, destination_path)
