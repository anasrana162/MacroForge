package com.macroforge.files

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Xml
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.zip.ZipFile

object DocumentParserHelper {

    private const val MAX_TABLE_ROWS = 500
    private const val MAX_DOCX_PARAGRAPHS = 1500

    fun parseCsv(file: File): JSONObject {
        val text = file.readText(Charsets.UTF_8)
        val rows = parseCsvRows(text, MAX_TABLE_ROWS)
        val rowsJson = JSONArray()
        for (row in rows) {
            val rowArr = JSONArray()
            row.forEach { rowArr.put(it) }
            rowsJson.put(rowArr)
        }
        val sheets = JSONArray().apply {
            put(JSONObject().apply {
                put("name", file.name)
                put("rows", rowsJson)
            })
        }
        return JSONObject().apply {
            put("kind", "table")
            put("sheets", sheets)
        }
    }

    fun parseDocx(file: File): JSONObject {
        val paragraphs = mutableListOf<String>()
        ZipFile(file).use { zip ->
            val docEntry = zip.getEntry("word/document.xml")
                ?: throw IllegalArgumentException("Invalid DOCX: missing word/document.xml")
            zip.getInputStream(docEntry).use { input ->
                val parser = Xml.newPullParser()
                parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
                parser.setInput(input, "UTF-8")

                val currentParagraph = StringBuilder()
                var inText = false
                var event = parser.eventType
                while (event != XmlPullParser.END_DOCUMENT && paragraphs.size < MAX_DOCX_PARAGRAPHS) {
                    when (event) {
                        XmlPullParser.START_TAG -> {
                            val name = parser.name
                            when {
                                name == "w:p" || name.endsWith(":p") -> currentParagraph.clear()
                                name == "w:t" || name.endsWith(":t") -> inText = true
                                name == "w:tab" || name.endsWith(":tab") -> currentParagraph.append("    ")
                                name == "w:br" || name.endsWith(":br") -> currentParagraph.append("\n")
                            }
                        }
                        XmlPullParser.TEXT -> {
                            if (inText) currentParagraph.append(parser.text)
                        }
                        XmlPullParser.END_TAG -> {
                            val name = parser.name
                            when {
                                name == "w:t" || name.endsWith(":t") -> inText = false
                                name == "w:p" || name.endsWith(":p") -> {
                                    val line = currentParagraph.toString().trimEnd()
                                    if (line.isNotEmpty()) paragraphs.add(line)
                                    currentParagraph.clear()
                                }
                            }
                        }
                    }
                    event = parser.next()
                }
            }
        }
        return JSONObject().apply {
            put("kind", "document")
            put("text", paragraphs.joinToString("\n\n"))
            put("paragraphCount", paragraphs.size)
        }
    }

    fun parseXlsx(file: File): JSONObject {
        val sheetsJson = JSONArray()
        ZipFile(file).use { zip ->
            val sharedStrings = zip.getEntry("xl/sharedStrings.xml")?.let { entry ->
                zip.getInputStream(entry).use { parseSharedStrings(it) }
            } ?: emptyList()

            val sheetNames = zip.getEntry("xl/workbook.xml")?.let { entry ->
                zip.getInputStream(entry).use { parseWorkbookSheetNames(it) }
            } ?: emptyList()

            val worksheetEntries = zip.entries().toList()
                .filter { it.name.startsWith("xl/worksheets/sheet") && it.name.endsWith(".xml") }
                .sortedBy { entry ->
                    Regex("sheet(\\d+)\\.xml").find(entry.name)?.groupValues?.get(1)?.toIntOrNull() ?: 999
                }

            worksheetEntries.forEachIndexed { idx, entry ->
                val rows = zip.getInputStream(entry).use { parseWorksheetRows(it, sharedStrings) }
                val rowsArr = JSONArray()
                for (row in rows) {
                    val rowArr = JSONArray()
                    row.forEach { rowArr.put(it) }
                    rowsArr.put(rowArr)
                }
                val title = sheetNames.getOrNull(idx) ?: "Sheet ${idx + 1}"
                sheetsJson.put(JSONObject().apply {
                    put("name", title)
                    put("rows", rowsArr)
                })
            }
        }

        return JSONObject().apply {
            put("kind", "table")
            put("sheets", sheetsJson)
        }
    }

    fun renderPdfPage(context: Context, file: File, pageIndex: Int): JSONObject {
        val pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
        pfd.use { descriptor ->
            PdfRenderer(descriptor).use { renderer ->
                val count = renderer.pageCount
                if (count <= 0) throw IllegalArgumentException("PDF has no pages")
                val safeIndex = pageIndex.coerceIn(0, count - 1)
                renderer.openPage(safeIndex).use { page ->
                    val scale = (1080f / page.width.coerceAtLeast(1)).coerceIn(1.0f, 2.5f)
                    val w = (page.width * scale).toInt().coerceAtLeast(1)
                    val h = (page.height * scale).toInt().coerceAtLeast(1)
                    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    val canvas = Canvas(bitmap)
                    canvas.drawColor(Color.WHITE)
                    page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

                    val cacheDir = File(context.cacheDir, "pdf_pages").apply { mkdirs() }
                    val hash = file.absolutePath.hashCode().toUInt().toString(16)
                    val outFile = File(cacheDir, "pdf_${hash}_p${safeIndex}.png")
                    FileOutputStream(outFile).use { fos ->
                        bitmap.compress(Bitmap.CompressFormat.PNG, 92, fos)
                    }
                    bitmap.recycle()

                    return JSONObject().apply {
                        put("pageCount", count)
                        put("pageIndex", safeIndex)
                        put("imagePath", "file://${outFile.absolutePath}")
                        put("width", w)
                        put("height", h)
                    }
                }
            }
        }
    }

