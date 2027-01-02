package expo.modules.folderevidence

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.CancellationSignal
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.OpenableColumns
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.util.ArrayDeque
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/** Explicit system pickers for a metadata-only tree or one bounded text file.
 * No persistent grants, path/URI transfer to JS, broad storage permission,
 * background reads or content access from the folder chooser.
 */
class FolderEvidenceModule : Module() {
  private val picking = AtomicBoolean(false)
  private val pickLock = Any()
  private val cancelled = LinkedHashSet<String>()
  private val current = AtomicReference<String?>(null)
  private val activeQuery = AtomicReference<CancellationSignal?>(null)
  private lateinit var launcher: AppContextActivityResultLauncher<String, Uri?>
  private lateinit var textLauncher: AppContextActivityResultLauncher<String, Uri?>

  private fun cancel(token: String) {
    // A cancelled request can reach native before its async choose body.
    // Remember a bounded set of retired tokens; never revive that picker.
    synchronized(pickLock) {
      cancelled.add(token)
      if (cancelled.size > 64) cancelled.remove(cancelled.first())
      val active = current.get()
      if (active == token && current.compareAndSet(active, null)) activeQuery.get()?.cancel()
    }
  }

  override fun definition() = ModuleDefinition {
    Name("LifeQuestFolderEvidence")
    RegisterActivityContracts {
      launcher = registerForActivityResult(FolderContract())
      textLauncher = registerForActivityResult(TextContract())
    }
    OnDestroy {
      synchronized(pickLock) { current.set(null); cancelled.clear(); activeQuery.getAndSet(null)?.cancel() }
    }
    Function("cancel") { token: String -> if (token.matches(Regex("^(folder|text|word)-[0-9]+-[0-9]+$"))) cancel(token) }
    AsyncFunction("choose") Coroutine { token: String ->
      if (!token.matches(Regex("^folder-[0-9]+-[0-9]+$"))) return@Coroutine status("unavailable")
      synchronized(pickLock) {
        if (cancelled.remove(token)) return@Coroutine status("cancelled")
        if (!picking.compareAndSet(false, true)) return@Coroutine status("busy")
        current.set(token)
      }
      try {
        val uri = launcher.launch(token)
        if (current.get() != token || uri == null) return@Coroutine status("cancelled")
        val resolver = appContext.reactContext?.contentResolver ?: return@Coroutine status("unavailable")
        withContext(Dispatchers.IO) { scan(resolver, uri, token) }
      } catch (error: CancellationException) {
        throw error
      } catch (_: Exception) {
        status(if (current.get() == token) "unavailable" else "cancelled")
      } finally {
        synchronized(pickLock) {
          val active = current.get()
          if (active == token) current.compareAndSet(active, null)
          cancelled.remove(token)
          activeQuery.getAndSet(null)?.cancel()
          picking.set(false)
        }
      }
    }
    AsyncFunction("chooseText") Coroutine { token: String ->
      if (!token.matches(Regex("^text-[0-9]+-[0-9]+$"))) return@Coroutine status("unavailable")
      pickDocument(token, false)
    }
    AsyncFunction("chooseWord") Coroutine { token: String ->
      if (!token.matches(Regex("^word-[0-9]+-[0-9]+$"))) return@Coroutine status("unavailable")
      pickDocument(token, true)
    }
  }

  private suspend fun pickDocument(token: String, word: Boolean): Map<String, Any> {
      synchronized(pickLock) {
        if (cancelled.remove(token)) return status("cancelled")
        if (!picking.compareAndSet(false, true)) return status("busy")
        current.set(token)
      }
      return try {
        // Only a result from this single-document system contract is accepted.
        val uri = textLauncher.launch(token)
        if (current.get() != token || uri == null) return status("cancelled")
        val context = appContext.reactContext ?: return status("unavailable")
        withContext(Dispatchers.IO) { readDocument(context, uri, token, word) }
      } catch (error: CancellationException) {
        throw error
      } catch (_: Exception) {
        status(if (current.get() == token) "unavailable" else "cancelled")
      } finally {
        synchronized(pickLock) {
          val active = current.get()
          if (active == token) current.compareAndSet(active, null)
          cancelled.remove(token)
          activeQuery.getAndSet(null)?.cancel()
          picking.set(false)
        }
      }
  }

