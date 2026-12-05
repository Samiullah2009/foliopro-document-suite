import fs from 'fs';
import path from 'path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

if (!manifest.includes('READ_EXTERNAL_STORAGE')) {
  manifest = manifest.replace(
    '<uses-permission android:name="android.permission.INTERNET" />',
    `<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />`
  );
}

if (!manifest.includes('android:launchMode="singleTask"')) {
  manifest = manifest.replace(
    'android:name=".MainActivity"',
    'android:name=".MainActivity"\n            android:launchMode="singleTask"'
  );
}

const fileIntentFilters = `
            <!-- Explicit document MIME types so Android shows "Open with FolioPro (Just once / Always)" -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
                <data android:mimeType="application/pdf" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
                <data android:mimeType="application/msword" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.presentationml.presentation" />
                <data android:mimeType="application/vnd.ms-powerpoint" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
                <data android:mimeType="application/vnd.ms-excel" />
                <data android:mimeType="application/vnd.oasis.opendocument.spreadsheet" />
                <data android:mimeType="application/rtf" />
                <data android:mimeType="text/rtf" />
                <data android:mimeType="text/plain" />
                <data android:mimeType="text/markdown" />
                <data android:mimeType="text/x-markdown" />
                <data android:mimeType="text/csv" />
                <data android:mimeType="text/comma-separated-values" />
                <data android:mimeType="text/html" />
                <data android:mimeType="application/json" />
                <data android:mimeType="application/vnd.oasis.opendocument.text" />
                <data android:mimeType="application/epub+zip" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
                <data android:host="*" />
                <data android:mimeType="*/*" />
                <data android:pathPattern=".*\\.pdf" />
                <data android:pathPattern=".*\\.PDF" />
                <data android:pathPattern=".*\\.docx" />
                <data android:pathPattern=".*\\.DOCX" />
                <data android:pathPattern=".*\\.pptx" />
                <data android:pathPattern=".*\\.PPTX" />
                <data android:pathPattern=".*\\.xlsx" />
                <data android:pathPattern=".*\\.XLSX" />
                <data android:pathPattern=".*\\.xls" />
                <data android:pathPattern=".*\\.XLS" />
                <data android:pathPattern=".*\\.ods" />
                <data android:pathPattern=".*\\.ODS" />
                <data android:pathPattern=".*\\.txt" />
                <data android:pathPattern=".*\\.md" />
                <data android:pathPattern=".*\\.rtf" />
                <data android:pathPattern=".*\\.csv" />
                <data android:pathPattern=".*\\.odt" />
                <data android:pathPattern=".*\\.epub" />
                <data android:pathPattern=".*\\.html" />
                <data android:pathPattern=".*\\.json" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="application/pdf" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.wordprocessingml.document" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.presentationml.presentation" />
                <data android:mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
                <data android:mimeType="application/vnd.ms-excel" />
                <data android:mimeType="text/*" />
                <data android:mimeType="application/octet-stream" />
            </intent-filter>`;

if (!manifest.includes('android.intent.action.VIEW')) {
  manifest = manifest.replace(
    '</activity>',
    `${fileIntentFilters}\n        </activity>`
  );
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// Bump Android versionCode & versionName to v2.01
const gradlePath = path.resolve('android/app/build.gradle');
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, 'versionCode 201');
  gradle = gradle.replace(/versionName\s+"[^"]+"/, 'versionName "2.0.1"');
  fs.writeFileSync(gradlePath, gradle, 'utf8');
}

// Set adaptive icon background to deep sapphire #0D2464 so launcher icon never shows white edges
const icBgPath = path.resolve('android/app/src/main/res/values/ic_launcher_background.xml');
fs.mkdirSync(path.dirname(icBgPath), { recursive: true });
fs.writeFileSync(
  icBgPath,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">#0D2464</color>\n</resources>\n`,
  'utf8'
);

