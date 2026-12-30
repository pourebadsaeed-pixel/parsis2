package ir.parsis.app;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.StatFs;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "OfflineAssistant")
public class OfflineAssistantPlugin extends Plugin {
    private static final String TAG = "ParsisOfflineAI";
    private static final String MODEL_FILE = "Qwen3-1.7B-Q4_K_M.gguf";
    private static final String MODEL_URL =
        "https://huggingface.co/ggml-org/Qwen3-1.7B-GGUF/resolve/" +
        "daeb8e2d528a760970442092f6bf1e55c3b659eb/Qwen3-1.7B-Q4_K_M.gguf?download=true";
    private static final String MODEL_SHA256 =
        "d2387ca2dbfee2ffabce7120d3770dadca0b293052bc2f0e138fdc940d9bc7b5";

    private static final ExecutorService DOWNLOAD_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final ExecutorService INFERENCE_EXECUTOR = Executors.newSingleThreadExecutor();

    private static volatile boolean nativeLibraryLoaded = false;
    private static volatile boolean modelLoaded = false;
    private static volatile boolean downloadCancelled = false;
    private static volatile HttpURLConnection activeConnection;
    private static volatile boolean downloadInProgress = false;

    static {
        try {
            System.loadLibrary("parsis-offline");
            nativeLibraryLoaded = true;
        } catch (Throwable error) {
            Log.e(TAG, "Offline native library is unavailable", error);
        }
    }

    private static native boolean nativeAvailable();
    private static native int nativeLoadModel(String modelPath, int contextSize);
    private static native String nativeGenerate(String prompt, int maxTokens);
    private static native void nativeRelease();

