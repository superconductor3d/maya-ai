"""Maya's brand-new voice, generated with Suno's open-source Bark model.
Source: https://github.com/suno-ai/bark (MIT)

Install:  pip install git+https://github.com/suno-ai/bark.git
Run:      python voice/bark_voice.py "Hi, I'm Maya. Ask me anything." greeting.wav

Bark is a text-prompted generative audio model: the speaker prompt below
defines Maya's fresh voice identity, kept identical on every line so she
always sounds like herself.
"""
import sys

# Maya's voice identity prompt (fresh start, Chicago, warm and funny).
SPEAKER_PROMPT = (
    "[warm, confident Black woman from Chicago, mid-30s, friendly and a little "
    "funny, clear American English, natural pace] "
)

LINES = {
    "intro": "Hi, I'm Maya. Fresh start, same me. Ask me anything.",
    "greeting": "Hey! Good to see you. What are we getting into today?",
    "thinking": "Hold on, let me think on that for a second.",
    "yes": "Yes, absolutely. I got you.",
    "laugh": "[laughs] Okay, that one got me.",
    "sorry": "My bad, let me fix that for you.",
    "great": "Great question. Here's the real answer.",
    "organizing": "Let's get your files and email organized, one pile at a time.",
    "goodbye": "Alright, talk soon. I'll be right here.",
}


def generate(text: str, out_path: str) -> str:
    from bark import SAMPLE_RATE, generate_audio, preload_models
    from scipy.io.wavfile import write as write_wav

    preload_models()
    audio = generate_audio(SPEAKER_PROMPT + text)
    write_wav(out_path, SAMPLE_RATE, audio)
    return out_path


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--all":
        for name, line in LINES.items():
            print(generate(line, f"voice/{name}.wav"))
    else:
        text = sys.argv[1] if len(sys.argv) > 1 else LINES["intro"]
        out = sys.argv[2] if len(sys.argv) > 2 else "voice/intro.wav"
        print(generate(text, out))
