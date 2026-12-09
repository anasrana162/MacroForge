package com.macroforge

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.MimeTypeMap
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.MediaController
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import android.widget.VideoView
import androidx.core.content.FileProvider
import java.io.File
import java.util.Locale

/**
 * Lightweight native Audio & Video player Activity launched from MacroForge File Manager.
 */
class MediaViewerActivity : Activity() {

    private var mediaPlayer: MediaPlayer? = null
    private var videoView: VideoView? = null
    private val uiHandler = Handler(Looper.getMainLooper())
    private var progressUpdater: Runnable? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val filePath = intent?.getStringExtra(EXTRA_FILE_PATH)?.trim().orEmpty()
        val isVideo = intent?.getBooleanExtra(EXTRA_IS_VIDEO, false) ?: false
        val file = File(filePath)
        if (!file.exists()) {
            Toast.makeText(this, "File not found", Toast.LENGTH_SHORT).show()
            finish()
            return
        }

        val dp = resources.displayMetrics.density
        fun Int.dp(): Int = (this * dp).toInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#050506"))
            fitsSystemWindows = true
        }

        // Top bar
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#111114"))
            setPadding(12.dp(), 12.dp(), 12.dp(), 12.dp())
        }

        val backBtn = Button(this).apply {
            text = "Back"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#25252D"))
            setPadding(14.dp(), 6.dp(), 14.dp(), 6.dp())
            setOnClickListener { finish() }
        }

        val titleView = TextView(this).apply {
            text = file.name
            setTextColor(Color.WHITE)
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
            setPadding(12.dp(), 0, 12.dp(), 0)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        val openWithBtn = Button(this).apply {
            text = "Open With"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#EF233C"))
            setPadding(14.dp(), 6.dp(), 14.dp(), 6.dp())
            setOnClickListener { openExternally(file) }
        }

        topBar.addView(backBtn)
        topBar.addView(titleView)
        topBar.addView(openWithBtn)
        root.addView(topBar)

        if (isVideo) {
            val frame = FrameLayout(this).apply {
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    0,
                    1f
                )
                setBackgroundColor(Color.BLACK)
            }
            val vv = VideoView(this).apply {
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    Gravity.CENTER
                )
            }
            val controller = MediaController(this)
            controller.setAnchorView(vv)
            vv.setMediaController(controller)
            vv.setVideoPath(file.absolutePath)
            vv.setOnErrorListener { _, _, _ ->
                Toast.makeText(this, "Codec unsupported — try Open With", Toast.LENGTH_LONG).show()
                true
            }
            vv.setOnPreparedListener {
                vv.start()
            }
            videoView = vv
            frame.addView(vv)
            root.addView(frame)
        } else {
            val audioBox = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(24.dp(), 24.dp(), 24.dp(), 24.dp())
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    0,
                    1f
                )
            }

            val iconLabel = TextView(this).apply {
                text = "AUDIO PLAYER"
                setTextColor(Color.parseColor("#EF233C"))
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                letterSpacing = 0.15f
            }

            val nameLabel = TextView(this).apply {
                text = file.name
                setTextColor(Color.WHITE)
                textSize = 20f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setPadding(0, 10.dp(), 0, 24.dp())
            }

            val timeLabel = TextView(this).apply {
                text = "00:00 / 00:00"
                setTextColor(Color.parseColor("#C4C4CC"))
                textSize = 14f
                setPadding(0, 0, 0, 12.dp())
            }

            val seekBar = SeekBar(this).apply {
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            }

            val playPauseBtn = Button(this).apply {
                text = "Pause"
                setTextColor(Color.WHITE)
                setBackgroundColor(Color.parseColor("#EF233C"))
                val lp = LinearLayout.LayoutParams(160.dp(), 48.dp())
                lp.topMargin = 24.dp()
                layoutParams = lp
            }

            audioBox.addView(iconLabel)
            audioBox.addView(nameLabel)
            audioBox.addView(timeLabel)
            audioBox.addView(seekBar)
            audioBox.addView(playPauseBtn)
            root.addView(audioBox)

            runCatching {
                val mp = MediaPlayer().apply {
                    setDataSource(file.absolutePath)
                    prepare()
                    start()
                }
                mediaPlayer = mp
                seekBar.max = mp.duration.coerceAtLeast(1)

                playPauseBtn.setOnClickListener {
                    if (mp.isPlaying) {
                        mp.pause()
                        playPauseBtn.text = "Play"
                    } else {
                        mp.start()
                        playPauseBtn.text = "Pause"
                    }
                }

                seekBar.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(sb: SeekBar?, progress: Int, fromUser: Boolean) {
                        if (fromUser) mp.seekTo(progress)
                    }
                    override fun onStartTrackingTouch(sb: SeekBar?) {}
                    override fun onStopTrackingTouch(sb: SeekBar?) {}
                })

                mp.setOnCompletionListener {
                    playPauseBtn.text = "Play"
                }

                val updater = object : Runnable {
                    override fun run() {
                        val player = mediaPlayer ?: return
                        runCatching {
                            val cur = player.currentPosition
                            val dur = player.duration.coerceAtLeast(1)
                            seekBar.progress = cur
                            timeLabel.text = "${formatTime(cur)} / ${formatTime(dur)}"
                        }
                        uiHandler.postDelayed(this, 400)
                    }
                }
                progressUpdater = updater
                uiHandler.post(updater)
            }.onFailure {
                Toast.makeText(this, "Cannot play audio: ${it.message}", Toast.LENGTH_LONG).show()
                playPauseBtn.visibility = View.GONE
            }
        }

        setContentView(root)
    }

    private fun openExternally(file: File) {
        runCatching {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val ext = file.extension.lowercase()
            val mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "*/*"
            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, mime)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(viewIntent, "Open with"))
        }.onFailure {
            Toast.makeText(this, "No external app available", Toast.LENGTH_SHORT).show()
        }
    }

    private fun formatTime(ms: Int): String {
        val totalSec = ms / 1000
        val mins = totalSec / 60
        val secs = totalSec % 60
        return String.format(Locale.US, "%02d:%02d", mins, secs)
    }

    override fun onDestroy() {
        progressUpdater?.let { uiHandler.removeCallbacks(it) }
        runCatching { videoView?.stopPlayback() }
        runCatching {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        }
        mediaPlayer = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_FILE_PATH = "file_path"
        const val EXTRA_IS_VIDEO = "is_video"
    }
}
