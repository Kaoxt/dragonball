// Original, short card-table effects. No recordings, downloads or background music.
// Unlock only during a real gesture; never replay an effect after audio resumes.
export function setupArenaAudio(button) {
  const storageKey = 'dbocg.arena.sound.v1';
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  let enabled = true, context, master, noise;
  const active = new Set();
  try { enabled = localStorage.getItem(storageKey) !== 'off'; } catch { /* Private browsing. */ }

  function updateButton() {
    if (!button) return;
    button.textContent = `Sound: ${enabled ? 'on' : 'off'}`;
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', `Arena sound ${enabled ? 'on. Mute sound' : 'off. Enable sound'}`);
    button.disabled = !Audio;
  }
  function stopAll() {
    for (const sound of [...active]) sound.cancel();
  }
  function unlock(event) {
    if (!Audio || !enabled || document.hidden || !event.isTrusted) return;
    try {
      if (!context) {
        context = new Audio({latencyHint:'interactive'});
        master = context.createGain(); master.gain.value = .55; master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random()*2-1;
      }
      if (context.state !== 'running' && context.state !== 'closed') context.resume().catch(() => {});
    } catch { /* Audio is optional; gameplay and animations always continue. */ }
  }

  function play(cue) {
    if (!enabled || document.hidden || context?.state !== 'running') return null;
    const sounds = {
      // [offset, length, start frequency, end frequency, gain, tone]
      shuffle: [
        [0,.12,1500,3200,.2], [.17,.11,3700,1400,.27],
        [.31,.12,1400,3300,.22], [.46,.1,3600,1300,.27],
        [.61,.12,1300,2800,.2], [.79,.055,2100,800,.2],
        [.81,.08,170,90,.2,true]
      ],
      reveal: [[0,.21,1100,4200,.2],[.17,.12,820,1350,.035,true],[.23,.1,1700,1100,.02,true]],
      travel: [[0,.25,3600,700,.18]],
      land: [[0,.05,2600,900,.2],[0,.1,170,75,.19,true]]
    };
    if (!sounds[cue]) return null;
    // Avoid a burst of overlapping audio during simultaneous setup shuffles.
    if (cue === 'shuffle' && [...active].some(sound => sound.cue === cue && context.currentTime-sound.started < .05)) return null;
    const nodes = [], sources = [];
    let remaining = 0, ended = false;
    const sound = {cue, started:context.currentTime, cancel() {
      if (ended) return;
      ended = true;
      sources.forEach(source => { try { source.stop(); } catch { /* Already stopped. */ } });
      nodes.forEach(node => node.disconnect());
      active.delete(sound);
    }};
    active.add(sound);
    try {
      for (const [offset, length, from, to, volume, tone] of sounds[cue]) {
        const at = context.currentTime+.006+offset;
        const gain = context.createGain(); nodes.push(gain); gain.connect(master);
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(volume,at+Math.min(.025,length*.2));
        gain.gain.exponentialRampToValueAtTime(.0001,at+length);
        let source;
        if (tone) {
          source = context.createOscillator(); source.type = 'sine';
          source.frequency.setValueAtTime(from,at);
          source.frequency.exponentialRampToValueAtTime(to,at+length);
          source.connect(gain);
        } else {
          source = context.createBufferSource(); source.buffer = noise;
          const filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = .65;
          filter.frequency.setValueAtTime(from,at);
          filter.frequency.exponentialRampToValueAtTime(to,at+length);
          nodes.push(filter); source.connect(filter); filter.connect(gain);
        }
        sources.push(source); nodes.push(source); remaining++;
        source.onended = () => { if (--remaining === 0) sound.cancel(); };
        source.start(at); source.stop(at+length+.015);
      }
    } catch { sound.cancel(); return null; }
    return sound;
  }

  button?.addEventListener('click', event => {
    enabled = !enabled;
    try { localStorage.setItem(storageKey, enabled ? 'on' : 'off'); } catch { /* Optional preference. */ }
    updateButton();
    if (enabled) unlock(event); else stopAll();
  });
  document.addEventListener('pointerdown', unlock, {capture:true,passive:true});
  document.addEventListener('keydown', unlock, {capture:true});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAll();
      if (context?.state === 'running') context.suspend().catch(() => {});
    } else if (enabled && context?.state === 'suspended') {
      context.resume().catch(() => {});
    }
  });
  globalThis.addEventListener('pagehide', stopAll);
  if (!Audio) enabled = false;
  updateButton();
  return {play, stopAll};
}
