import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { airports, formatRupiah } from '../../../data/penerbangan.js'
import { supabase } from '../../../lib/supabaseClient.js'
import { useAuth } from '../../akun/context/useAuth.js'
import DestinationSpotCard from '../components/DestinationSpotCard.jsx'
import { defaultDestinationCode, destinations } from '../data/destinationData.js'
import './Destination.css'

const destinationList = Object.values(destinations)
const SAVED_SPOTS_STORAGE_KEY = 'terbangin_saved_spots'
const SAVED_FILTER_KEY = '__SAVED__'

function readLocalSavedSpots(destinationCode) {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_SPOTS_STORAGE_KEY) || '{}')
    const ids = raw?.[destinationCode]
    return Array.isArray(ids) ? new Set(ids) : new Set()
  } catch {
    return new Set()
  }
}

function writeLocalSavedSpots(destinationCode, spotIdSet) {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_SPOTS_STORAGE_KEY) || '{}')
    raw[destinationCode] = Array.from(spotIdSet)
    localStorage.setItem(SAVED_SPOTS_STORAGE_KEY, JSON.stringify(raw))
  } catch {
    // Abaikan jika storage browser tidak tersedia
  }
}

function getTodayDate() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function Destination() {
  const { code } = useParams()
  const { user, authLoading } = useAuth()
  const activeCode = code && destinations[code.toUpperCase()] ? code.toUpperCase() : defaultDestinationCode
  const destination = destinations[activeCode]

  return (
    <DestinationContent
      key={`${activeCode}:${user?.id || 'guest'}`}
      destination={destination}
      user={user}
      authLoading={authLoading}
    />
  )
}