  private fun status(value: String): Map<String, Any> = mapOf("status" to value)

  private fun scan(resolver: ContentResolver, root: Uri, token: String): Map<String, Any> {
    if (root.scheme != ContentResolver.SCHEME_CONTENT || !DocumentsContract.isTreeUri(root)) return status("unavailable")
    val queue = ArrayDeque<Pair<String, Int>>()
    val visited = HashSet<String>()
    val files = ArrayList<Map<String, Any?>>()
    queue.add(DocumentsContract.getTreeDocumentId(root) to 0)
    var entries = 0
    val columns = arrayOf(Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_LAST_MODIFIED)
    while (queue.isNotEmpty()) {
      if (current.get() != token) return status("cancelled")
      val (id, depth) = queue.removeFirst()
      // Cycles/multiple directory references cannot be called a complete scan.
      if (id.isEmpty() || id.length > 8192 || !visited.add(id)) return status("unavailable")
      if (depth > 32) return status("unavailable")
      val children = DocumentsContract.buildChildDocumentsUriUsingTree(root, id)
      val signal = CancellationSignal()
      activeQuery.set(signal)
      try {
        if (current.get() != token) return status("cancelled")
        val cursor = resolver.query(children, columns, null, null, null, signal) ?: return status("unavailable")
        cursor.use { rows ->
          if (rows.extras.getBoolean(DocumentsContract.EXTRA_LOADING, false) || rows.extras.containsKey(DocumentsContract.EXTRA_ERROR) || rows.extras.containsKey(DocumentsContract.EXTRA_INFO)) return status("unavailable")
          val doc = rows.getColumnIndex(Document.COLUMN_DOCUMENT_ID)
          val name = rows.getColumnIndex(Document.COLUMN_DISPLAY_NAME)
          val mime = rows.getColumnIndex(Document.COLUMN_MIME_TYPE)
          val modified = rows.getColumnIndex(Document.COLUMN_LAST_MODIFIED)
          if (doc < 0 || name < 0 || mime < 0) return status("unavailable")
          while (rows.moveToNext()) {
            if (current.get() != token) return status("cancelled")
            if (++entries > 2000) return status("unavailable")
            val child = rows.getString(doc) ?: return status("unavailable")
            if (child.isEmpty() || child.length > 8192) return status("unavailable")
            val type = rows.getString(mime) ?: return status("unavailable")
            if (type == Document.MIME_TYPE_DIR) {
              queue.add(child to depth + 1)
            } else {
              if (files.size >= 1000) return status("too_large")
              val displayName = rows.getString(name) ?: return status("unavailable")
              if (displayName.isEmpty() || displayName.length > 4096) return status("unavailable")
              val lastModified = if (modified >= 0 && !rows.isNull(modified)) rows.getLong(modified).takeIf { it > 0 } else null
              // No document ID, URI, folder name, path or bytes leave native.
              files.add(mapOf("name" to displayName, "modifiedAt" to lastModified))
            }
          }
          if (rows.extras.getBoolean(DocumentsContract.EXTRA_LOADING, false) || rows.extras.containsKey(DocumentsContract.EXTRA_ERROR) || rows.extras.containsKey(DocumentsContract.EXTRA_INFO)) return status("unavailable")
        }
      } catch (_: Exception) {
        return status(if (current.get() == token) "unavailable" else "cancelled")
      } finally {
        activeQuery.compareAndSet(signal, null)
      }
    }
    if (current.get() != token) return status("cancelled")
    return mapOf("status" to "ok", "files" to files)
  }

