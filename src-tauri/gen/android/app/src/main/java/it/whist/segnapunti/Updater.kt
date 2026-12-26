package it.whist.segnapunti

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.os.Build
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import androidx.core.content.pm.PackageInfoCompat
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * Aggiornamenti fuori dal Play Store. Legge `version.json` dal sito, scarica l'APK,
 * ne controlla l'impronta e lo passa ad Android, che accetta solo la stessa firma.
 * L'interfaccia lo usa come `window.WhistUpdater` e ascolta l'evento `whist-update`.
 */
class Updater(private val activity: Activity, private val webView: WebView) {
  private data class Release(val code: Long, val version: String, val sha256: String, val size: Long)

  private val worker = Executors.newSingleThreadExecutor()
  private val apk = File(activity.cacheDir, "update.apk")
  @Volatile private var release: Release? = null
  @Volatile private var status = "none"
  @Volatile private var silent = false
  @Volatile private var checking = false

  private val result = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
        PackageInstaller.STATUS_PENDING_USER_ACTION -> {
          // In background non si può mostrare la conferma: resta il pulsante.
          if (!silent) {
            IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java)
              ?.let { activity.startActivity(it) }
          }
          set("ready")
        }
        PackageInstaller.STATUS_SUCCESS -> set("none")
        PackageInstaller.STATUS_FAILURE_ABORTED -> set("ready")
        else -> set(if (silent) "ready" else "error")
      }
    }
  }

  init {
    ContextCompat.registerReceiver(activity, result, IntentFilter(ACTION), ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  fun close() {
    activity.unregisterReceiver(result)
    worker.shutdownNow()
  }

  @JavascriptInterface
  fun state(): String = JSONObject()
    .put("status", status)
    .put("checking", checking)
    .put("version", release?.version ?: "")
    .put("current", activity.packageManager.getPackageInfo(activity.packageName, 0).versionName)
    .toString()

  /** Cerca una versione nuova e, se la rete non è a consumo, la scarica subito. */
  @JavascriptInterface
  fun check() = run {
    if (status != "none" && status != "error") return@run
    checking = true
    set(status)
    val found = try {
      fetchRelease()
    } finally {
      checking = false
    }
    val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
    if (found.code <= PackageInfoCompat.getLongVersionCode(info)) {
      apk.delete()
      set("none")
      return@run
    }
    release = found
    val metered = activity.getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered
    if (metered && !verified(found)) set("available") else download(found)
  }

  /** Pulsante "Aggiorna": scarica se serve, poi installa. */
  @JavascriptInterface
  fun install() = run {
    val wanted = release ?: return@run
    if (!verified(wanted)) download(wanted)
    commit(background = false)
  }

  /** Installazione senza domande, solo dove Android la permette e a file già pronto. */
  @JavascriptInterface
  fun installInBackground() = run {
    if (status == "ready" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      activity.packageManager.canRequestPackageInstalls()
    ) commit(background = true)
  }

  private fun run(task: () -> Unit) {
    worker.execute {
      try {
        task()
      } catch (e: Exception) {
        android.util.Log.w("WhistUpdater", "Aggiornamento non riuscito", e)
        // Senza rete non c'è nulla da segnalare: si riprova al prossimo controllo.
        set(if (release == null) "none" else "error")
      }
    }
  }

  private fun set(value: String) {
    status = value
    webView.post { webView.evaluateJavascript("window.dispatchEvent(new Event('whist-update'))", null) }
  }

  private fun open(path: String): HttpURLConnection =
    (URL(BuildConfig.UPDATE_URL + path).openConnection() as HttpURLConnection).apply {
      connectTimeout = 15_000
      readTimeout = 30_000
      useCaches = false
      if (responseCode != 200) throw java.io.IOException("HTTP $responseCode per $path")
    }

  private fun fetchRelease(): Release {
    val json = JSONObject(open("version.json").inputStream.bufferedReader().use { it.readText() })
    return Release(json.getLong("versionCode"), json.getString("version"), json.getString("sha256"), json.getLong("size"))
  }

  private fun verified(wanted: Release): Boolean {
    if (!apk.exists() || apk.length() != wanted.size) return false
    val digest = MessageDigest.getInstance("SHA-256")
    apk.inputStream().use { input ->
      val buffer = ByteArray(1 shl 16)
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        digest.update(buffer, 0, n)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) } == wanted.sha256
  }

  private fun download(wanted: Release) {
    if (!verified(wanted)) {
      set("downloading")
      open("whist.apk").inputStream.use { input ->
        apk.outputStream().use { output ->
          val buffer = ByteArray(1 shl 16)
          var total = 0L
          while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            total += n
            if (total > wanted.size) throw java.io.IOException("File più grande del previsto")
            output.write(buffer, 0, n)
          }
        }
      }
      if (!verified(wanted)) {
        apk.delete()
        throw java.io.IOException("Impronta del file non corretta")
      }
    }
    set("ready")
  }

  private fun commit(background: Boolean) {
    silent = background
    set("installing")
    val installer = activity.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
      setAppPackageName(activity.packageName)
      setSize(apk.length())
      setInstallReason(PackageManager.INSTALL_REASON_USER)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
      }
    }
    installer.openSession(installer.createSession(params)).use { session ->
      session.openWrite("whist", 0, apk.length()).use { output ->
        apk.inputStream().use { it.copyTo(output) }
        session.fsync(output)
      }
      // Mutabile: è Android ad aggiungere l'esito all'intent.
      val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
      val callback = PendingIntent.getBroadcast(
        activity, 0, Intent(ACTION).setPackage(activity.packageName), PendingIntent.FLAG_UPDATE_CURRENT or mutable,
      )
      session.commit(callback.intentSender)
    }
  }

  private companion object {
    const val ACTION = "it.whist.segnapunti.INSTALL_RESULT"
  }
}
