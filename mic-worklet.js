// Downsamples the microphone to 16 kHz mono Int16 and posts 20 ms chunks (320 samples).
class MicProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.pos = 0; this.buffer = new Int16Array(320); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    while (this.pos < ch.length) {
      const i = Math.floor(this.pos), f = this.pos - i;
      const a = ch[i], b = i + 1 < ch.length ? ch[i + 1] : ch[i];
      let s = Math.max(-1, Math.min(1, a * (1 - f) + b * f));
      this.buffer[this.n++] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      if (this.n === 320) { const out = this.buffer.slice().buffer; this.port.postMessage(out, [out]); this.n = 0; }
      this.pos += this.ratio;
    }
    this.pos -= ch.length;
    return true;
  }
}
registerProcessor('mic-processor', MicProcessor);
