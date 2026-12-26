package it.whist.segnapunti

import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var updater: Updater? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    updater?.close()
    updater = Updater(this, webView).also { webView.addJavascriptInterface(it, "WhistUpdater") }
    webView.addJavascriptInterface(SystemBars(), "WhistNative")
  }

  /** Icone delle barre di sistema leggibili anche quando il tema dell'app non segue il telefono. */
  inner class SystemBars {
    /** Altezza della barra di navigazione in pixel CSS: la WebView non sempre la comunica. */
    @JavascriptInterface
    fun bottomInset(): Float {
      val insets = ViewCompat.getRootWindowInsets(window.decorView) ?: return 0f
      return insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom / resources.displayMetrics.density
    }

    @JavascriptInterface
    fun setDark(dark: Boolean) = runOnUiThread {
      WindowCompat.getInsetsController(window, window.decorView).run {
        isAppearanceLightStatusBars = !dark
        isAppearanceLightNavigationBars = !dark
      }
    }
  }

  override fun onDestroy() {
    updater?.close()
    updater = null
    super.onDestroy()
  }
}
