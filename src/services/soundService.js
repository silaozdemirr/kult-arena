const categorySoundNames = {
  kv: 'kv',
  ezel: 'ezel',
  football: 'futbol',
  futbol: 'futbol',
  history: 'tarih',
  tarih: 'tarih',
  music: 'muzik',
  muzik: 'muzik',
}

function tryPlayMp3(path) {
  try {
    const audio = new window.Audio(path)
    return audio.play().then(() => true).catch(() => false)
  } catch {
    return Promise.resolve(false)
  }
}

function playTone(type) {
  try {
    const audio = new window.AudioContext()
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    const success = type === 'success' || type === 'correct'
    const notes = success ? [660, 880] : [220, 165]
    oscillator.type = 'sine'
    oscillator.frequency.value = notes[0]
    gain.gain.setValueAtTime(0.12, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.24)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start()
    oscillator.frequency.setValueAtTime(notes[1], audio.currentTime + 0.09)
    oscillator.stop(audio.currentTime + 0.24)
    oscillator.onended = () => audio.close()
  } catch (error) {
    console.warn(`Ses efekti çalınamadı (${type}):`, error)
  }
}

export async function playSoundEffect(category, type, enabled = true) {
  if (!enabled) return

  const isCorrect = type === 'success' || type === 'correct'
  const generalPath = isCorrect ? '/sounds/correct.mp3' : '/sounds/wrong.mp3'
  const categoryName = categorySoundNames[category]

  if (isCorrect && categoryName) {
    const categoryPlayed = await tryPlayMp3(`/sounds/${categoryName}_correct.mp3`)
    if (categoryPlayed) return
  }

  const generalPlayed = await tryPlayMp3(generalPath)
  if (!generalPlayed) playTone(type)
}