    private fun parseSharedStrings(input: InputStream): List<String> {
        val result = mutableListOf<String>()
        val parser = Xml.newPullParser()
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
        parser.setInput(input, "UTF-8")

        val sb = StringBuilder()
        var inSi = false
        var inT = false
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> when (parser.name) {
                    "si" -> { inSi = true; sb.clear() }
                    "t" -> if (inSi) inT = true
                }
                XmlPullParser.TEXT -> if (inT) sb.append(parser.text)
                XmlPullParser.END_TAG -> when (parser.name) {
                    "t" -> inT = false
                    "si" -> { inSi = false; result.add(sb.toString()) }
                }
            }
            event = parser.next()
        }
        return result
    }

    private fun parseWorkbookSheetNames(input: InputStream): List<String> {
        val names = mutableListOf<String>()
        val parser = Xml.newPullParser()
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
        parser.setInput(input, "UTF-8")
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG && parser.name == "sheet") {
                val n = parser.getAttributeValue(null, "name")
                if (!n.isNullOrBlank()) names.add(n)
            }
            event = parser.next()
        }
        return names
    }

    private fun parseWorksheetRows(input: InputStream, sharedStrings: List<String>): List<List<String>> {
        val rows = mutableListOf<List<String>>()
        val parser = Xml.newPullParser()
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
        parser.setInput(input, "UTF-8")

        var currentRow = mutableListOf<String>()
        var cellType = ""
        var cellColIndex = -1
        val cellText = StringBuilder()
        var inValue = false
        var inInlineT = false

        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT && rows.size < MAX_TABLE_ROWS) {
            when (event) {
                XmlPullParser.START_TAG -> when (parser.name) {
                    "row" -> currentRow = mutableListOf()
                    "c" -> {
                        cellType = parser.getAttributeValue(null, "t") ?: ""
                        val ref = parser.getAttributeValue(null, "r") ?: ""
                        cellColIndex = columnRefToIndex(ref)
                        cellText.clear()
                    }
                    "v" -> inValue = true
                    "t" -> inInlineT = true
                }
                XmlPullParser.TEXT -> {
                    if (inValue || inInlineT) cellText.append(parser.text)
                }
                XmlPullParser.END_TAG -> when (parser.name) {
                    "v" -> inValue = false
                    "t" -> inInlineT = false
                    "c" -> {
                        val raw = cellText.toString()
                        val resolved = when (cellType) {
                            "s" -> sharedStrings.getOrNull(raw.toIntOrNull() ?: -1) ?: ""
                            "b" -> if (raw == "1") "TRUE" else "FALSE"
                            else -> raw
                        }
                        if (cellColIndex >= 0 && cellColIndex < 64) {
                            while (currentRow.size < cellColIndex) currentRow.add("")
                            if (currentRow.size == cellColIndex) {
                                currentRow.add(resolved)
                            } else {
                                currentRow[cellColIndex] = resolved
                            }
                        } else {
                            currentRow.add(resolved)
                        }
                    }
                    "row" -> {
                        if (currentRow.any { it.isNotBlank() }) {
                            rows.add(currentRow)
                        }
                    }
                }
            }
            event = parser.next()
        }
        return rows
    }

    private fun columnRefToIndex(ref: String): Int {
        var idx = 0
        var hasLetters = false
        for (ch in ref) {
            if (ch in 'A'..'Z') {
                hasLetters = true
                idx = idx * 26 + (ch - 'A' + 1)
            } else if (ch in 'a'..'z') {
                hasLetters = true
                idx = idx * 26 + (ch - 'a' + 1)
            } else {
                break
            }
        }
        return if (hasLetters) idx - 1 else -1
    }

    private fun parseCsvRows(input: String, maxRows: Int): List<List<String>> {
        val rows = mutableListOf<List<String>>()
        val currentRow = mutableListOf<String>()
        val field = StringBuilder()
        var inQuotes = false
        var i = 0
        while (i < input.length && rows.size < maxRows) {
            val c = input[i]
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < input.length && input[i + 1] == '"') {
                        field.append('"')
                        i++
                    } else {
                        inQuotes = false
                    }
                } else {
                    field.append(c)
                }
            } else {
                when (c) {
                    '"' -> inQuotes = true
                    ',' -> {
                        currentRow.add(field.toString())
                        field.clear()
                    }
                    '\n' -> {
                        currentRow.add(field.toString())
                        field.clear()
                        rows.add(currentRow.toList())
                        currentRow.clear()
                    }
                    '\r' -> { /* ignore CR */ }
                    else -> field.append(c)
                }
            }
            i++
        }
        if (field.isNotEmpty() || currentRow.isNotEmpty()) {
            currentRow.add(field.toString())
            rows.add(currentRow.toList())
        }
        return rows
    }
}
