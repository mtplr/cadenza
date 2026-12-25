// Microphone for the tuner: its own AudioContext, without the filters meant for calls.

export async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Il microfono richiede HTTPS o localhost e un browser recente.");
  }
  // created right away, still inside the user gesture (iOS)
  const Context = window.AudioContext || window.webkitAudioContext;
  const context = new Context();
  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await context.resume();
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    void context.close();
    if (error.name === "NotAllowedError") throw new Error("Accesso al microfono negato. Consentilo nelle impostazioni del browser.");
    if (error.name === "NotFoundError") throw new Error("Nessun microfono trovato.");
    throw new Error(`Microfono non disponibile: ${error.message}`);
  }
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  context.createMediaStreamSource(stream).connect(analyser);

  return {
    sampleRate: context.sampleRate,
    /** Latest `size` samples. */
    read(buffer) {
      if (analyser.fftSize !== buffer.length) analyser.fftSize = buffer.length;
      analyser.getFloatTimeDomainData(buffer);
    },
    resume: () => context.resume(),
    close() {
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
}