    private File modelDirectory() {
        File dir = new File(getContext().getFilesDir(), "offline-assistant");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private File modelFile() {
        return new File(modelDirectory(), MODEL_FILE);
    }

    private File partialFile() {
        return new File(modelDirectory(), MODEL_FILE + ".part");
    }

    private long availableBytes() {
        try {
            return new StatFs(getContext().getFilesDir().getAbsolutePath()).getAvailableBytes();
        } catch (Throwable error) {
            return 0L;
        }
    }

    private long availableMemoryBytes() {
        try {
            ActivityManager manager = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
            manager.getMemoryInfo(info);
            return info.availMem;
        } catch (Throwable error) {
            return 0L;
        }
    }

    private JSObject statusObject() {
        File model = modelFile();
        File partial = partialFile();
        JSObject result = new JSObject();
        boolean arm64 = false;
        if (Build.SUPPORTED_ABIS != null) {
            for (String abi : Build.SUPPORTED_ABIS) {
                if ("arm64-v8a".equals(abi)) arm64 = true;
            }
        }
        boolean engine = nativeLibraryLoaded && nativeAvailable();
        result.put("nativeAvailable", engine);
        result.put("modelDownloaded", model.isFile() && model.length() > 0);
        result.put("modelLoaded", modelLoaded);
        result.put("modelBytes", model.isFile() ? model.length() : 0L);
        result.put("partialBytes", partial.isFile() ? partial.length() : 0L);
        result.put("availableStorageBytes", availableBytes());
        result.put("availableMemoryBytes", availableMemoryBytes());
        result.put("arm64Supported", arm64);
        result.put("androidSdk", Build.VERSION.SDK_INT);
        result.put("modelName", MODEL_FILE);
        result.put("downloadInProgress", downloadInProgress);
        return result;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        try {
            call.resolve(statusObject());
        } catch (Throwable error) {
            call.reject("offline-status-failed: " + error.getMessage());
        }
    }

    @PluginMethod
    public void downloadModel(PluginCall call) {
        if (downloadInProgress) {
            call.reject("دانلود مدل از قبل در حال انجام است.");
            return;
        }
        if (modelFile().isFile() && modelFile().length() > 0) {
            call.resolve(statusObject());
            return;
        }
        if (!nativeLibraryLoaded || !nativeAvailable()) {
            call.reject("موتور محلی روی این معماری دستگاه در دسترس نیست.");
            return;
        }
        long free = availableBytes();
        if (free > 0 && free < 1500L * 1024L * 1024L) {
            call.reject("برای دریافت مدل حداقل ۱٫۵ گیگابایت فضای خالی لازم است.");
            return;
        }

        downloadCancelled = false;
        downloadInProgress = true;
        DOWNLOAD_EXECUTOR.execute(() -> {
            HttpURLConnection connection = null;
            try {
                File part = partialFile();
                long offset = part.isFile() ? part.length() : 0L;
                URL url = new URL(MODEL_URL);
                connection = (HttpURLConnection) url.openConnection();
                activeConnection = connection;
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(25000);
                connection.setReadTimeout(60000);
                connection.setRequestProperty("User-Agent", "Parsis-OfflineAssistant/2.8.44");
                if (offset > 0) connection.setRequestProperty("Range", "bytes=" + offset + "-");

                int code = connection.getResponseCode();
                if (downloadCancelled) throw new InterruptedException("download-cancelled");
                if (!"https".equalsIgnoreCase(connection.getURL().getProtocol())) {
                    throw new SecurityException("Model download did not remain on HTTPS.");
                }

                boolean append = code == HttpURLConnection.HTTP_PARTIAL && offset > 0;
                if (append) {
                    String contentRange = connection.getHeaderField("Content-Range");
                    if (contentRange == null || !contentRange.startsWith("bytes " + offset + "-")) {
                        throw new java.io.IOException("سرور محدودهٔ ادامهٔ دانلود را تأیید نکرد.");
                    }
                }
                if (!append && code != HttpURLConnection.HTTP_OK) {
                    throw new java.io.IOException("HTTP " + code);
                }
                if (!append) offset = 0L;

                int contentLength = connection.getContentLength();
                long totalBytes = contentLength > 0 ? offset + contentLength : -1L;
                if (totalBytes > 0 && availableBytes() > 0 && availableBytes() < (totalBytes - offset) + 128L * 1024L * 1024L) {
                    throw new java.io.IOException("فضای کافی برای تکمیل دانلود وجود ندارد.");
                }

                long downloaded = offset;
                long lastEventAt = 0L;
                try (InputStream input = new BufferedInputStream(connection.getInputStream());
                     FileOutputStream output = new FileOutputStream(part, append)) {
                    byte[] buffer = new byte[128 * 1024];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        if (downloadCancelled) throw new InterruptedException("download-cancelled");
                        output.write(buffer, 0, count);
                        downloaded += count;
                        long now = System.currentTimeMillis();
                        if (now - lastEventAt >= 500L) {
                            notifyDownloadProgress(downloaded, totalBytes);
                            lastEventAt = now;
                        }
                    }
                    output.getFD().sync();
                }

                if (downloadCancelled) throw new InterruptedException("download-cancelled");
                notifyDownloadProgress(downloaded, totalBytes);

                String actualHash = sha256(part);
                if (!MODEL_SHA256.equalsIgnoreCase(actualHash)) {
                    // A partial or substituted file must never be treated as an installable model.
                    part.delete();
                    throw new SecurityException("SHA-256 مدل با مقدار معتبر یکسان نیست.");
                }

                File destination = modelFile();
                if (destination.exists() && !destination.delete()) {
                    throw new java.io.IOException("حذف فایل مدل قبلی ناموفق بود.");
                }
                if (!part.renameTo(destination)) {
                    throw new java.io.IOException("انتقال فایل مدل به فضای داخلی ناموفق بود.");
                }

                JSObject result = statusObject();
                result.put("sha256Verified", true);
                call.resolve(result);
            } catch (InterruptedException cancelled) {
                call.reject("دانلود لغو شد؛ بخش دریافت‌شده برای ادامه در اجرای بعدی حفظ شد.");
            } catch (Throwable error) {
                Log.e(TAG, "Offline model download failed", error);
                call.reject("دریافت مدل ناموفق بود: " + (error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage()));
            } finally {
                activeConnection = null;
                downloadInProgress = false;
                if (connection != null) connection.disconnect();
                notifyDownloadProgress(partialFile().isFile() ? partialFile().length() : 0L, -1L);
            }
        });
    }

    private void notifyDownloadProgress(long received, long total) {
        JSObject event = new JSObject();
        event.put("receivedBytes", received);
        event.put("totalBytes", total);
        event.put("percent", total > 0 ? Math.min(100, (int) ((received * 100L) / total)) : -1);
        notifyListeners("downloadProgress", event);
    }

