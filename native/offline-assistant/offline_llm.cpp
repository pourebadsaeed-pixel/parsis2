#include <jni.h>
#include <android/log.h>
#include <llama.h>

#include <algorithm>
#include <cstdint>
#include <mutex>
#include <string>
#include <vector>
#include <unistd.h>

#define PARSIS_TAG "ParsisOfflineAI"
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, PARSIS_TAG, __VA_ARGS__)

namespace {
std::mutex g_mutex;
llama_model * g_model = nullptr;
llama_context * g_context = nullptr;
const llama_vocab * g_vocab = nullptr;
bool g_backend_ready = false;

void releaseLocked() {
    if (g_context) {
        llama_free(g_context);
        g_context = nullptr;
    }
    if (g_model) {
        llama_model_free(g_model);
        g_model = nullptr;
    }
    g_vocab = nullptr;
}

std::string jstringToUtf8(JNIEnv * env, jstring value) {
    if (!value) return {};
    const char * chars = env->GetStringUTFChars(value, nullptr);
    if (!chars) return {};
    std::string out(chars);
    env->ReleaseStringUTFChars(value, chars);
    return out;
}

jstring errorString(JNIEnv * env, const std::string & message) {
    return env->NewStringUTF((std::string("__PARSIS_ERROR__:") + message).c_str());
}

bool addAndDecode(
    llama_batch_ext * batch,
    llama_context * context,
    const llama_token * tokens,
    int32_t count,
    llama_pos startPosition
) {
    if (!batch || !context || !tokens || count <= 0) return false;
    llama_batch_ext_clear(batch);
    for (int32_t i = 0; i < count; ++i) {
        const int32_t index = llama_batch_ext_add_token(batch, 0, tokens[i]);
        if (index < 0) return false;
        const llama_pos position = startPosition + i;
        llama_batch_ext_set_pos(batch, index, &position);
    }
    llama_batch_ext_set_output_logits(batch, count - 1, true);
    return llama_process(context, LLAMA_PROCESS_TYPE_DECODE, batch) == 0;
}
} // namespace

extern "C" JNIEXPORT jboolean JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeAvailable(JNIEnv *, jclass) {
    return JNI_TRUE;
}

extern "C" JNIEXPORT jint JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeLoadModel(
    JNIEnv * env, jclass, jstring modelPath, jint requestedContext
) {
    std::lock_guard<std::mutex> guard(g_mutex);
    const std::string path = jstringToUtf8(env, modelPath);
    if (path.empty()) return -1;

    releaseLocked();
    if (!g_backend_ready) {
        llama_backend_init();
        g_backend_ready = true;
    }

    llama_model_params modelParams = llama_model_default_params();
    modelParams.n_gpu_layers = 0; // predictable CPU-only inference on supported devices
    g_model = llama_model_load_from_file(path.c_str(), modelParams);
    if (!g_model) {
        LOGE("llama_model_load_from_file failed");
        return -2;
    }

    g_vocab = llama_model_get_vocab(g_model);
    llama_context_params contextParams = llama_context_default_params();
    const int32_t trained = llama_model_n_ctx_train(g_model);
    int32_t contextSize = std::max(512, std::min(4096, static_cast<int32_t>(requestedContext)));
    if (trained > 0) contextSize = std::min(contextSize, trained);
    contextParams.n_ctx = static_cast<uint32_t>(contextSize);
    contextParams.n_batch = 256;
    contextParams.n_ubatch = 128;
    const int32_t processors = static_cast<int32_t>(sysconf(_SC_NPROCESSORS_ONLN));
    contextParams.n_threads = std::max(2, std::min(4, processors - 1));
    contextParams.n_threads_batch = contextParams.n_threads;
    contextParams.offload_kqv = false;

    g_context = llama_init_from_model(g_model, contextParams);
    if (!g_context) {
        LOGE("llama_init_from_model failed");
        releaseLocked();
        return -3;
    }
    return 0;
}

