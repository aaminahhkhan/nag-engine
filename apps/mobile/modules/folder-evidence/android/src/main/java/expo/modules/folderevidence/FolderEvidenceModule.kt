package expo.modules.folderevidence

import android.app.Activity
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.CancellationSignal
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.ArrayDeque
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/** One explicit user-selected tree, metadata only.
 * The native picker never takes persistent grants, exports URIs, opens file
 * contents, or accepts a path from JavaScript. No storage permission is added.
 */
class FolderEvidenceModule : Module() {
  private val picking = AtomicBoolean(false)
  private val pickLock = Any()
  private val cancelled = LinkedHashSet<String>()
  private val current = AtomicReference<String?>(null)
  private val activeQuery = AtomicReference<CancellationSignal?>(null)
  private lateinit var launcher: AppContextActivityResultLauncher<String, Uri?>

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
    }
    OnDestroy {
      synchronized(pickLock) { current.set(null); cancelled.clear(); activeQuery.getAndSet(null)?.cancel() }
    }
    Function("cancel") { token: String -> if (token.matches(Regex("^folder-[0-9]+-[0-9]+$"))) cancel(token) }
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

  private class FolderContract : AppContextActivityResultContract<String, Uri?> {
    override fun createIntent(context: Context, input: String): Intent =
      Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)

    override fun parseResult(input: String, resultCode: Int, intent: Intent?): Uri? =
      if (resultCode == Activity.RESULT_OK) intent?.data else null
  }
}
