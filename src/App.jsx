import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock3, Copy, Crown, Flame, Gamepad2, Heart, Medal, Music2, Plus, Share2, Shield, Sparkles, Swords, Trophy, Users, Volume2, VolumeX, X, Zap } from 'lucide-react'
import { categories, questions } from './data/mockData'
import { createRoom, getRoom, joinRoom, replayRoom, requestRoomRematch, startDemoRoom, submitAnswer, subscribeToRoom } from './services/roomService'
import { getTopLeaderboardScores, saveLeaderboardScore } from './services/leaderboardService'
import { playSoundEffect } from './services/soundService'
import './App.css'

const money = (value) => new Intl.NumberFormat('tr-TR').format(value)

const rankTiers = {
  kv: ['BARON', 'KONSEY ÜYESİ', 'ÇIRAK / MEMATİ’NİN YANINDA', 'YENİ BAŞLAYAN'],
  ezel: ['DAYI', 'RAMİZ’İN SAĞ KOLU', 'KERPETENİN YANI', 'YOLUN BAŞINDA'],
  football: ['TRİBÜN KRALI', 'KAPTAN', 'İLK 11', 'YEDEK KULÜBESİ'],
  history: ['SULTAN', 'SANCAK BEYİ', 'SERDAR', 'ACEMİ OCAĞI'],
  music: ['SAHNE YILDIZI', 'HEADLINER', 'YÜKSELEN SES', 'BACKSTAGE'],
  yeni_diziler: ['Dizi Profesörü', 'Prime Time Kralı', 'Binge Watcher', 'Fragman İzleyicisi'],
  muzik_guncel: ['Prodüktör', 'Playlist Kurdu', 'Kulaklık Bağımlısı', 'Radyo Dinleyicisi'],
  guncel_viral: ['Gündem Belirleyici', 'Trend Avcısı', 'Keşfet Gezgini', 'İnterneti Yeni Açtı'],
}

const getRankForAccuracy = (categoryId, accuracy) => {
  const tiers = rankTiers[categoryId] || ['USTA', 'UZMAN', 'YÜKSELEN', 'YENİ BAŞLAYAN']
  if (accuracy === 100) return tiers[0]
  if (accuracy >= 75) return tiers[1]
  if (accuracy >= 40) return tiers[2]
  return tiers[3]
}

const readProfileName = () => {
  try {
    const profile = JSON.parse(localStorage.getItem('kult_arena_profile') || '{}')
    return typeof profile.name === 'string' ? profile.name : localStorage.getItem('kult-player-name') || ''
  } catch {
    return localStorage.getItem('kult-player-name') || ''
  }
}