extern "C" JNIEXPORT jstring JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeGenerate(
    JNIEnv * env, jclass, jstring promptValue, jint requestedTokens
) {
    std::lock_guard<std::mutex> guard(g_mutex);
    if (!g_model || !g_context || !g_vocab) {
        return errorString(env, "ابتدا مدل آفلاین را بارگذاری کنید.");
    }

    const std::string prompt = jstringToUtf8(env, promptValue);
    if (prompt.empty()) return errorString(env, "متن پرسش خالی است.");
    if (prompt.size() > 90000) return errorString(env, "حجم اطلاعات ارسالی بیش از حد مجاز است.");

    llama_memory_clear(llama_get_memory(g_context), true);

    const int32_t tokenCount = -llama_tokenize(
        g_vocab,
        prompt.c_str(),
        static_cast<int32_t>(prompt.size()),
        nullptr,
        0,
        true,
        true
    );
    if (tokenCount <= 0 || tokenCount > static_cast<int32_t>(llama_n_ctx(g_context)) - 32) {
        return errorString(env, "اطلاعات پرسش از ظرفیت مدل بیشتر است؛ لطفاً پرسش را محدودتر کنید.");
    }

    std::vector<llama_token> promptTokens(static_cast<size_t>(tokenCount));
    const int32_t tokenized = llama_tokenize(
        g_vocab,
        prompt.c_str(),
        static_cast<int32_t>(prompt.size()),
        promptTokens.data(),
        tokenCount,
        true,
        true
    );
    if (tokenized < 0) return errorString(env, "تبدیل متن ورودی به توکن ناموفق بود.");

    llama_batch_ext * batch = llama_batch_ext_init(g_context);
    if (!batch) return errorString(env, "ساخت حافظهٔ پردازش مدل ناموفق بود.");

    bool ok = true;
    int32_t offset = 0;
    while (offset < tokenCount) {
        const int32_t n = std::min(256, tokenCount - offset);
        if (!addAndDecode(batch, g_context, promptTokens.data() + offset, n, offset)) {
            ok = false;
            break;
        }
        offset += n;
    }

    if (!ok) {
        llama_batch_ext_free(batch);
        llama_memory_clear(llama_get_memory(g_context), true);
        return errorString(env, "پردازش ورودی توسط مدل ناموفق بود.");
    }

    llama_sampler * sampler = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(sampler, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(sampler, llama_sampler_init_top_p(0.90f, 1));
    llama_sampler_chain_add(sampler, llama_sampler_init_temp(0.25f));
    llama_sampler_chain_add(sampler, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    const int32_t maxTokens = std::max(16, std::min(384, static_cast<int32_t>(requestedTokens)));
    std::string answer;
    answer.reserve(4096);
    llama_token nextToken = LLAMA_TOKEN_NULL;
    const llama_pos contextLimit = static_cast<llama_pos>(llama_n_ctx(g_context));

    for (int32_t step = 0; step < maxTokens; ++step) {
        nextToken = llama_sampler_sample(sampler, g_context, -1);
        if (llama_vocab_is_eog(g_vocab, nextToken)) break;

        llama_sampler_accept(sampler, nextToken);
        char pieceBuffer[4096];
        int32_t pieceSize = llama_token_to_piece(
            g_vocab, nextToken, pieceBuffer, static_cast<int32_t>(sizeof(pieceBuffer)), 0, false
        );
        if (pieceSize > 0) answer.append(pieceBuffer, static_cast<size_t>(pieceSize));

        const llama_pos position = static_cast<llama_pos>(tokenCount + step);
        if (position + 1 >= contextLimit) break;
        if (!addAndDecode(batch, g_context, &nextToken, 1, position)) {
            LOGE("llama_process failed during token generation at step %d", step);
            break;
        }
    }

    llama_sampler_free(sampler);
    llama_batch_ext_free(batch);
    llama_memory_clear(llama_get_memory(g_context), true);

    if (answer.empty()) return errorString(env, "مدل پاسخ متنی تولید نکرد.");
    return env->NewStringUTF(answer.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeRelease(JNIEnv *, jclass) {
    std::lock_guard<std::mutex> guard(g_mutex);
    releaseLocked();
}
