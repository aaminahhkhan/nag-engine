package expo.modules.folderevidence

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProtection
import android.security.keystore.KeyProperties
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/** Receiving-device only. Key material is imported into Android Keystore and
 * never serialized to JS, preferences, logs or a backup. Metadata updates and
 * retirement serialize under one lock. No filesystem or network access here. */
class FolderPeerModule : Module() {
  companion object { private val lock = Any() }
  private fun prefs() = (appContext.reactContext ?: error("Private storage unavailable"))
    .getSharedPreferences("lifequest_folder_peer_v1", Context.MODE_PRIVATE)
  private fun keys() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  private fun ownerPrefix(owner: String): String {
    FolderPeerProtocol.validateId(owner)
    return "lifequest.folder.peer.v1.$owner."
  }
  private fun alias(owner: String, device: String, purpose: String): String {
    FolderPeerProtocol.validateId(device)
    return ownerPrefix(owner) + device + "." + purpose
  }
  private fun clearKeys(owner: String) {
    val prefix = ownerPrefix(owner)
    val store = keys()
    val matches = store.aliases().toList().filter { it.startsWith(prefix) }
    matches.forEach { store.deleteEntry(it) }
    // Reopen the provider and verify every exact owner alias is gone. A
    // partially failed cleanup must keep the deletion receipt retryable.
    check(keys().aliases().toList().none { it.startsWith(prefix) }) {
      "Private connection cleanup could not be confirmed"
    }
  }
  private fun raw(owner: String): String? {
    ownerPrefix(owner)
    return prefs().getString(owner, null)
  }
  private fun id(o: JSONObject, name: String): String = o.getString(name).also { FolderPeerProtocol.validateId(it) }
  private fun record(owner: String): JSONObject? {
    val value = raw(owner) ?: return null
    if (value == "retired") return null
    val row = JSONObject(value)
    require(row.getString("owner") == owner && row.getString("role") == "receiver")
    id(row,"revision"); id(row,"pairId")
    val device = id(row,"deviceId")
    if (!row.isNull("scopeId")) id(row,"scopeId")
    val count = row.getLong("lastReceived")
    require(count in 0..1000000000L)
    val store = keys()
    val aes=store.getKey(alias(owner,device,"aes"),null)
    val proof=store.getKey(alias(owner,device,"proof"),null)
    require(aes is SecretKey && aes.encoded==null && aes.algorithm=="AES")
    require(proof is SecretKey && proof.encoded==null && proof.algorithm.equals("HmacSHA256",ignoreCase=true))
    return row
  }
  private fun exact(owner: String, pair: String, device: String): JSONObject {
    val row = record(owner) ?: error("Connection unavailable")
    require(id(row,"pairId")==pair && id(row,"deviceId")==device)
    return row
  }
  private fun write(owner: String, value: String?) {
    val edit = prefs().edit()
    if (value == null) edit.remove(owner) else edit.putString(owner,value)
    check(edit.commit()) { "Private storage could not be saved" }
  }
  private fun create(owner: String, pair: String, code: String, revision: String, device: String): String? {
    if (raw(owner) != null) return null
    FolderPeerProtocol.validateId(pair); FolderPeerProtocol.validateId(revision); FolderPeerProtocol.validateId(device)
    FolderPeerProtocol.derive(owner,code).use { invitation ->
      require(invitation.pairId==pair)
      // Any owner-specific orphan keys left by a stopped process are safe to
      // remove only when no durable record exists.
      clearKeys(owner)
      val store = keys()
      try {
        store.setEntry(alias(owner,device,"aes"),KeyStore.SecretKeyEntry(invitation.aesKeyForImport()),
          KeyProtection.Builder(KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256,"AndroidKeyStore").apply {
          init(KeyGenParameterSpec.Builder(alias(owner,device,"proof"),KeyProperties.PURPOSE_SIGN)
            .setDigests(KeyProperties.DIGEST_SHA256).setKeySize(256).build())
          generateKey()
        }
        val row=JSONObject().put("owner",owner).put("role","receiver").put("revision",revision)
          .put("pairId",pair).put("deviceId",device).put("scopeId",JSONObject.NULL).put("lastReceived",0)
        write(owner,row.toString())
        return row.toString()
      } catch (e: Exception) {
        // If a durable record was written, do not erase it based on an
        // ambiguous exception. Otherwise clean the exact orphan keys.
        if(raw(owner)==null) clearKeys(owner)
        throw e
      }
    }
  }
  override fun definition() = ModuleDefinition {
    Name("LifeQuestFolderPeer")
    Function("available") { Build.VERSION.SDK_INT>=23 }
    AsyncFunction("describe") { owner: String, code: String ->
      FolderPeerProtocol.derive(owner, code).use { mapOf("pairId" to it.pairId,"joinProof" to it.joinProof) }
    }
    AsyncFunction("create") { owner: String, pair: String, code: String, revision: String, device: String ->
      synchronized(lock) { create(owner,pair,code,revision,device) }
    }
    AsyncFunction("read") { owner: String -> synchronized(lock) { record(owner)?.toString() } }
    AsyncFunction("replace") { owner: String, expected: String, next: String? ->
      synchronized(lock) {
        val previous=record(owner)
        if(previous==null || id(previous,"revision")!=expected) false
        else if(next==null) {
          // Remove keys before record; a partial failure is unreadable and
          // explicitly repairable rather than reviving a disconnected key.
          clearKeys(owner);write(owner,null);true
        } else {
          val row=JSONObject(next)
          require(row.getString("owner")==owner && row.getString("role")=="receiver")
          require(id(row,"pairId")==id(previous,"pairId") && id(row,"deviceId")==id(previous,"deviceId"))
          require(id(row,"revision")!=expected)
          val scope=if(row.isNull("scopeId")) null else id(row,"scopeId")
          val oldScope=if(previous.isNull("scopeId")) null else id(previous,"scopeId")
          require(scope!=null && (oldScope==null || oldScope==scope))
          val count=row.getLong("lastReceived")
          require(count in previous.getLong("lastReceived")..1000000000L)
          // Write only the known nonsecret metadata fields, no extra content.
          previous.put("revision",id(row,"revision")).put("scopeId",scope).put("lastReceived",count)
          write(owner,previous.toString());true
        }
      }
    }
    AsyncFunction("forgetDamaged") { owner: String ->
      synchronized(lock) {
        val value=raw(owner)
        if(value==null || value=="retired") false
        else {
          val damaged=try { record(owner);false } catch (_: Exception) { true }
          if(!damaged) false else { clearKeys(owner);write(owner,null);true }
        }
      }
    }
    AsyncFunction("retire") { owner: String ->
      synchronized(lock) {
        ownerPrefix(owner);write(owner,"retired");clearKeys(owner)
        check(raw(owner)=="retired") { "Private connection retirement could not be confirmed" }
      }
    }
    AsyncFunction("proof") { owner: String, pair: String, device: String ->
      synchronized(lock) {
        exact(owner,pair,device)
        val key=keys().getKey(alias(owner,device,"proof"),null) as SecretKey
        FolderPeerProtocol.deviceProof(key,owner,pair,device)
      }
    }
    AsyncFunction("open") { owner: String, pair: String, device: String, scope: String, message: String, sequence: Double, sealed: String ->
      synchronized(lock) {
        val row=exact(owner,pair,device)
        require(id(row,"scopeId")==scope && sequence.isFinite() && sequence==sequence.toLong().toDouble() &&
          sequence>row.getLong("lastReceived") && sequence<=1000000000.0)
        require(sealed.length<=21884 && sealed.length%4==0 && sealed.matches(Regex("^[A-Za-z0-9+/]+={0,2}$")))
        val key=keys().getKey(alias(owner,device,"aes"),null) as SecretKey
        val plain=FolderPeerProtocol.open(key,owner,pair,scope,message,sequence.toLong(),Base64.decode(sealed,Base64.NO_WRAP))
        // The existing common parser still validates the exact original UTF-8
        // bytes and the bounded schema/timestamps before displaying anything.
        try { plain.map { it.toInt() and 255 } } finally { plain.fill(0) }
      }
    }
  }
}
