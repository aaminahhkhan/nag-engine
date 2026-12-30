"""Independent standard OOXML ZIP fixture; fictional content only."""
from io import BytesIO
from zipfile import ZipFile, ZIP_DEFLATED
from xml.sax.saxutils import escape

CHOSEN = "Checked the fictional worksheet answer key."
SECOND = "Prepared three Urdu examples."
UNCHOSEN = "FICTIONAL private unchosen paragraph."
NAME = "qa-word-worksheet.docx"

def word_fixture():
    w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    p = lambda text: "<w:p><w:r><w:t xml:space=\"preserve\">" + escape(text) + "</w:t></w:r></w:p>"
    document = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + (
        '<w:document xmlns:w="' + w + '"><w:body>' + p(UNCHOSEN) +
        '<w:p><w:r><w:t>Checked the fictional </w:t></w:r><w:r><w:t>worksheet answer key.</w:t></w:r>'
        '<w:del w:id="1"><w:r><w:delText>PRIVATE DELETION</w:delText></w:r></w:del></w:p>' +
        p(SECOND) + p("اردو مثال") + p("x" * 401) +
        '<w:sectPr/></w:body></w:document>'
    )
    types = ('<?xml version="1.0" encoding="UTF-8"?>'
             '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
             '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
             '<Default Extension="xml" ContentType="application/xml"/>'
             '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
             '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
             '</Types>')
    rels = ('<?xml version="1.0" encoding="UTF-8"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            '</Relationships>')
    header = '<w:hdr xmlns:w="' + w + '">' + p("PRIVATE HEADER") + '</w:hdr>'
    out = BytesIO()
    with ZipFile(out, "w", ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", types)
        z.writestr("_rels/.rels", rels)
        z.writestr("word/document.xml", document)
        z.writestr("word/header1.xml", header)
    return out.getvalue()

if __name__ == "__main__":
    import sys
    sys.stdout.buffer.write(word_fixture())