  /** The provider may lie about size or omit it. Read at most LIMIT+1
   * bytes from the explicitly selected document, verify an available size,
   * and never return a URI, ID, path or any unrelated content. UTF-8 and
   * control-character verification use the same bounded JS core as web. */
  private fun readDocument(context: Context, uri: Uri, token: String, word: Boolean): Map<String, Any> {
    val limit = if (word) 262144 else 16384
    if (uri.scheme != ContentResolver.SCHEME_CONTENT || DocumentsContract.isTreeUri(uri) ||
        !DocumentsContract.isDocumentUri(context, uri)) return status("invalid_type")
    val resolver = context.contentResolver
    val signal = CancellationSignal()
    activeQuery.set(signal)
    return try {
      if (current.get() != token) return status("cancelled")
      val columns = arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
      val metadata = resolver.query(uri, columns, null, null, null, signal) ?: return status("unavailable")
      var name = ""
      var declared: Long? = null
      metadata.use { rows ->
        if (!rows.moveToFirst() || rows.extras.getBoolean(DocumentsContract.EXTRA_LOADING, false) ||
            rows.extras.containsKey(DocumentsContract.EXTRA_ERROR) || rows.extras.containsKey(DocumentsContract.EXTRA_INFO)) return status("unavailable")
        val nameIndex = rows.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        val sizeIndex = rows.getColumnIndex(OpenableColumns.SIZE)
        if (nameIndex < 0) return status("unavailable")
        name = rows.getString(nameIndex) ?: return status("invalid_type")
        if (sizeIndex >= 0 && !rows.isNull(sizeIndex)) {
          val reported = rows.getLong(sizeIndex)
          if (reported < 0) return status("unavailable")
          declared = reported
        }
        if (rows.moveToNext()) return status("unavailable")
      }
      if (current.get() != token) return status("cancelled")
      val mime = resolver.getType(uri)?.lowercase(Locale.ROOT) ?: ""
      if (name.isEmpty() || name != name.trim() || name.length > 180 ||
          name.any { it == '/' || it == '\\' || it.code < 32 || it.code == 127 || it.code in 0x202a..0x202e || it.code in 0x2066..0x2069 } ||
          !name.lowercase(Locale.ROOT).matches(Regex(if (word) ".*\\.docx$" else ".*\\.(txt|md)$")) ||
          mime !in (if (word) setOf("", WORD_MIME) else setOf("", "text/plain", "text/markdown", "text/x-markdown"))) return status("invalid_type")
      if (declared != null && (declared!! < 1 || declared!! > limit)) return status("too_large")
      if (current.get() != token) return status("cancelled")
      val descriptor = resolver.openAssetFileDescriptor(uri, "r", signal) ?: return status("unavailable")
      descriptor.use { asset ->
        val length = asset.declaredLength
        if (length > limit || length == 0L) return status("too_large")
        if (length >= 0 && declared != null && length != declared) return status("changed")
        val output = ByteArrayOutputStream()
        val chunk = ByteArray(4096)
        asset.createInputStream().use { stream ->
          while (output.size() <= limit) {
            if (current.get() != token) return status("cancelled")
            val count = stream.read(chunk, 0, minOf(chunk.size, limit + 1 - output.size()))
            if (count < 0) break
            if (count == 0) return status("unavailable")
            output.write(chunk, 0, count)
            if (output.size() > limit) return status("too_large")
          }
        }
        if (current.get() != token) return status("cancelled")
        val bytes = output.toByteArray()
        if (bytes.isEmpty()) return status("too_large")
        if ((declared != null && declared != bytes.size.toLong()) ||
            (length >= 0 && length != bytes.size.toLong())) return status("changed")
        // JSON bridge payload is strictly bounded and contains no persistent handle.
        mapOf("status" to "ok", "name" to name, "mimeType" to mime,
          "size" to bytes.size, "bytes" to bytes.map { it.toInt() and 0xff })
      }
    } catch (_: Exception) {
      status(if (current.get() == token) "unavailable" else "cancelled")
    } finally {
      activeQuery.compareAndSet(signal, null)
    }
  }

  companion object {
    private const val WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  }

  private class TextContract : AppContextActivityResultContract<String, Uri?> {
    override fun createIntent(context: Context, input: String): Intent =
      Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
        .setType(if (input.startsWith("word-")) WORD_MIME else "text/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

    override fun parseResult(input: String, resultCode: Int, intent: Intent?): Uri? {
      if (resultCode != Activity.RESULT_OK) return null
      val uri = intent?.data ?: return null
      val clip = intent?.clipData
      if (clip != null && (clip.itemCount != 1 || clip.getItemAt(0).uri != uri)) return null
      return uri
    }
  }

  private class FolderContract : AppContextActivityResultContract<String, Uri?> {
    override fun createIntent(context: Context, input: String): Intent =
      Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

    override fun parseResult(input: String, resultCode: Int, intent: Intent?): Uri? =
      if (resultCode == Activity.RESULT_OK) intent?.data else null
  }
}
