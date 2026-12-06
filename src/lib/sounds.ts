let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  audioContext ??= new window.AudioContext();
  return audioContext;
}

function playTone(
  context: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  volume: number,
  waveform: OscillatorType,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function scheduleOutcomeSound(context: AudioContext, outcome: 'win' | 'loss'): void {
  const start = context.currentTime;
  const isWin = outcome === 'win';
  const frequencies = isWin ? [523.25, 659.25, 783.99] : [329.63, 261.63, 196];
  frequencies.forEach((frequency, index) => {
    playTone(context, frequency, start + index * 0.1, isWin ? 0.22 : 0.3, isWin ? 0.045 : 0.065, 'triangle');
  });
}

export function playTradeOutcomeSound(outcome: 'win' | 'loss'): void {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') {
    void context.resume().then(() => scheduleOutcomeSound(context, outcome)).catch(() => undefined);
    return;
  }
  scheduleOutcomeSound(context, outcome);
}

function scheduleControlSound(context: AudioContext, action: 'start' | 'stop'): void {
  const start = context.currentTime;
  const frequencies = action === 'start' ? [392, 523.25] : [523.25, 392];
  frequencies.forEach((frequency, index) => {
    playTone(context, frequency, start + index * 0.08, 0.14, 0.04, 'sine');
  });
}

export function playBotControlSound(action: 'start' | 'stop'): void {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') {
    void context.resume().then(() => scheduleControlSound(context, action)).catch(() => undefined);
    return;
  }
  scheduleControlSound(context, action);
}