function RoomResultPanel({ room, result, totalCards, onReplay, onHome }) {
  const mode = room.mode || 'ok'
  const answerLabel = (value) => mode === 'kim' ? (value ? 'BEN' : 'SEN') : mode === 'kirmizi' ? (value ? 'KIRMIZI ÇİZGİ' : 'OLABİLİR') : (value ? 'OK' : 'NOK')
  const hostAnswers = room.host_answers || []
  const guestAnswers = room.guest_answers || []
  const hostOk = hostAnswers.filter((value) => value === true).length
  const guestOk = guestAnswers.filter((value) => value === true).length
  const hostNok = hostAnswers.length - hostOk
  const guestNok = guestAnswers.length - guestOk
  const totalOk = hostOk + guestOk
  const totalNok = hostNok + guestNok
  const bothMostlyNok = hostNok > hostOk && guestNok > guestOk
  const bothSame = result.percent === 100
  const title = bothSame && bothMostlyNok
    ? 'Kırmızı çizgileriniz birebir aynı!'
    : bothMostlyNok
      ? 'İkiniz de net sınırlar çiziyorsunuz.'
      : bothSame
        ? 'Aynı frekanstasınız.'
        : result.percent >= 80
          ? 'Aynı frekanstasınız.'
          : result.percent >= 50
            ? 'Orta yolu bulursunuz.'
            : 'Konu biraz karışık…'
  const modeTitle = mode === 'kim'
    ? (bothSame ? 'Tam isabet! Aynı kişiyi seçtiniz.' : 'Anlaşamadınız! Bakalım kim haklı?')
    : mode === 'kirmizi'
      ? (bothSame ? 'Kırmızı çizgileriniz örtüşüyor.' : 'Bazı sınırlarınız farklı yerde.')
      : title
  const hostName = room.players?.[0]?.name || 'Oyuncu 1'
  const guestName = room.players?.[1]?.name || 'Oyuncu 2'
  const ownRematch = room.playerId === 'guest' ? room.p2_rematch : room.p1_rematch
  const opponentRematch = room.playerId === 'guest' ? room.p1_rematch : room.p2_rematch

  return <div className="page-content room-result-page">
    <button className="back-link" onClick={onHome}><ArrowLeft size={16} /> ANA EKRAN</button>
    <div className="compatibility">
      <span className="compat-ring"><Heart size={28} fill="currentColor" /><b>{result.percent}<small>%</small></b></span>
      <span className="eyebrow pink-eyebrow">{mode === 'kim' ? 'KİM DAHA ÇOK?' : mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'OK MU, NOK MU?'} · MASA SONUCU</span>
      <h1>{modeTitle}</h1>
      <p>{hostName} &amp; {guestName} arasında <b>%{result.percent} uyum</b> çıktı.</p>
    </div>
    <div className="match-summary">
      <div><span className="summary-badge badge-ok"><Check size={17} /></span><b>{totalOk}</b><small>{mode === 'kim' ? 'BEN OYU' : mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'OK CEVABI'}</small><small className="player-counts">{hostName}: {hostOk} · {guestName}: {guestOk}</small></div>
      <span className="summary-divider" />
      <div><span className="summary-badge badge-nok"><X size={17} /></span><b>{totalNok}</b><small>{mode === 'kim' ? 'SEN OYU' : mode === 'kirmizi' ? 'OLABİLİR' : 'NOK CEVABI'}</small><small className="player-counts">{hostName}: {hostNok} · {guestName}: {guestNok}</small></div>
    </div>
    <section className="answer-comparison">
      <div className="comparison-heading"><span className="eyebrow">KİM NE DEDİ?</span><h2>Soru Bazlı Karşılaştırma</h2></div>
      {room.cards.slice(0, totalCards).map((scenario, index) => {
        const matched = hostAnswers[index] === guestAnswers[index]
        return <article className={`comparison-row ${matched ? 'comparison-match' : 'comparison-different'}`} key={`${scenario}-${index}`}>
          <div className="comparison-question"><span>{String(index + 1).padStart(2, '0')}</span><p>{scenario}</p><span className="comparison-status" aria-label={matched ? 'Cevaplar eşleşti' : 'Cevaplar farklı'}>{matched ? <Check size={14} /> : <X size={14} />}</span></div>
          <div className="comparison-answers">
            <span className="comparison-player"><small>{hostName}</small><b className={`answer-badge ${hostAnswers[index] ? 'answer-ok' : 'answer-nok'}`}>{answerLabel(hostAnswers[index])}</b></span>
            <span className="comparison-player"><small>{guestName}</small><b className={`answer-badge ${guestAnswers[index] ? 'answer-ok' : 'answer-nok'}`}>{answerLabel(guestAnswers[index])}</b></span>
          </div>
        </article>
      })}
    </section>
    <p className="vote-note">{ownRematch ? 'Rakibin rövanş onayı bekleniyor...' : opponentRematch ? 'Rakibin rövanş istiyor!' : ''}</p>
    <button className="primary-button" onClick={onReplay} disabled={ownRematch}><Gamepad2 size={17} /> {ownRematch ? 'ONAYIN BEKLENİYOR' : opponentRematch ? 'RÖVANŞI KABUL ET' : 'YENİDEN OYNA'} <ArrowRight size={16} /></button>
    <button className="secondary-button" onClick={onHome}>ANA EKRANA DÖN</button>
  </div>
}

