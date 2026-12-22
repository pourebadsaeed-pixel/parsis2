# Parsis Offline Assistant — v2.8.42 implementation plan

## Goals
Build a second, independent assistant that works without network access after optional model downloads. It must answer only from the active Parsis database and reports. It must not silently fall back to a cloud provider.

## Existing app constraints
- Preserve the existing cloud assistant, its settings, providers, and voice behavior unchanged.
- Preserve Android minSdk 22 (Android 5.1) unless a separately approved compatibility change is made.
- Do not bundle large models in the base APK.
- The feature is opt-in; model files live in app-private storage and can be removed from settings.
- Never send accounting records to a remote endpoint.

## Proposed local stack
- LLM: Qwen3-4B-GGUF Q4_K_M (approximately 2.5 GB download). Load through a maintained Android-compatible llama.cpp JNI integration. Keep context bounded and use non-thinking mode for conversational latency. Provide an explicit lower-memory profile / smaller model option if the target device cannot sustain the 4B model.
- Persian TTS: evaluate the MIT-licensed Mana Persian Piper VITS model (~63 MB) with Sherpa-ONNX runtime. Download voice assets on demand; do not bundle them. Add Persian text normalization, number/date expansion, sentence segmentation, and prosody pauses. Do not claim Gemini-equivalent naturalness; benchmark on actual devices and Persian sample sentences.
- Persian ASR: evaluate an Apache-2.0 Sherpa-ONNX Persian model bundle (Shenava Koochik) for fully offline microphone input. Download model files separately and expose microphone permission only when voice input is used.
- Runtime: native Android service/plugin exposed through the existing Capacitor Parsis bridge. All model downloads must be checksum-verified, resumable, cancellable, and stored in app-private files.

## Strict data boundary
- Build deterministic local query/report tools over Parsis DB stores; the LLM only translates user questions into allow-listed read-only query requests and explains returned results.
- Do not expose arbitrary SQL, filesystem access, network tools, or write operations to the LLM.
- Every numeric/accounting answer must be grounded in returned rows and include fiscal period and date scope where applicable.
- If the local data cannot answer, say so. Never infer missing balances or invent account names.
- The local assistant is read-only in its first release; voucher creation, editing, deletion, and posting are out of scope.

## Delivery stages
1. Inspect and fix the existing Persian handwriting ML Kit model-download/recognition failure with diagnostic evidence; retain minSdk 22.
2. Finish and verify the approved-voucher notes/attachments preview change already present on the 2.8.41 feature branch.
3. Add independent assistant UI and local model manager (download/progress/pause/resume/checksum/delete).
4. Integrate LLM runtime and the allow-listed accounting query layer.
5. Integrate Persian offline ASR and TTS as optional separate assets.
6. Run build, APK-size check, dependency/license audit, memory/latency tests, and device tests before marking complete.

## Voice quality acceptance
- Persian must be pronounced clearly with natural sentence pauses and normalized numbers/dates.
- The app must expose speaking rate and voice test controls.
- Compare the same fixed Persian sample set against the current system TTS and the selected local Piper voice on a physical Android device.
- A local voice is not represented as identical to Gemini; cloud TTS may sound more expressive, but is not used by this offline assistant.

## Known risks
- Qwen3-4B needs substantial RAM beyond its 2.5 GB on-disk file; device memory and thermal performance must be measured. Do not enable it by default on devices that fail the memory test.
- Fully offline speech quality depends on the selected Persian acoustic model and text front-end; homographs and ezafe may remain imperfect.
- Confirm all transitive licenses and redistribution requirements before packaging native runtimes or assets.
