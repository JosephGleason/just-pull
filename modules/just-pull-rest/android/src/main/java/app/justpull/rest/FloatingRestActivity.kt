package app.justpull.rest

import android.app.Activity
import android.app.ActivityOptions
import android.app.AppOpsManager
import android.app.PictureInPictureParams
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.util.TypedValue
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.annotation.RequiresApi
import java.lang.ref.WeakReference
import java.util.Locale

/** Explicitly opened by Float. Android owns moving, expanding and closing the window. */
@RequiresApi(26)
class FloatingRestActivity : Activity() {
  companion object {
    private var active = WeakReference<FloatingRestActivity>(null)
    fun refresh() = active.get()?.drawTime()

    private fun params() = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).build()

    private fun explainPermission(host: Activity) {
      Toast.makeText(host, "Allow picture-in-picture for Just Pull in Android settings to use Float.", Toast.LENGTH_LONG).show()
    }

    fun show(host: Activity) {
      if (active.get()?.let { it.started && !it.isFinishing } == true) return
      // A direct launch can succeed even after Picture-in-picture was turned
      // off in Settings. Respect that choice before requesting the window.
      val mode = host.getSystemService(AppOpsManager::class.java).checkOpNoThrow(
        AppOpsManager.OPSTR_PICTURE_IN_PICTURE, host.applicationInfo.uid, host.packageName
      )
      if (mode != AppOpsManager.MODE_ALLOWED) {
        explainPermission(host)
        return
      }
      val intent = Intent(host, FloatingRestActivity::class.java)
      // Start directly in the corner on Android 13+, avoiding a full-screen flash.
      val options = if (Build.VERSION.SDK_INT >= 33) {
        ActivityOptions.makeLaunchIntoPip(params()).toBundle()
      } else null
      host.startActivity(intent, options)
    }
  }

  private lateinit var clock: TextView
  private val tick = Runnable { drawTime() }
  private var entered = false
  private var started = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val panel = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(Color.BLACK)
      val inset = (4 * resources.displayMetrics.density).toInt()
      setPadding(inset, inset, inset, inset)
    }
    fun line(color: Int, font: String, weight: Float) = TextView(this).apply {
      setTextColor(color)
      typeface = Typeface.create(font, Typeface.BOLD)
      gravity = Gravity.CENTER
      maxLines = 1
      setHorizontallyScrolling(false)
      includeFontPadding = false
      setAutoSizeTextTypeUniformWithConfiguration(8, 108, 1, TypedValue.COMPLEX_UNIT_SP)
      panel.addView(this, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, weight))
    }
    line(Color.parseColor("#F2F0EB"), "monospace", 1f).apply {
      text = "REST"
      letterSpacing = 0.14f
    }
    clock = line(Color.parseColor("#FF6D3D"), "sans-serif-condensed", 3.2f)
    setContentView(panel)
    active = WeakReference(this)
  }

  override fun onStart() {
    super.onStart()
    started = true
    if (isInPictureInPictureMode) entered = true
    drawTime()
  }

  override fun onResume() {
    super.onResume()
    if (isFinishing) return
    // On a direct launch, Android can resume this activity before it reports
    // picture-in-picture mode. A second entry request would close the new clock.
    if (!entered && Build.VERSION.SDK_INT >= 33) {
      entered = true
      return
    }
    if (isInPictureInPictureMode) return
    if (entered) {
      // Only an expanded, resumed window should bring the workout back.
      // Closing the clock or reaching zero must leave the user's other app alone.
      if (RestDisplay.endAt > System.currentTimeMillis()) {
        RestDisplay.openWorkout(this)?.let { startActivity(it) }
      }
      finish()
      return
    }
    val shown = try {
      enterPictureInPictureMode(params())
    } catch (_: IllegalStateException) {
      false
    }
    if (!shown) unavailable()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    // A direct launch with picture-in-picture disabled may land full screen.
    if (Build.VERSION.SDK_INT >= 33 && hasFocus && !isFinishing && !isInPictureInPictureMode) {
      unavailable()
    }
  }

  private fun unavailable() {
    explainPermission(this)
    finish()
  }

  override fun onPictureInPictureModeChanged(inPip: Boolean, config: Configuration) {
    super.onPictureInPictureModeChanged(inPip, config)
    if (inPip) entered = true else if (entered && !started) finish()
  }

  private fun drawTime() {
    clock.removeCallbacks(tick)
    val remaining = RestDisplay.endAt - System.currentTimeMillis()
    if (remaining <= 0L || isFinishing) {
      if (!isFinishing) finish()
      return
    }
    val seconds = (remaining + 999) / 1000
    clock.text = String.format(Locale.US, "%d:%02d", seconds / 60, seconds % 60)
    clock.postDelayed(tick, (remaining - 1) % 1000 + 1)
  }

  override fun onStop() {
    started = false
    clock.removeCallbacks(tick)
    // Android can park a dismissed clock as a hidden task. The stop and
    // picture-in-picture callbacks can arrive in either order.
    if (entered && !isInPictureInPictureMode) finish()
    super.onStop()
  }

  override fun onDestroy() {
    if (active.get() === this) active.clear()
    clock.removeCallbacks(tick)
    super.onDestroy()
  }
}
