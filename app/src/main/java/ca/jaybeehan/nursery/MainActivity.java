package ca.jaybeehan.nursery;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

/** A thin shell: the app itself is the web page in assets. This adds storage, GPS and files. */
public class MainActivity extends Activity implements LocationListener {
    private static final int ASK_GPS = 1, SAVE_FILE = 2, OPEN_FILE = 3, SAVE_PDF = 4;
    private WebView web;
    private LocationManager gps;
    private boolean wantGps, resumed;
    private String pendingExport;
    private byte[] pendingPdf;
    private Uri lastPdf;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        gps = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true; // Nothing but the bundled page is ever shown here.
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsConfirm(WebView v, String url, String msg, final JsResult res) {
                new AlertDialog.Builder(MainActivity.this).setMessage(msg)
                        .setPositiveButton(android.R.string.ok, (d, w) -> res.confirm())
                        .setNegativeButton(android.R.string.cancel, (d, w) -> res.cancel())
                        .setOnCancelListener(d -> res.cancel()).show();
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    private void js(String code) {
        runOnUiThread(() -> web.evaluateJavascript(code, null));
    }

    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("onBack()", r -> { if (!"true".equals(r)) finish(); });
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (wantGps) startGps();
    }

    @Override
    protected void onPause() {
        resumed = false;
        gps.removeUpdates(this); // No location use while the app is off screen.
        super.onPause();
    }

    private boolean allowed() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void gpsFailed(String why) {
        wantGps = false;
        js("onGpsState(" + JSONObject.quote(why) + ")");
    }

    @SuppressLint("MissingPermission")
    private void startGps() {
        if (!allowed()) {
            requestPermissions(new String[] {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, ASK_GPS);
            return;
        }
        if (!gps.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            gpsFailed("Turn on Location in your phone's settings");
            return;
        }
        gps.removeUpdates(this);
        gps.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code != ASK_GPS || !wantGps) return;
        if (!allowed()) gpsFailed("Precise location is needed for yardages");
        else if (resumed) startGps();
    }

    @Override
    public void onLocationChanged(Location l) {
        js(String.format(Locale.US, "onGps(%.7f,%.7f,%.1f)", l.getLatitude(), l.getLongitude(), l.getAccuracy()));
    }

    @Override
    public void onProviderEnabled(String p) {}

    @Override
    public void onProviderDisabled(String p) {
        gpsFailed("Location was turned off");
    }

    @Override
    public void onStatusChanged(String p, int s, Bundle b) {}

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (code == SAVE_FILE && pendingExport != null) {
                try (OutputStream o = getContentResolver().openOutputStream(uri, "wt")) {
                    o.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                }
                js("toast('Backup saved')");
            } else if (code == SAVE_PDF && pendingPdf != null) {
                try (OutputStream o = getContentResolver().openOutputStream(uri, "wt")) {
                    o.write(pendingPdf);
                }
                pendingPdf = null;
                js("toast('Booklet saved')");
            } else if (code == OPEN_FILE) {
                try (InputStream i = getContentResolver().openInputStream(uri)) {
                    js("onImport(" + JSONObject.quote(readAll(i)) + ")");
                }
            }
        } catch (IOException | RuntimeException e) {
            js("toast('That file could not be used')");
        }
    }

    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private class Bridge {
        private final AtomicFile file = new AtomicFile(new File(getFilesDir(), "nursery.json"));

        @JavascriptInterface
        public synchronized String load() {
            try (InputStream i = file.openRead()) {
                return readAll(i);
            } catch (IOException e) {
                return "";
            }
        }

        @JavascriptInterface
        public synchronized void save(String text) throws IOException {
            FileOutputStream o = file.startWrite();
            try {
                o.write(text.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(o);
            } catch (IOException e) {
                file.failWrite(o);
                throw e;
            }
        }

        @JavascriptInterface
        public void gpsOn() {
            runOnUiThread(() -> { wantGps = true; startGps(); });
        }

        @JavascriptInterface
        public void gpsOff() {
            runOnUiThread(() -> { wantGps = false; gps.removeUpdates(MainActivity.this); });
        }

        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public int version() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public void open(String url) {
            if (!url.startsWith("https://github.com/jaybeehan/")) return;
            startSafely(new Intent(Intent.ACTION_VIEW, Uri.parse(url)), 0);
        }

        @JavascriptInterface
        public void exportData(String text) {
            pendingExport = text;
            startSafely(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, "nursery-backup.json"), SAVE_FILE);
        }

        @JavascriptInterface
        public void importData() {
            startSafely(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN_FILE);
        }

        /** Puts a finished PDF in Downloads. Before Android 10 that needs the system's save screen. */
        @JavascriptInterface
        public void savePdf(String base64, String name) {
            byte[] pdf = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                pendingPdf = pdf;
                startSafely(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/pdf").putExtra(Intent.EXTRA_TITLE, name), SAVE_PDF);
                return;
            }
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = null;
            try {
                uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream o = getContentResolver().openOutputStream(uri)) {
                    o.write(pdf);
                }
                lastPdf = uri;
                js("onPdfSaved(" + JSONObject.quote(name) + ")");
            } catch (IOException | RuntimeException e) {
                if (uri != null) getContentResolver().delete(uri, null, null);
                js("toast('Could not save the PDF')");
            }
        }

        @JavascriptInterface
        public void openPdf() {
            if (lastPdf == null) return;
            startSafely(new Intent(Intent.ACTION_VIEW).setDataAndType(lastPdf, "application/pdf")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), 0);
        }

        private void startSafely(Intent i, int code) {
            runOnUiThread(() -> {
                try {
                    if (code == 0) startActivity(i); else startActivityForResult(i, code);
                } catch (ActivityNotFoundException e) {
                    js("toast('No app on this phone can do that')");
                }
            });
        }
    }
}