const mainActivityPath = path.resolve('android/app/src/main/java/app/foliopro/suite/MainActivity.java');
const mainActivityJava = `package app.foliopro.suite;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private volatile String pendingJsonPayload = null;
    private volatile boolean immersiveEnabled = true;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable hideSystemBarsRunnable = this::applyImmersiveHide;

    public class FolioBridge {
        @JavascriptInterface
        public String consumePendingFile() {
            String out = pendingJsonPayload;
            pendingJsonPayload = null;
            return out != null ? out : "";
        }

        @JavascriptInterface
        public void setImmersiveMode(boolean enabled) {
            immersiveEnabled = enabled;
            runOnUiThread(() -> {
                if (enabled) {
                    scheduleImmersiveHide(2400);
                } else {
                    mainHandler.removeCallbacks(hideSystemBarsRunnable);
                    showSystemBars();
                }
            });
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureEdgeToEdgeCutout();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new FolioBridge(), "FolioNative");
        }
        handleIncomingIntent(getIntent());
        scheduleImmersiveHide(2200);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && immersiveEnabled) {
            scheduleImmersiveHide(1800);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private void configureEdgeToEdgeCutout() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (view, insets) -> {
            if (immersiveEnabled && insets.isVisible(WindowInsetsCompat.Type.systemBars())) {
                scheduleImmersiveHide(2600);
            }
            return ViewCompat.onApplyWindowInsets(view, insets);
        });
    }

    private void scheduleImmersiveHide(long delayMs) {
        mainHandler.removeCallbacks(hideSystemBarsRunnable);
        if (immersiveEnabled) {
            mainHandler.postDelayed(hideSystemBarsRunnable, delayMs);
        }
    }

    private void applyImmersiveHide() {
        if (!immersiveEnabled || isFinishing()) return;
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }
    }

    private void showSystemBars() {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.show(WindowInsetsCompat.Type.systemBars());
        }
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(action)) {
            uri = intent.getData();
        } else if (Intent.ACTION_SEND.equals(action)) {
            uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        }
        if (uri == null) return;

        final Uri targetUri = uri;
        final String mime = intent.getType() != null ? intent.getType() : getContentResolver().getType(targetUri);

        new Thread(() -> {
            try {
                String name = resolveFileName(targetUri);
                InputStream is = getContentResolver().openInputStream(targetUri);
                if (is == null) return;
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[16384];
                int nRead;
                while ((nRead = is.read(chunk)) != -1) {
                    buffer.write(chunk, 0, nRead);
                }
                is.close();

                String b64 = Base64.encodeToString(buffer.toByteArray(), Base64.NO_WRAP);
                JSONObject obj = new JSONObject();
                obj.put("name", name);
                obj.put("mime", mime != null ? mime : "application/octet-stream");
                obj.put("base64", b64);
                pendingJsonPayload = obj.toString();

                String js = "if(window.__folioOpenExternalFile){window.__folioOpenExternalFile(" +
                    JSONObject.quote(name) + "," +
                    JSONObject.quote(mime != null ? mime : "application/octet-stream") + "," +
                    JSONObject.quote(b64) + ");}";
                runOnUiThread(() -> {
                    if (this.bridge != null && this.bridge.getWebView() != null) {
                        WebView wv = this.bridge.getWebView();
                        wv.evaluateJavascript(js, null);
                    }
                });
            } catch (Exception ignored) {
            }
        }).start();
    }

    private String resolveFileName(Uri uri) {
        String result = null;
        if ("content".equals(uri.getScheme())) {
            try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) result = cursor.getString(idx);
                }
            } catch (Exception ignored) {
            }
        }
        if (result == null) {
            result = uri.getLastPathSegment();
        }
        return result != null ? result : "document.pdf";
    }
}
`;

fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
console.log('Configured AndroidManifest.xml, v2.00 build.gradle, edge-to-edge cutout, and MainActivity.java FolioBridge');
