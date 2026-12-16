package com.openia.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {

    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        web.setBackgroundColor(0xFF212121);
        setContentView(web);

        WebSettings ajustes = web.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true);
        ajustes.setAllowFileAccess(false);
        ajustes.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        // La página usa "OpenIA.guardar(...)" para guardar archivos en Descargas
        web.addJavascriptInterface(new Puente(), "OpenIA");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest peticion) {
                Uri destino = peticion.getUrl();
                Uri propia = Uri.parse(BuildConfig.APP_URL);
                String host = destino.getHost();
                if (host != null && host.equals(propia.getHost())) {
                    return false; // se queda dentro de la app
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, destino)); // enlaces externos: navegador
                } catch (Exception e) {
                    // no hay app para abrirlo
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView vista, WebResourceRequest peticion, WebResourceError error) {
                if (peticion.isForMainFrame()) {
                    vista.loadDataWithBaseURL(null, paginaSinConexion(), "text/html", "utf-8", null);
                }
            }
        });

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(BuildConfig.APP_URL);
        }
    }

    private String paginaSinConexion() {
        return "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;"
                + "justify-content:center;background:#212121;color:#ececec;font-family:sans-serif;text-align:center'>"
                + "<h2>Sin conexión</h2><p>No se pudo abrir Open IA.</p>"
                + "<button style='padding:12px 24px;border-radius:24px;border:0;font-size:16px' "
                + "onclick=\"location.href='" + BuildConfig.APP_URL + "'\">Reintentar</button>"
                + "</body></html>";
    }

    @Override
    protected void onSaveInstanceState(Bundle salida) {
        super.onSaveInstanceState(salida);
        web.saveState(salida);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void aviso(final String texto) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, texto, Toast.LENGTH_LONG).show();
            }
        });
    }

    private class Puente {
        @JavascriptInterface
        public void guardar(String nombre, String texto) {
            try {
                String limpio = (nombre == null) ? "" : nombre.replaceAll("[^A-Za-z0-9._-]", "_");
                if (limpio.isEmpty()) {
                    limpio = "archivo.txt";
                }
                byte[] datos = (texto == null ? "" : texto).getBytes(StandardCharsets.UTF_8);
                String donde;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues valores = new ContentValues();
                    valores.put(MediaStore.Downloads.DISPLAY_NAME, limpio);
                    valores.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
                    valores.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, valores);
                    if (uri == null) {
                        throw new Exception("sin acceso");
                    }
                    try (OutputStream salida = getContentResolver().openOutputStream(uri)) {
                        salida.write(datos);
                    }
                    donde = "Descargas";
                } else {
                    File carpeta = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    File archivo = new File(carpeta, limpio);
                    try (FileOutputStream salida = new FileOutputStream(archivo)) {
                        salida.write(datos);
                    }
                    donde = carpeta.getPath();
                }
                aviso("Guardado en " + donde + ": " + limpio);
            } catch (Exception e) {
                aviso("No se pudo guardar el archivo");
            }
        }
    }
}