    private String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new BufferedInputStream(new FileInputStream(file))) {
            byte[] buffer = new byte[256 * 1024];
            int count;
            while ((count = input.read(buffer)) != -1) digest.update(buffer, 0, count);
        }
        StringBuilder out = new StringBuilder(64);
        for (byte value : digest.digest()) out.append(String.format(java.util.Locale.US, "%02x", value & 0xff));
        return out.toString();
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        downloadCancelled = true;
        HttpURLConnection connection = activeConnection;
        if (connection != null) connection.disconnect();
        JSObject result = new JSObject();
        result.put("cancelRequested", true);
        call.resolve(result);
    }

    @PluginMethod
    public void deleteModel(PluginCall call) {
        INFERENCE_EXECUTOR.execute(() -> {
            try {
                if (nativeLibraryLoaded && nativeAvailable()) nativeRelease();
                modelLoaded = false;
                File model = modelFile();
                File partial = partialFile();
                boolean ok = (!model.exists() || model.delete()) && (!partial.exists() || partial.delete());
                if (!ok) throw new java.io.IOException("پاک‌کردن فایل‌های مدل ناموفق بود.");
                call.resolve(statusObject());
            } catch (Throwable error) {
                call.reject("حذف مدل ناموفق بود: " + String.valueOf(error.getMessage()));
            }
        });
    }

    @PluginMethod
    public void loadModel(PluginCall call) {
        if (!nativeLibraryLoaded || !nativeAvailable()) {
            call.reject("موتور آفلاین روی این دستگاه پشتیبانی نمی‌شود.");
            return;
        }
        File model = modelFile();
        if (!model.isFile() || model.length() == 0) {
            call.reject("ابتدا باید مدل زبانی دریافت شود.");
            return;
        }
        long freeMemory = availableMemoryBytes();
        if (freeMemory > 0 && freeMemory < 1500L * 1024L * 1024L) {
            call.reject("حافظهٔ آزاد دستگاه برای بارگذاری امن مدل کافی نیست. برنامه‌های دیگر را ببندید و دوباره تلاش کنید.");
            return;
        }
        int contextSize = call.getInt("contextSize", 2048);
        contextSize = Math.max(512, Math.min(2048, contextSize));
        final int selectedContext = contextSize;
        INFERENCE_EXECUTOR.execute(() -> {
            try {
                int result = nativeLoadModel(model.getAbsolutePath(), selectedContext);
                if (result != 0) throw new java.io.IOException("native-load-code-" + result);
                modelLoaded = true;
                call.resolve(statusObject());
            } catch (Throwable error) {
                modelLoaded = false;
                Log.e(TAG, "Offline model loading failed", error);
                call.reject("بارگذاری مدل محلی ناموفق بود: " + (error.getMessage() == null ? "خطای نامشخص" : error.getMessage()));
            }
        });
    }

    @PluginMethod
    public void generate(PluginCall call) {
        if (!modelLoaded || !nativeLibraryLoaded || !nativeAvailable()) {
            call.reject("مدل آفلاین بارگذاری نشده است.");
            return;
        }
        String prompt = call.getString("prompt", "");
        if (prompt == null || prompt.trim().isEmpty()) {
            call.reject("پرسش خالی است.");
            return;
        }
        if (prompt.length() > 40000) {
            call.reject("حجم داده برای این مدل بیش از حد مجاز است.");
            return;
        }
        int maxTokens = Math.max(32, Math.min(320, call.getInt("maxTokens", 240)));
        final String selectedPrompt = prompt;
        final int selectedTokens = maxTokens;
        INFERENCE_EXECUTOR.execute(() -> {
            try {
                String answer = nativeGenerate(selectedPrompt, selectedTokens);
                if (answer == null || answer.trim().isEmpty()) throw new java.io.IOException("empty-answer");
                if (answer.startsWith("__PARSIS_ERROR__:")) throw new java.io.IOException(answer.substring("__PARSIS_ERROR__:".length()));
                JSObject result = new JSObject();
                result.put("text", answer.trim());
                result.put("offline", true);
                result.put("source", "local-parsis-data");
                call.resolve(result);
            } catch (Throwable error) {
                Log.e(TAG, "Offline generation failed", error);
                call.reject("تولید پاسخ محلی ناموفق بود: " + (error.getMessage() == null ? "خطای نامشخص" : error.getMessage()));
            }
        });
    }

    @PluginMethod
    public void releaseModel(PluginCall call) {
        INFERENCE_EXECUTOR.execute(() -> {
            try {
                if (nativeLibraryLoaded && nativeAvailable()) nativeRelease();
                modelLoaded = false;
                call.resolve(statusObject());
            } catch (Throwable error) {
                call.reject("آزادسازی مدل ناموفق بود: " + String.valueOf(error.getMessage()));
            }
        });
    }
}
