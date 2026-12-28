"""Offline-only neural voice generation; never called by the running game.

Run the manifest builder first:
  pnpm --filter @workspace/scripts exec tsx tools/journey-narration-manifest.ts
Then run: python scripts/tools/generate-journey-narration.py
"""
import asyncio
import json
import struct
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[2] / "artifacts/feelings-match-game"
MANIFEST = json.loads((ROOT / "src/journey-narration.json").read_text())
VOICES = {"ar": "ar-SA-ZariyahNeural", "en": "en-US-JennyNeural"}


def read_pack(path):
    """Return {file: (text, audio)}; the format is described in src/narration-pack.ts."""
    if not path.exists():
        return {}
    raw = path.read_bytes()
    start = 4 + struct.unpack("<I", raw[:4])[0]
    index = json.loads(raw[4:start])
    return {
        file: (clip["text"], raw[start + clip["offset"]:start + clip["offset"] + clip["length"]])
        for file, clip in index.items()
    }


def write_pack(path, clips):
    index, data = {}, b""
    for file, (text, audio) in clips.items():
        index[file] = {"text": text, "offset": len(data), "length": len(audio)}
        data += audio
    header = json.dumps(index, ensure_ascii=False).encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack("<I", len(header)) + header + data)


async def main():
    semaphore = asyncio.Semaphore(3)

    async def generate(locale, file, text, old):
        # Reuse a clip only while its text is unchanged.
        if file in old and old[file][0] == text:
            return file, old[file]
        async with semaphore:
            for attempt in range(3):
                try:
                    spoken_text = text.replace("ستسمع اسمه", "ستسمع اِسْمَهُ") if locale == "ar" else text
                    audio = b""
                    async for chunk in edge_tts.Communicate(spoken_text, VOICES[locale], rate="-10%").stream():
                        if chunk["type"] == "audio":
                            audio += chunk["data"]
                    if len(audio) < 1000:
                        raise ValueError(f"Empty recording: {file}")
                    print(f"Recorded {file}", flush=True)
                    return file, (text, audio)
                except Exception:
                    if attempt == 2:
                        raise
                    await asyncio.sleep(2 ** attempt)

    for locale, data in MANIFEST.items():
        pack = ROOT / "public/narration" / f"{locale}.bin"
        old = read_pack(pack)
        jobs = {e["file"]: e["text"] for e in data["tutorials"] + [q for level in data["levels"] for q in level]}
        clips = dict(await asyncio.gather(*(generate(locale, file, text, old) for file, text in jobs.items())))
        write_pack(pack, clips)
        print(f"{locale}: {len(clips)} recordings")


if __name__ == "__main__":
    asyncio.run(main())
