#include <jni.h>

extern "C" JNIEXPORT jboolean JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeAvailable(JNIEnv *, jclass) {
    return JNI_FALSE;
}

extern "C" JNIEXPORT jint JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeLoadModel(JNIEnv *, jclass, jstring, jint) {
    return -100;
}

extern "C" JNIEXPORT jstring JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeGenerate(JNIEnv * env, jclass, jstring, jint) {
    return env->NewStringUTF("__PARSIS_ERROR__:این دستگاه از موتور محلی ۶۴ بیتی پشتیبانی نمی‌کند.");
}

extern "C" JNIEXPORT void JNICALL
Java_ir_parsis_app_OfflineAssistantPlugin_nativeRelease(JNIEnv *, jclass) {
}