function DestinationContent({ destination, user, authLoading }) {
  const navigate = useNavigate()
  const canUseSupabase = Boolean(supabase && user?.id)

  const availableOrigins = useMemo(
    () => airports.filter((airport) => airport.code !== destination.code),
    [destination.code]
  )

  const [selectedCategory, setSelectedCategory] = useState('Semua')
  const [localFlavorTab, setLocalFlavorTab] = useState('Semua')
  const [originCode, setOriginCode] = useState(() =>
    availableOrigins.some((airport) => airport.code === 'CGK')
      ? 'CGK'
      : availableOrigins[0]?.code || 'CGK'
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [activePhotoIndex, setActivePhotoIndex] = useState(null)
  const [savedSpotIds, setSavedSpotIds] = useState(() =>
    canUseSupabase ? new Set() : readLocalSavedSpots(destination.code)
  )
  const [savingSpotId, setSavingSpotId] = useState(null)
  const [saveError, setSaveError] = useState('')
  const galleryItems = destination.gallery || []
  const activePhoto = activePhotoIndex !== null ? galleryItems[activePhotoIndex] || null : null

  function handlePrevPhoto() {
    if (galleryItems.length < 2) return
    setActivePhotoIndex((prev) =>
      prev === null ? null : (prev - 1 + galleryItems.length) % galleryItems.length
    )
  }

  function handleNextPhoto() {
    if (galleryItems.length < 2) return
    setActivePhotoIndex((prev) =>
      prev === null ? null : (prev + 1) % galleryItems.length
    )
  }

  useEffect(() => {
    if (!activePhoto) return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [activePhoto])

  useEffect(() => {
    if (authLoading || !canUseSupabase) return undefined

    let isCancelled = false

    async function loadSavedSpots() {
      const { data, error } = await supabase
        .from('saved_spots')
        .select('spot_id')
        .eq('user_id', user.id)
        .eq('destination_code', destination.code)

      if (isCancelled) return

      if (error) {
        setSaveError('Gagal memuat spot tersimpan dari Supabase.')
        return
      }

      setSavedSpotIds(new Set((data || []).map((row) => row.spot_id)))
      setSaveError('')
    }

    loadSavedSpots()

    return () => {
      isCancelled = true
    }
  }, [authLoading, canUseSupabase, destination.code, user?.id])

  async function handleToggleSaveSpot(spot) {
    if (savingSpotId === spot.id) return

    const alreadySaved = savedSpotIds.has(spot.id)
    setSaveError('')

    if (!canUseSupabase) {
      setSavedSpotIds((prev) => {
        const next = new Set(prev)
        if (alreadySaved) next.delete(spot.id)
        else next.add(spot.id)
        writeLocalSavedSpots(destination.code, next)
        return next
      })
      return
    }

    setSavingSpotId(spot.id)
    try {
      if (alreadySaved) {
        const { error } = await supabase
          .from('saved_spots')
          .delete()
          .eq('user_id', user.id)
          .eq('destination_code', destination.code)
          .eq('spot_id', spot.id)

        if (error) throw error

        setSavedSpotIds((prev) => {
          const next = new Set(prev)
          next.delete(spot.id)
          return next
        })
      } else {
        const { error } = await supabase.from('saved_spots').insert({
          user_id: user.id,
          destination_code: destination.code,
          spot_id: spot.id,
          spot_name: spot.name,
        })

        if (error) throw error

        setSavedSpotIds((prev) => {
          const next = new Set(prev)
          next.add(spot.id)
          return next
        })
      }
    } catch {
      setSaveError('Gagal menyimpan perubahan ke Supabase. Cek koneksi atau policy tabel saved_spots.')
    } finally {
      setSavingSpotId(null)
    }
  }

  const filteredSpots = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return destination.spots.filter((spot) => {
      const matchesCategory =
        selectedCategory === 'Semua' ||
        (selectedCategory === SAVED_FILTER_KEY
          ? savedSpotIds.has(spot.id)
          : spot.category === selectedCategory)
      const matchesSearch =
        !query ||
        spot.name.toLowerCase().includes(query) ||
        spot.area.toLowerCase().includes(query) ||
        spot.description.toLowerCase().includes(query)
      return matchesCategory && matchesSearch
    })
  }, [destination.spots, selectedCategory, searchQuery, savedSpotIds])

  const searchHint = destination.spots[0]?.area?.split('·')[0]?.trim() || destination.city

  const culinaryItems = useMemo(() => destination.culinary || [], [destination.culinary])
  const souvenirItems = useMemo(() => destination.souvenirs || [], [destination.souvenirs])

  const filteredLocalPlaces = useMemo(() => {
    if (localFlavorTab === 'Kuliner') return culinaryItems
    if (localFlavorTab === 'Oleh-Oleh') return souvenirItems
    return [...culinaryItems, ...souvenirItems]
  }, [culinaryItems, souvenirItems, localFlavorTab])

  const savedTouristSpotCount = useMemo(
    () => destination.spots.filter((spot) => savedSpotIds.has(spot.id)).length,
    [destination.spots, savedSpotIds]
  )

  function handleSearchFlights() {
    const params = new URLSearchParams({
      from: originCode,
      to: destination.code,
      date: getTodayDate(),
      passengers: '1',
    })
    navigate(`/penerbangan?${params.toString()}`)
  }

  return (
    <main className="destination-page">
      <nav className="destination-switcher-bar" aria-label="Pilih destinasi wisata">
        <div className="page-wrap destination-switcher-inner">
          <span className="destination-switcher-label">JELAJAHI KOTA</span>
          <div className="destination-switcher-list">
            <Link to="/destinasi" className="destination-switcher-item is-all-link">
              <span className="destination-switcher-text">
                <strong>Semua</strong>
              </span>
            </Link>
            {destinationList.map((item) => {
              const isActive = item.code === destination.code
              return (
                <Link
                  key={item.code}
                  to={`/destinasi/${item.code}`}
                  className={`destination-switcher-item${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <img src={item.heroImage} alt="" aria-hidden="true" />
                  <span className="destination-switcher-text">
                    <strong>{item.city}</strong>
                    <small>{item.code}</small>
                  </span>
                </Link>
              )
            })}
            <Link
              to="/destinasi/tersimpan"
              className="destination-switcher-item is-saved-link"
            >
              <span className="destination-switcher-text">
                <strong>♥ Tersimpan</strong>
              </span>
            </Link>
          </div>
        </div>
      </nav>

      <section
        className="destination-hero"
        style={
          destination.heroImage
            ? { '--destination-hero-image': `url(${destination.heroImage})` }
            : undefined
        }
      >
        <div className="page-wrap destination-hero-inner">
          <div className="destination-hero-copy">
            <span className="eyebrow">
              <span className="eyebrow-spark">✳</span> DESTINASI LIBURAN · {destination.province.toUpperCase()}
            </span>
            <h1>
              {destination.heroTitle}{' '}
              <span>{destination.heroAccent}</span>
            </h1>
            <p>{destination.tagline}</p>

            <div className="destination-highlights">
              {destination.highlights.map((item) => (
                <div key={item.label} className="destination-highlight-item">
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="destination-quick-book">
            <span className="eyebrow">TERBANG KE {destination.city.toUpperCase()}</span>
            <h2>Mulai dari {formatRupiah(destination.startingPrice)}</h2>
            <p className="destination-airport-note">✈ {destination.airport}</p>

            <label className="destination-origin-field">
              <span>PILIH KOTA KEBERANGKATAN</span>
              <select
                value={originCode}
                onChange={(event) => setOriginCode(event.target.value)}
                aria-label="Pilih kota keberangkatan"
              >
                {availableOrigins.map((airport) => (
                  <option key={airport.code} value={airport.code}>
                    {airport.city} ({airport.code})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="button button-primary destination-cta-btn"
              onClick={handleSearchFlights}
            >
              Cari Tiket ke {destination.city} <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>

      {destination.gallery?.length > 0 && (
        <section
          className="page-wrap destination-gallery-section"
          aria-labelledby="gallery-heading"
        >
          <div className="destination-gallery-header">
            <div>
              <span className="eyebrow">✦ GALERI VISUAL · {destination.city.toUpperCase()}</span>
              <h2 id="gallery-heading">Galeri Suasana {destination.city}</h2>
            </div>
            <p>Klik foto untuk melihat tampilan penuh sudut-sudut terbaik di {destination.city}.</p>
          </div>

          <div className="destination-bento-grid">
            {galleryItems.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={`destination-bento-item is-${item.layout || 'normal'}`}
                onClick={() => setActivePhotoIndex(index)}
                aria-label={`Perbesar foto ${item.title}`}
              >
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.onerror = null
                    event.currentTarget.src = destination.heroImage
                  }}
                />
                <div className="destination-bento-overlay">
                  <span className="destination-bento-location">📍 {item.location}</span>
                  <strong>{item.title}</strong>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {activePhoto && (
        <div
          className="destination-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onClick={() => setActivePhotoIndex(null)}
        >
          <div
            className="destination-lightbox-content"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="destination-lightbox-media">
              <button
                type="button"
                className="destination-lightbox-close"
                onClick={() => setActivePhotoIndex(null)}
                aria-label="Tutup pratinjau foto"
              >
                ✕ Tutup
              </button>
              {galleryItems.length > 1 && (
                <>
                  <button
                    type="button"
                    className="destination-lightbox-nav is-prev"
                    onClick={handlePrevPhoto}
                    aria-label="Foto sebelumnya"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="destination-lightbox-nav is-next"
                    onClick={handleNextPhoto}
                    aria-label="Foto berikutnya"
                  >
                    ›
                  </button>
                </>
              )}
              <img
                src={activePhoto.image}
                alt={activePhoto.title}
                onError={(event) => {
                  event.currentTarget.onerror = null
                  event.currentTarget.src = destination.heroImage
                }}
              />
            </div>
            <div className="destination-lightbox-caption">
              <span>📍 {activePhoto.location}</span>
              <strong>{activePhoto.title}</strong>
            </div>
          </div>
        </div>
      )}

      {destination.videoUrl && (
        <section className="page-wrap destination-video-section" aria-labelledby="video-preview-heading">
          <div className="destination-video-card">
            <div className="destination-video-info">
              <span className="eyebrow">▶ TRAILER DESTINASI · {destination.city.toUpperCase()}</span>
              <h2 id="video-preview-heading">{destination.videoTitle}</h2>
              <p>{destination.videoDescription}</p>
            </div>
            <div className="destination-video-frame">
              {/\.(mp4|webm|ogg)(\?.*)?$/i.test(destination.videoUrl) ? (
                <video
                  key={destination.videoUrl}
                  src={destination.videoUrl}
                  poster={destination.heroImage}
                  controls
                  playsInline
                  preload="metadata"
                >
                  Browser Anda tidak mendukung pemutaran video HTML5.
                </video>
              ) : (
                <iframe
                  src={destination.videoUrl}
                  title={destination.videoTitle}
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              )}
            </div>
          </div>
        </section>
      )}

      <section className="page-wrap destination-content">
        <div className="destination-toolbar">
          <div className="destination-categories" role="tablist" aria-label="Kategori wisata">
            {destination.categories.map((category) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={selectedCategory === category}
                className={
                  selectedCategory === category
                    ? 'destination-category-btn active'
                    : 'destination-category-btn'
                }
                onClick={() => setSelectedCategory(category)}
              >
                {category}
              </button>
            ))}
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === SAVED_FILTER_KEY}
              className={
                selectedCategory === SAVED_FILTER_KEY
                  ? 'destination-category-btn is-saved-tab active'
                  : 'destination-category-btn is-saved-tab'
              }
              onClick={() => setSelectedCategory(SAVED_FILTER_KEY)}
            >
              ♥ Tersimpan ({savedTouristSpotCount})
            </button>
          </div>

          <div className="destination-search-control">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={`Cari spot di ${destination.city} (misal: ${searchHint})...`}
              aria-label={`Cari tempat wisata di ${destination.city}`}
            />
          </div>
        </div>

        {saveError && (
          <p className="destination-save-error" role="alert">
            {saveError}
          </p>
        )}

        <div className="destination-layout">
          <div>
            {filteredSpots.length > 0 ? (
              <div className="destination-spots-grid">
                {filteredSpots.map((spot, index) => (
                  <DestinationSpotCard
                    key={spot.id}
                    spot={spot}
                    index={index}
                    fallbackImage={destination.heroImage}
                    isSaved={savedSpotIds.has(spot.id)}
                    isSaving={savingSpotId === spot.id}
                    onToggleSave={handleToggleSaveSpot}
                  />
                ))}
              </div>
            ) : (
              <div className="destination-empty" role="status">
                <span aria-hidden="true">✦</span>
                <h3>Spot wisata tidak ditemukan</h3>
                <p>Coba kata kunci lain atau tampilkan semua kategori wisata.</p>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => {
                    setSelectedCategory('Semua')
                    setSearchQuery('')
                  }}
                >
                  Tampilkan Semua Spot
                </button>
              </div>
            )}
          </div>

          <aside className="destination-guide-card">
            <span className="eyebrow">PANDUAN PERJALANAN</span>
            <h2>Tips Liburan ke {destination.city}</h2>
            <p className="destination-season">
              ☀ <strong>Waktu Terbaik:</strong> {destination.bestSeason}
            </p>

            <div className="destination-tips-list">
              {destination.tips.map((tip) => (
                <div key={tip.title} className="destination-tip-item">
                  <span aria-hidden="true">✦</span>
                  <div>
                    <strong>{tip.title}</strong>
                    <small>{tip.detail}</small>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="button button-primary destination-cta-btn"
              onClick={handleSearchFlights}
            >
              Lihat Jadwal Penerbangan <span aria-hidden="true">→</span>
            </button>
          </aside>
        </div>
      </section>

      {(culinaryItems.length > 0 || souvenirItems.length > 0) && (
        <section
          className="page-wrap destination-local-section"
          aria-labelledby="local-flavor-heading"
        >
          <div className="destination-local-header">
            <div>
              <span className="eyebrow">
                ✦ KULINER &amp; OLEH-OLEH · {destination.city.toUpperCase()}
              </span>
              <h2 id="local-flavor-heading">
                Kuliner Khas &amp; Pusat Oleh-Oleh {destination.city}
              </h2>
              <p>
                Lengkapi perjalananmu di {destination.city} dengan mencicipi hidangan autentik dan membawa pulang buah tangan pilihan.
              </p>
            </div>

            <div
              className="destination-categories"
              role="tablist"
              aria-label={`Filter kuliner dan oleh-oleh ${destination.city}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={localFlavorTab === 'Semua'}
                className={
                  localFlavorTab === 'Semua'
                    ? 'destination-category-btn active'
                    : 'destination-category-btn'
                }
                onClick={() => setLocalFlavorTab('Semua')}
              >
                Semua ({culinaryItems.length + souvenirItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={localFlavorTab === 'Kuliner'}
                className={
                  localFlavorTab === 'Kuliner'
                    ? 'destination-category-btn active'
                    : 'destination-category-btn'
                }
                onClick={() => setLocalFlavorTab('Kuliner')}
              >
                 Kuliner Khas ({culinaryItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={localFlavorTab === 'Oleh-Oleh'}
                className={
                  localFlavorTab === 'Oleh-Oleh'
                    ? 'destination-category-btn active'
                    : 'destination-category-btn'
                }
                onClick={() => setLocalFlavorTab('Oleh-Oleh')}
              >
                Pusat Oleh-Oleh ({souvenirItems.length})
              </button>
            </div>
          </div>

          <div className="destination-local-grid">
            {filteredLocalPlaces.map((place) => {
              const isCulinary = place.category === 'Kuliner'
              const isSaved = savedSpotIds.has(place.id)
              const isSaving = savingSpotId === place.id

              return (
                <article
                  key={place.id}
                  className={`destination-local-card${isCulinary ? ' is-culinary' : ' is-souvenir'}`}
                >
                  <div className="destination-local-card-top">
                    <span
                      className={`destination-local-badge${isCulinary ? ' is-culinary' : ' is-souvenir'}`}
                    >
                      {isCulinary ? 'Kuliner' : 'Oleh-Oleh'}
                    </span>
                    <span
                      className="destination-spot-rating"
                      aria-label={`Rating ${place.rating}`}
                    >
                      ★ {place.rating}
                    </span>
                  </div>

                  <h3>{place.name}</h3>
                  <span className="destination-local-area">📍 {place.area}</span>

                  <div className="destination-local-specialty">
                    <span>{isCulinary ? 'Menu Andalan' : 'Produk Unggulan'}</span>
                    <strong>{place.specialty}</strong>
                  </div>

                  <p className="destination-local-desc">{place.description}</p>

                  <div className="destination-local-meta">
                    <span>🕒 {place.openHours}</span>
                    <span>💳 {place.priceRange}</span>
                  </div>

                  <div className="destination-local-footer">
                    <span className="destination-local-city-note">
                      Rekomendasi {destination.city}
                    </span>
                    <button
                      type="button"
                      className={`destination-spot-save-btn${isSaved ? ' is-saved' : ''}`}
                      aria-pressed={isSaved}
                      disabled={isSaving}
                      onClick={() => handleToggleSaveSpot(place)}
                    >
                      {isSaving ? 'Menyimpan...' : isSaved ? '♥ Tersimpan' : '♡ Simpan'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}
    </main>
  )
}

export default Destination