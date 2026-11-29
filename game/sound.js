let audio;
let enabled = false;
let lastHit = 0;

export function toggleSound() {
  enabled = !enabled;
  if (enabled) {
    audio ??= new AudioContext();
    void audio.resume();
    tone(440, 590, .08, .04, 'triangle');
  }
  return enabled;
}

function tone(from, to, duration, volume, type, delay = 0) {
  if (!enabled || !audio) return;
  const now = audio.currentTime + delay;
  const voice = audio.createOscillator();
  const envelope = audio.createGain();
  voice.type = type;
  voice.frequency.setValueAtTime(from, now);
  voice.frequency.exponentialRampToValueAtTime(to, now + duration);
  envelope.gain.setValueAtTime(volume, now);
  envelope.gain.exponentialRampToValueAtTime(.001, now + duration);
  voice.connect(envelope).connect(audio.destination);
  voice.start(now);
  voice.stop(now + duration);
}

export function playSound(kind, strength = 0) {
  if (!enabled || !audio) return;
  if (kind === 'impact' || kind === 'exhaust') {
    if (audio.currentTime - lastHit < .09) return;
    lastHit = audio.currentTime;
  }
  if (kind === 'impact') tone(140 + strength / 2, 42, .13, .07, 'triangle');
  if (kind === 'exhaust') tone(76, 39, .10, .028, 'sawtooth');
  if (kind === 'break' || kind === 'build') tone(310, 92, .075, .04, 'square');
  if (kind === 'success') [440, 554, 659, 880].forEach((f, i) => tone(f, f * 1.005, .24, .065, 'triangle', i * .09));
}
