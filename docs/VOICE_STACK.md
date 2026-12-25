# Voice stack evaluation

Research checked on 2026-12-25. This is a source-based compatibility assessment, not an SAARTHI accuracy or latency benchmark.

## What is in the application today

The browser `SpeechRecognition` API transcribes commands and browser `speechSynthesis` speaks replies. Recognition is started by a user action, and Chromium-based browsers may send audio to their configured speech service. The application does not currently host an ASR or TTS model and does not retain audio. A local `Alt+Shift+V` shortcut is available as an alternative to locating the microphone button. Browser microphone permission still requires an explicit user gesture.

## ASR candidates

| Candidate | Verified capabilities and license | Gaps for SAARTHI |
| --- | --- | --- |
| [AI4Bharat IndicConformerASR](https://github.com/AI4Bharat/IndicConformerASR) | The repository lists per-language Hindi and Marathi hybrid CTC-RNNT models, a 600M multilingual model, and an MIT license. The Hindi model card specifies 16 kHz mono input and a 120M-parameter encoder. | The documented setup uses AI4Bharat NeMo. The repository does not establish a Windows CPU deployment path, end-user latency/RAM, English coverage in the multilingual model, or code-mixed Hinglish quality. No SAARTHI-domain benchmark is available. |
| [Whisper / whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Whisper's tokenizer includes `en`, `hi`, and `mr`. Whisper's code and model weights are MIT-licensed. `whisper.cpp` provides a C/C++ implementation and HTTP `/inference` server; the project documents model files from 75 MiB (`tiny`) and 142 MiB (`base`) upward. | The documented HTTP interface transcribes uploaded audio rather than delivering streaming partials. OpenAI reports model size and GPU memory estimates, not this project's CPU RAM or latency. Hindi, Marathi, and English are supported languages, but code-switching and SAARTHI command accuracy have not been measured here. |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 runtime; supports offline recognition and documents Windows builds and streaming APIs. | It is an inference runtime, not a model. Each ONNX model has its own language coverage and license. No specific, commercially cleared streaming model covering SAARTHI's English/Hindi/Marathi plus Hinglish needs was verified in this assessment. |

### ASR recommendation

Use `whisper.cpp` as the first self-hosted fallback candidate, behind an application-owned ASR provider interface. It offers the most direct local Windows/server integration among the checked candidates and the upstream Whisper tokenizer explicitly includes English, Hindi, and Marathi. Prefer multilingual `base` or `small` rather than an `.en` checkpoint; select between them only after measuring command error rate and end-to-end delay on the intended CPU. Keep the existing browser recognizer as an optional fast path, not the only recovery option.

Do not claim Hinglish/code-mix support from language lists alone. Before release, evaluate English, Hindi, Marathi, Romanized Hinglish and code-switched science vocabulary with blind students on the target hardware. Record command success, correction rate, recognition latency, cold-start time, peak RAM, and behavior after network loss. No results are claimed by this document.

`whisper.cpp` is a recommended integration target, not an integrated or deployed ASR service in this change. A production deployment still needs an explicitly configured local server, authentication/network isolation, upload duration and size limits, concurrency controls, and an audio-retention policy.

## TTS candidates

| Candidate | Verified capabilities and license | Gaps for SAARTHI |
| --- | --- | --- |
| [AI4Bharat Indic-TTS](https://github.com/AI4Bharat/Indic-TTS) | The repository describes 13 languages, including Hindi and Marathi, and its inference code is MIT-licensed. | The README points to Bhashini for model downloads. The exact license, availability, serving format and resource needs must be verified for each model artifact; an MIT code license alone does not clear model weights. |
| [Mithi Tiny](https://huggingface.co/models?search=mithi) | No verifiable public TTS model card/repository with downloadable weights and an explicit commercial license was found in the checked sources. | Language coverage, latency, memory, maintenance and model-weight licensing cannot be assessed. Do not select or deploy based on the name alone. |
| [Meta MMS TTS Marathi](https://huggingface.co/facebook/mms-tts-mar) | A Marathi VITS checkpoint is documented with 36.3M parameters. | The model card licenses the checkpoint CC-BY-NC 4.0, which is not appropriate for a commercially usable product. Excluded. |

### TTS recommendation

Retain browser/device speech synthesis as the current no-service output path, and keep screen-reader live-region announcements as a parallel fallback. Marathi voice replies request `mr-IN`, but whether a suitable voice is installed is device-dependent; the application must not claim guaranteed Marathi audio until a reviewed, commercially cleared model and a distributable serving path are selected and tested. Do not use the MMS Marathi checkpoint commercially under its listed license.

## Next validation gates

1. Deploy an isolated, authenticated `whisper.cpp` service and connect it through a replaceable ASR provider; do not expose an unauthenticated inference server to the public network.
2. Verify transcription quality and CPU resource use on representative blind-student speech, including code-switching, names, numerals and science terms.
3. Verify model-artifact licensing for a Hindi/Marathi TTS release, then compare intelligibility with installed browser voices using blind listeners.
4. Test actual microphones, permissions, browser network failure, recovery, speech output and screen-reader interaction on supported Windows/browser combinations. Mocked recognition tests are not evidence of hardware operation.
