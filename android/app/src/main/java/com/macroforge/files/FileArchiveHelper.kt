package com.macroforge.files

import com.github.junrar.Junrar
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

object FileArchiveHelper {

    private val RAR5_SIGNATURE = byteArrayOf(0x52, 0x61, 0x72, 0x21, 0x1A, 0x07, 0x01, 0x00)

    fun zipEntries(sourcePaths: List<String>, outputZipPath: String): Int {
        val outFile = File(outputZipPath)
        outFile.parentFile?.mkdirs()
        var count = 0

        ZipOutputStream(BufferedOutputStream(FileOutputStream(outFile))).use { zos ->
            for (srcPath in sourcePaths) {
                val src = File(srcPath)
                if (!src.exists()) continue
                count += addFileToZip(zos, src, src.name)
            }
        }
        return count
    }

    private fun addFileToZip(zos: ZipOutputStream, file: File, entryName: String): Int {
        if (file.isDirectory) {
            val dirEntry = if (entryName.endsWith("/")) entryName else "$entryName/"
            zos.putNextEntry(ZipEntry(dirEntry))
            zos.closeEntry()
            var count = 0
            val children = file.listFiles() ?: emptyArray()
            for (child in children) {
                count += addFileToZip(zos, child, "$dirEntry${child.name}")
            }
            return count
        }

        zos.putNextEntry(ZipEntry(entryName))
        BufferedInputStream(FileInputStream(file)).use { bis ->
            bis.copyTo(zos, 8192)
        }
        zos.closeEntry()
        return 1
    }

    fun unzipArchive(zipPath: String, destDirPath: String): Int {
        val destDir = File(destDirPath)
        destDir.mkdirs()
        val canonicalDest = destDir.canonicalPath
        var extracted = 0

        ZipInputStream(BufferedInputStream(FileInputStream(File(zipPath)))).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val outFile = File(destDir, entry.name)
                val canonicalOut = outFile.canonicalPath
                // Guard against Zip Slip directory traversal
                if (!canonicalOut.startsWith(canonicalDest + File.separator) && canonicalOut != canonicalDest) {
                    throw SecurityException("Blocked unsafe ZIP entry path: ${entry.name}")
                }
                if (entry.isDirectory) {
                    outFile.mkdirs()
                } else {
                    outFile.parentFile?.mkdirs()
                    BufferedOutputStream(FileOutputStream(outFile)).use { bos ->
                        zis.copyTo(bos, 8192)
                    }
                    extracted++
                }
                zis.closeEntry()
                entry = zis.nextEntry
            }
        }
        return extracted
    }

    fun unrarArchive(rarPath: String, destDirPath: String): Int {
        val rarFile = File(rarPath)
        if (!rarFile.exists()) throw IllegalArgumentException("RAR file not found")

        // Detect RAR5 format cleanly so user gets a clear explanation
        val header = ByteArray(8)
        val read = FileInputStream(rarFile).use { it.read(header) }
        if (read == 8 && header.contentEquals(RAR5_SIGNATURE)) {
            throw UnsupportedOperationException(
                "This archive uses RAR5 format. MacroForge supports standard RAR (v4) extraction; use 'Open With' for RAR5 files."
            )
        }

        val destDir = File(destDirPath)
        destDir.mkdirs()
        val files = Junrar.extract(rarFile, destDir)
        return files.size
    }
}