function App() {
  const [screen, setScreen] = useState('home')
  const [category, setCategory] = useState(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [seconds, setSeconds] = useState(10)
  const [leagueScore, setLeagueScore] = useState(0)
  const [correctAnswers, setCorrectAnswers] = useState(0)
  const [answer, setAnswer] = useState(null)
  const [room, setRoom] = useState(null)
  const [roomInput, setRoomInput] = useState('')
  const [roomResult, setRoomResult] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [myAnswers, setMyAnswers] = useState([])
  const [isRevealing, setIsRevealing] = useState(false)
  const [selectedRoomMode, setSelectedRoomMode] = useState(null)
  const [totalScore, setTotalScore] = useState(() => Number(localStorage.getItem('kult-score') || 12840))
  const [copied, setCopied] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('kult-sound-enabled') !== 'false')
  const [profileName, setProfileName] = useState(readProfileName)
  const [profileDraft, setProfileDraft] = useState(readProfileName)
  const [leaders, setLeaders] = useState([])
  const [globalLeaders, setGlobalLeaders] = useState([])
  const [globalLeaderboardLoading, setGlobalLeaderboardLoading] = useState(false)
  const [globalLeaderboardError, setGlobalLeaderboardError] = useState('')
  const [leaderboardLoading, setLeaderboardLoading] = useState(false)
  const [leaderboardError, setLeaderboardError] = useState('')
  const [roomNotice, setRoomNotice] = useState('')
  const displayName = profileName.trim() || 'Misafir Oyuncu'
  const roomAdvancing = useRef(false)
  const roomRound = useRef(null)
  const currentQuestions = category ? questions[category.id] : []
  const currentQuestion = currentQuestions[questionIndex]
  const earnedRank = category
    ? getRankForAccuracy(category.id, Math.round(correctAnswers / Math.max(currentQuestions.length, 1) * 100))
    : ''
  const roomCode = room?.code
  const hostAnswers = useMemo(() => room?.host_answers ?? [], [room?.host_answers])
  const guestAnswers = useMemo(() => room?.guest_answers ?? [], [room?.guest_answers])
  const roomStep = currentIndex
  const roomCard = room?.cards[roomStep]
  const totalCards = room?.cards.length ?? 0
  const roomComplete = totalCards > 0 && currentIndex >= totalCards && hostAnswers.length >= totalCards && guestAnswers.length >= totalCards
  const roomGuestName = room?.guest_name ?? room?.guestName
  const roomWaiting = !roomGuestName && room?.status === 'waiting'
  const calculatedRoomResult = useMemo(() => {
    if (hostAnswers.length < totalCards || guestAnswers.length < totalCards) return null
    const matches = hostAnswers.slice(0, totalCards).map((item, index) => item === guestAnswers[index])
    return { percent: Math.round(matches.filter(Boolean).length / totalCards * 100), diverged: matches.findIndex((match) => !match) }
  }, [hostAnswers, guestAnswers, totalCards])
  const activeRoomResult = roomResult ?? calculatedRoomResult
  const ownAnswers = room?.playerId === 'guest' ? guestAnswers : hostAnswers
  const opponentAnswers = room?.playerId === 'guest' ? hostAnswers : guestAnswers
  const hasAnsweredRoomCard = myAnswers.length > roomStep
  const hasOpponentAnsweredRoomCard = opponentAnswers.length > roomStep
  const ownRoomAnswer = myAnswers[roomStep]

  const nextQuestion = useCallback(async () => {
    if (questionIndex >= currentQuestions.length - 1) {
      setLeaderboardLoading(true)
      setLeaderboardError('')
      try {
        await saveLeaderboardScore({ playerName: displayName, category: category.id, score: leagueScore, title: earnedRank })
        setLeaders(await getTopLeaderboardScores(category.id))
      } catch (error) {
        console.error('Liderlik tablosu yüklenemedi:', error)
        setLeaderboardError('Skorun kaydedilemedi. Lütfen biraz sonra yeniden dene.')
      } finally {
        setLeaderboardLoading(false)
        setScreen('league-result')
      }
      return
    }
    setQuestionIndex((value) => value + 1)
    setSeconds(10)
    setAnswer(null)
  }, [questionIndex, currentQuestions.length, displayName, category, leagueScore, earnedRank])

  const chooseAnswer = useCallback((index, timedOut = false) => {
    if (answer !== null) return
    setAnswer(index)
    const correct = !timedOut && index === currentQuestion.answer
    playSoundEffect(category.id, timedOut || !correct ? 'wrong' : 'success', soundEnabled)
    if (correct) {
      const points = 100 + seconds * 10
      setCorrectAnswers((value) => value + 1)
      setLeagueScore((value) => value + points)
      setTotalScore((value) => { const next = value + points; localStorage.setItem('kult-score', String(next)); return next })
    }
  }, [answer, currentQuestion, category, seconds, soundEnabled])

  const toggleSound = () => {
    setSoundEnabled((enabled) => {
      const next = !enabled
      localStorage.setItem('kult-sound-enabled', String(next))
      return next
    })
  }

  useEffect(() => {
    if (screen !== 'quiz' || answer !== null) return undefined
    if (seconds <= 0) {
      chooseAnswer(-1, true)
      return undefined
    }
    const interval = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(interval)
  }, [screen, questionIndex, answer, chooseAnswer])

  useEffect(() => {
    if (screen !== 'quiz' || answer === null) return undefined
    const timer = window.setTimeout(() => { void nextQuestion() }, answer === -1 ? 1200 : 850)
    return () => window.clearTimeout(timer)
  }, [screen, answer, nextQuestion])

  useEffect(() => {
    if (!['room-play', 'room-result'].includes(screen) || !roomCode || room?.demo) return undefined
    return subscribeToRoom(roomCode, (updated) => {
      if (updated.round > roomRound.current) {
        roomRound.current = updated.round
        roomAdvancing.current = false
        setCurrentIndex(0)
        setMyAnswers([])
        setIsRevealing(false)
        setRoomResult(null)
        setRoomNotice('Yeni tur başladı.')
        setScreen('room-play')
      }
      setRoom((current) => {
        if (!current) return updated
        if (updated.round < current.round) return current
        return {
          ...updated,
          playerId: current.playerId,
          host_answers: updated.host_answers.length >= current.host_answers.length ? updated.host_answers : current.host_answers,
          guest_answers: updated.guest_answers.length >= current.guest_answers.length ? updated.guest_answers : current.guest_answers,
        }
      })
    })
  }, [screen, roomCode, room?.demo])

  useEffect(() => {
    if (!['room-play', 'room-result'].includes(screen) || !roomCode || room?.demo) return undefined
    let active = true
    const pollRoom = async () => {
      try {
        const updated = await getRoom(roomCode)
        if (active && updated) {
          if (updated.round > roomRound.current) {
            roomRound.current = updated.round
            roomAdvancing.current = false
            setCurrentIndex(0)
            setMyAnswers([])
            setIsRevealing(false)
            setRoomResult(null)
            setRoomNotice('Yeni tur başladı.')
            setScreen('room-play')
          }
          setRoom((current) => {
            if (!current) return updated
            if (updated.round < current.round) return current
            return {
              ...updated,
              playerId: current.playerId,
              host_answers: updated.host_answers.length >= current.host_answers.length ? updated.host_answers : current.host_answers,
              guest_answers: updated.guest_answers.length >= current.guest_answers.length ? updated.guest_answers : current.guest_answers,
            }
          })
        }
      } catch (error) {
        console.error('Oda durumu yenilenemedi:', error)
      }
    }
    const interval = window.setInterval(pollRoom, 1500)
    return () => { active = false; window.clearInterval(interval) }
  }, [screen, roomCode, room?.demo])

  useEffect(() => {
    if (screen !== 'room-play' || !roomCode || !totalCards || isRevealing) return undefined
    if (hostAnswers.length <= currentIndex || guestAnswers.length <= currentIndex) return undefined
    setIsRevealing(true)
    return undefined
  }, [screen, roomCode, totalCards, currentIndex, hostAnswers.length, guestAnswers.length, isRevealing])

  useEffect(() => {
    if (screen !== 'room-play' || !roomCode || !isRevealing) return undefined
    const timer = window.setTimeout(() => {
      setIsRevealing(false)
      if (currentIndex + 1 >= totalCards) {
        roomAdvancing.current = true
        setRoomResult(calculatedRoomResult)
        setScreen('room-result')
        return
      }
      setCurrentIndex((previous) => previous + 1)
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [screen, roomCode, totalCards, currentIndex, isRevealing, calculatedRoomResult])

  useEffect(() => {
    if (screen !== 'leaderboard') return undefined
    let active = true
    getTopLeaderboardScores()
      .then((rows) => { if (active) setGlobalLeaders(rows) })
      .catch((error) => {
        console.error('Liderlik tablosu yüklenemedi:', error)
        if (active) setGlobalLeaderboardError('Liderlik verileri şu anda yüklenemiyor.')
      })
      .finally(() => { if (active) setGlobalLeaderboardLoading(false) })
    return () => { active = false }
  }, [screen])

  useEffect(() => {
    if (screen === 'room-result' && room?.status === 'playing' && !room.host_answers.length && !room.guest_answers.length) {
      roomAdvancing.current = false
      setRoomResult(null)
      setScreen('room-play')
    }
  }, [screen, room])

  const beginCategory = (item) => { setCategory(item); setQuestionIndex(0); setSeconds(10); setAnswer(null); setLeagueScore(0); setCorrectAnswers(0); setScreen('quiz') }
  const startRoom = (nextRoom) => { roomAdvancing.current = false; roomRound.current = nextRoom.round ?? 1; setCurrentIndex(0); setMyAnswers([]); setIsRevealing(false); setRoom(nextRoom); setRoomResult(null); setRoomNotice(!nextRoom.guest_name && !nextRoom.guestName && nextRoom.status === 'waiting' ? 'Arkadaşın katılınca oyun başlayacak…' : 'İkinci oyuncu bağlandı. Oyun başladı!'); setScreen('room-play') }
  const createOnlineRoom = async () => { try { startRoom(await createRoom(displayName, selectedRoomMode || 'ok')) } catch (error) { window.alert(error.message) } }
  const openRoom = async () => { try { startRoom(await joinRoom(roomInput, displayName)) } catch (error) { window.alert(error.message) } }
  const saveProfile = (event) => {
    event.preventDefault()
    const name = profileDraft.trim().slice(0, 24)
    setProfileName(name)
    setProfileDraft(name)
    localStorage.setItem('kult_arena_profile', JSON.stringify({ name }))
  }
  const openLeaderboard = () => {
    setGlobalLeaderboardLoading(true)
    setGlobalLeaderboardError('')
    setScreen('leaderboard')
  }
  const answerRoom = async (value) => {
    if (hasAnsweredRoomCard) return
    const activePlayer = room.playerId || 'host'
    const answerIndex = currentIndex
    setMyAnswers((answers) => [...answers, value])
    try {
      const updated = await submitAnswer(room.code, activePlayer, value, answerIndex)
      setRoom((current) => ({ ...updated, playerId: current.playerId }))
      if (room.demo) {
        const guestAnswer = Math.random() > 0.43 ? value : !value
        const simulated = await submitAnswer(room.code, 'guest', guestAnswer, answerIndex)
        setRoom((current) => ({ ...simulated, playerId: current.playerId }))
      }
    } catch (error) {
      setMyAnswers((answers) => answers.slice(0, answerIndex))
      window.alert(error.message)
    }
  }
  const replayRoomNow = async () => {
    try {
      const updated = room.demo ? await replayRoom(room.code) : await requestRoomRematch(room.code, room.playerId)
      if (updated.round > roomRound.current) {
        roomRound.current = updated.round
        roomAdvancing.current = false
        setCurrentIndex(0)
        setMyAnswers([])
        setIsRevealing(false)
        setRoomResult(null)
        setScreen('room-play')
      }
      setRoom((current) => ({ ...updated, playerId: current.playerId }))
    } catch (error) {
      window.alert(error.message)
    }
  }
  const shareText = `${category?.name} ${earnedRank} unvanı! ${leagueScore} puanla Kült Arena'da zirveye oynuyorum. Sıradaki düello sende!`
  const copyShare = async () => { await navigator.clipboard?.writeText(shareText); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }

  return <main className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => setScreen('home')} aria-label="Ana sayfa"><span className="brand-mark"><Swords size={19} /></span><span>KÜLT<span className="brand-accent">ARENA</span></span></button>
      <div className="header-stats"><span className="stat-chip"><Flame size={15} fill="currentColor" /> 7 gün</span><span className="stat-chip score-chip"><Zap size={15} fill="currentColor" /> {money(totalScore)}</span><button className={`sound-toggle ${soundEnabled ? 'sound-on' : 'sound-off'}`} onClick={toggleSound} aria-label={soundEnabled ? 'Ses açık. Sesi kapat' : 'Ses kapalı. Sesi aç'} aria-pressed={soundEnabled} title={soundEnabled ? 'Ses açık' : 'Ses kapalı'}>{soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}</button></div>
    </header>

    {screen === 'home' && <div className="page-content home-content">
      <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot" /> ARENAYA HOŞ GELDİN</div><h1>Bugün ne<br />oynayacaksın?</h1></div><div className="profile-orb"><Crown size={24} /><span>7</span></div></div>
      <section className="featured-card league-feature" onClick={() => setScreen('league')} role="button" tabIndex={0}>
        <div className="card-glow" /><div className="feature-top"><span className="feature-kicker"><Shield size={14} /> TEK KİŞİLİK MOD</span><span className="round-icon"><ArrowRight size={17} /></span></div>
        <div className="feature-illustration"><div className="crest crest-back"><Crown /></div><div className="crest crest-front"><Trophy /></div><Sparkles className="spark spark-one" size={17} /><Sparkles className="spark spark-two" size={12} /></div>
        <div className="feature-copy"><h2>Konsey &amp;<br />Fandom Ligleri</h2><p>Diziler, futbol, tarih ve müzik<br />bilginle zirveye çık.</p><span className="feature-action">KATEGORİLERİ KEŞFET <ChevronRight size={14} /></span></div>
        <div className="feature-foot"><span><Users size={14} /> 8 LİG</span><span><Clock3 size={14} /> 10 SN / SORU</span><span><Trophy size={14} /> HAFTALIK SIRALAMA</span></div>
      </section>
      <section className="featured-card room-feature" onClick={() => setScreen('room')} role="button" tabIndex={0}>
        <div className="room-decor decor-one">OK</div><div className="room-decor decor-two">NOK</div>
        <div className="feature-top"><span className="feature-kicker"><Heart size={14} /> 2 OYUNCULU MOD</span><span className="round-icon"><ArrowRight size={17} /></span></div>
        <div className="room-feature-copy"><h2>Online Çift &amp;<br />Arkadaş Masası</h2><p>Birbirinizi ne kadar iyi<br />tanıyorsunuz? Hemen test et.</p><span className="feature-action pink-action">MASANI KUR <ChevronRight size={14} /></span></div>
        <div className="feature-foot"><span><Users size={14} /> 2 OYUNCU</span><span><Gamepad2 size={14} /> 5 TUR</span><span><Heart size={14} /> OK MU, NOK MU?</span></div>
      </section>
      <button className="home-bottom profile-home-card" onClick={() => { setProfileDraft(profileName); setScreen('profile') }}><div><span className="bottom-icon"><Medal size={17} /></span><div><strong>{displayName}</strong><small>{profileName ? 'Profilin hazır' : 'İsmini profilinden ekleyebilirsin'}</small></div></div><ChevronRight size={17} className="home-profile-chevron" /></button>
    </div>}

    {screen === 'league' && <div className="page-content">
      <button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ANA EKRAN</button><div className="section-heading"><span className="eyebrow">KONSEY &amp; FANDOM LİGLERİ</span><h1>Hangi evrende<br />söz sahibi olacaksın?</h1><p>Kategorideki tüm soruları cevapla. Hızlı ol, daha fazla puan kazan.</p></div>
      <div className="category-list">{categories.map((item, index) => <button className={`category-card category-${item.color}`} key={item.id} onClick={() => beginCategory(item)} style={{ '--category-bg': item.gradient }}><span className="category-symbol">{item.icon}</span><span className="category-info"><strong>{item.name}</strong><small>{item.subtitle}</small></span><span className="category-rank">{item.rank}</span><ChevronRight size={17} className="category-chevron" /><span className="category-index">0{index + 1}</span></button>)}</div>
      <div className="tip-card"><Zap size={16} /><span><b>Hız bonusu açık.</b> 10 saniyenin tamamı kalırsa +100 bonus puan.</span></div>
    </div>}

    {screen === 'quiz' && currentQuestion && <div className="page-content quiz-page">
      <button className="back-link" onClick={() => setScreen('league')}><ArrowLeft size={16} /> LİGLERE DÖN</button><div className="quiz-meta"><span className="eyebrow">{category.name.toUpperCase()}</span><span className="question-count">SORU {questionIndex + 1} <i>/ {currentQuestions.length}</i></span></div>
      <div className="progress-track"><span style={{ width: `${(questionIndex + 1) / currentQuestions.length * 100}%` }} /></div>
      <div className={`timer-ring ${seconds <= 3 ? 'timer-danger' : ''}`}><Clock3 size={16} /><strong>00:{String(seconds).padStart(2, '0')}</strong></div>
      <div className="question-card"><span className="question-label">BİLGİNİ KONUŞTUR</span><h2>{currentQuestion.q}</h2><span className="question-motif">{category.icon}</span></div>
      <div className="answer-list">{currentQuestion.options.map((option, index) => <button key={option} className={`answer-option ${answer !== null && index === currentQuestion.answer ? 'is-correct' : ''} ${answer === index && index !== currentQuestion.answer ? 'is-wrong' : ''}`} disabled={answer !== null} onClick={() => chooseAnswer(index)}><span className="answer-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span>{answer !== null && index === currentQuestion.answer && <Check size={18} />}{answer === index && index !== currentQuestion.answer && <X size={18} />}</button>)}</div>
      <div className="quiz-footer"><span><Zap size={15} /> DOĞRU CEVAP +{100 + seconds * 10} PUAN</span><span>{answer !== null ? (answer === currentQuestion.answer ? 'HARİKA! ✨' : 'SIRADAKİ SORU') : 'HIZLI CEVAPLA, BONUSU KAP'}</span></div>
    </div>}

    {screen === 'league-result' && <div className="page-content result-page"><div className="result-emblem"><Trophy size={35} /></div><span className="eyebrow">TUR TAMAMLANDI</span><h1>Konseydeki<br />yerin belli.</h1><div className="rank-card" style={{ '--rank-bg': category.gradient }}><span className="rank-card-label">KAZANDIĞIN UNVAN</span><div className="rank-icon">{category.icon}</div><strong>{earnedRank}</strong><small>{category.name} · %{Math.round(correctAnswers / currentQuestions.length * 100)} başarı</small><div className="rank-score"><span>{displayName.toUpperCase()} · TOPLAM PUAN</span><b>+{money(leagueScore)}</b></div></div>{!profileName && <p className="profile-reminder">Kayıtlı profil ismi yok; skorun “Misafir Oyuncu” adıyla kaydedildi. Profilinden bir isim ekleyebilirsin.</p>}<button className="primary-button copy-button" onClick={copyShare}><Share2 size={17} /> {copied ? 'KOPYALANDI!' : 'UNVANINI PAYLAŞ'} {copied ? <Check size={16} /> : <Copy size={15} />}</button><section className="leaderboard"><div className="leader-heading"><div><span className="eyebrow">{category.name.toUpperCase()}</span><h2>Liderlik Tablosu</h2></div><span className="week-chip">İLK 10</span></div>{leaderboardLoading ? <p className="leader-message">Skorlar yükleniyor…</p> : leaderboardError ? <p className="leader-message leader-error">{leaderboardError}</p> : leaders.length ? leaders.map((leader, index) => <div className="leader-row" key={leader.id}><span className={`leader-place place-${index + 1}`}>{index === 0 ? <Crown size={15} /> : String(index + 1).padStart(2, '0')}</span><span className="leader-name"><b>{leader.player_name}</b><small>{leader.title}</small></span><strong>{money(leader.score)} <small>PUAN</small></strong></div>) : <p className="leader-message">Bu kategoride henüz skor yok.</p>}</section><button className="secondary-button" onClick={() => setScreen('league')}>BAŞKA LİG SEÇ</button></div>}

    {screen === 'profile' && <div className="page-content profile-page"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ANA EKRAN</button><div className="section-heading"><span className="eyebrow">OYUNCU KARTI</span><h1>Profilini<br />kişiselleştir.</h1><p>Lig skorların bu isimle kaydedilir ve sıralamada görünür.</p></div><div className="profile-card"><div className="profile-avatar"><Crown size={29} /></div><span className="eyebrow">SEÇİLİ PROFİL</span><strong>{displayName}</strong><small>{profileName ? 'İsmin cihazında saklanıyor.' : 'Henüz özel bir isim kaydetmedin.'}</small><div className="profile-points"><Zap size={15} /> {money(totalScore)} TOPLAM PUAN</div></div><form className="profile-form" onSubmit={saveProfile}><label htmlFor="profile-name">KULLANICI ADI / İSİM</label><input id="profile-name" value={profileDraft} maxLength={24} placeholder="Örn. Sıla veya test1" onChange={(event) => setProfileDraft(event.target.value)} /><button className="primary-button" type="submit">KAYDET <Check size={16} /></button></form>{!profileName && <p className="profile-reminder">Bir isim kaydedene kadar lig skorların “Misafir Oyuncu” adıyla görünür.</p>}</div>}

    {screen === 'leaderboard' && <div className="page-content global-leaderboard"><button className="back-link" onClick={() => setScreen('home')}><ArrowLeft size={16} /> ANA EKRAN</button><div className="section-heading"><span className="eyebrow">KONSEY SIRALAMASI</span><h1>Arena’nın<br />en iyileri.</h1><p>Haftanın en yüksek skorları.</p></div><section className="leaderboard"><div className="leader-heading"><div><span className="eyebrow">TÜM KATEGORİLER</span><h2>İlk 10 Oyuncu</h2></div><Trophy size={18} className="global-trophy" /></div>{globalLeaderboardLoading ? <p className="leader-message">Skorlar yükleniyor…</p> : globalLeaderboardError ? <p className="leader-message leader-error">{globalLeaderboardError}</p> : globalLeaders.length ? globalLeaders.map((leader, index) => <div className="leader-row global-leader-row" key={leader.id}><span className={`leader-place place-${index + 1}`}>{index === 0 ? <Crown size={15} /> : String(index + 1).padStart(2, '0')}</span><span className="leader-name"><b>{leader.player_name}</b><small>{leader.category.toUpperCase()} · {leader.title}</small></span><strong>{money(leader.score)} <small>PUAN</small></strong></div>) : <p className="leader-message">Henüz kaydedilmiş skor yok.</p>}</section></div>}

    {screen === 'room' && <div className="page-content room-setup">
      <button className="back-link" onClick={() => selectedRoomMode ? setSelectedRoomMode(null) : setScreen('home')}><ArrowLeft size={16} /> {selectedRoomMode ? 'MODLARA DÖN' : 'ANA EKRAN'}</button>
      {!selectedRoomMode ? <><div className="section-heading"><span className="eyebrow pink-eyebrow"><Heart size={13} /> İKİ KİŞİLİK MASA</span><h1>Hangi masaya<br />oturuyoruz?</h1><p>Bir mod seç, arkadaşını aynı odaya çağır.</p></div><div className="room-mode-grid">
        {[['ok', 'OK mu, NOK mu?', 'Gündelik durumlara ortak karar verin'], ['kirmizi', 'Kırmızı Çizgi', 'İlişkide sınırlar nerede başlıyor?'], ['kim', 'Kim Daha Çok?', 'Birbirinizi ne kadar iyi tanıyorsunuz?']].map(([mode, title, description]) => <button key={mode} className="room-mode-card" onClick={() => setSelectedRoomMode(mode)}><span className="setup-icon"><Heart size={20} /></span><strong>{title}</strong><small>{description}</small><ChevronRight size={17} /></button>)}
      </div></> : <><div className="section-heading"><span className="eyebrow pink-eyebrow"><Heart size={13} /> {selectedRoomMode === 'ok' ? 'OK MU, NOK MU?' : selectedRoomMode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'KİM DAHA ÇOK?'}</span><h1>Masaya kimleri<br />çağırıyoruz?</h1><p>Bir oda kur veya arkadaşının kodunu gir.</p></div><div className="room-profile-note">Oyuncu adı: <strong>{displayName}</strong> <button onClick={() => setScreen('profile')}>Düzenle</button></div><button className="create-room-card" onClick={createOnlineRoom}><span className="setup-icon"><Plus size={22} /></span><span><strong>Oda Kur</strong><small>4 haneli kod oluştur, arkadaşını davet et</small></span><ChevronRight size={18} /></button><div className="join-label"><span /> YA DA KODUN VARSA <span /></div><div className="join-row"><input value={roomInput} onChange={(event) => setRoomInput(event.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder="0000" aria-label="4 haneli oda kodu" /><button onClick={openRoom} disabled={roomInput.length !== 4}>KATIL <ArrowRight size={15} /></button></div><button className="demo-button" onClick={() => startRoom(startDemoRoom(selectedRoomMode))}><Sparkles size={16} /> DEMO MODU <span>İkinci oyuncuyu simüle et</span><ChevronRight size={16} /></button><div className="room-how"><span>01 <small>MASANI KUR</small></span><span className="how-line" /><span>02 <small>10 KART OYNA</small></span><span className="how-line" /><span>03 <small>SONUCU GÖR</small></span></div></>}
    </div>}

    {screen === 'room-play' && room && !roomComplete && <div className="page-content room-game"><button className="back-link" onClick={() => setScreen('room')}><ArrowLeft size={16} /> MASADAN ÇIK</button><div className="room-code-pill"><span className="live-dot" /> ODA KODU <b>{room.code}</b><button onClick={() => navigator.clipboard?.writeText(room.code)} aria-label="Kodu kopyala"><Copy size={14} /></button></div>{roomWaiting ? <div className="waiting-room"><div className="waiting-orbit"><Users size={30} /></div><span className="eyebrow">ODA HAZIR</span><h1>Arkadaşın<br />bekleniyor…</h1><p>Kodu arkadaşıңа gönder. Katıldığı anda oyun iki ekranda da başlayacak.</p><div className="waiting-code">{room.code}</div><span className="waiting-hint"><span className="live-dot" /> {roomNotice}</span></div> : <><div className="room-progress"><span>KART {Math.min(currentIndex + 1, totalCards)} <i>/ {String(totalCards).padStart(2, '0')}</i></span><div className="progress-track"><span style={{ width: `${Math.min(currentIndex + 1, totalCards) / totalCards * 100}%` }} /></div><span><Users size={14} /> 2</span></div><div className="scenario-card"><span className="scenario-top"><Heart size={14} /> {room.mode === 'kim' ? 'KİM DAHA ÇOK?' : room.mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'OK MU, NOK MU?'} <span>{String(Math.min(currentIndex + 1, totalCards)).padStart(2, '0')}</span></span><div className="scenario-decoration">“</div><h1>{roomCard}</h1><span className="scenario-caption">{room.mode === 'kim' ? 'BEN Mİ, SEN Mİ?' : room.mode === 'kirmizi' ? 'KABUL EDEMEM Mİ, OLABİLİR Mİ?' : 'OK MU, NOK MU?'}</span></div><div className="voting-row"><button className={`vote-button vote-ok ${ownRoomAnswer === true ? 'selected' : ''}`} onClick={() => answerRoom(true)} disabled={hasAnsweredRoomCard || isRevealing || currentIndex >= totalCards}><span><Check size={28} strokeWidth={3} /></span><strong>{room.mode === 'kim' ? 'BEN' : room.mode === 'kirmizi' ? 'KABUL EDEMEM' : 'OK'}</strong><small>{room.mode === 'kim' ? 'BENİ SEÇ' : room.mode === 'kirmizi' ? 'KIRMIZI ÇİZGİ' : 'GEÇER'}</small></button><button className={`vote-button vote-nok ${ownRoomAnswer === false ? 'selected' : ''}`} onClick={() => answerRoom(false)} disabled={hasAnsweredRoomCard || isRevealing || currentIndex >= totalCards}><span><X size={28} strokeWidth={3} /></span><strong>{room.mode === 'kim' ? 'SEN' : room.mode === 'kirmizi' ? 'OLABİLİR' : 'NOK'}</strong><small>{room.mode === 'kim' ? 'SENİ SEÇ' : room.mode === 'kirmizi' ? 'SORUN DEĞİL' : 'RED FLAG'}</small></button></div><p className="vote-note">{isRevealing ? (hostAnswers[currentIndex] === guestAnswers[currentIndex] ? 'İkinizin Cevabı! Aynı Fikirdesiniz!' : 'İkinizin Cevabı! Zıt Düşündünüz!') : hasAnsweredRoomCard && !hasOpponentAnsweredRoomCard ? 'Rakibin cevabı bekleniyor...' : 'İçinden geldiği gibi cevapla 👀'}</p></>}</div>}

    {(screen === 'room-result' || (screen === 'room-play' && roomComplete)) && activeRoomResult && <RoomResultPanel room={room} result={activeRoomResult} totalCards={totalCards} onReplay={replayRoomNow} onHome={() => setScreen('home')} />}

    <nav className="bottom-nav"><button className={['home', 'league', 'quiz', 'league-result'].includes(screen) ? 'nav-active' : ''} onClick={() => setScreen('home')}><Shield size={19} /><span>ARENA</span></button><button className={['room', 'room-play', 'room-result'].includes(screen) ? 'nav-active' : ''} onClick={() => setScreen('room')}><Heart size={19} /><span>MASA</span></button><button className={screen === 'leaderboard' ? 'nav-active' : ''} onClick={openLeaderboard}><Trophy size={19} /><span>SIRALAMA</span></button><button className={screen === 'profile' ? 'nav-active' : ''} onClick={() => { setProfileDraft(profileName); setScreen('profile') }}><Music2 size={19} /><span>PROFİL</span></button></nav>
    <div className="safe-space" />
  </main>
}

export default App
