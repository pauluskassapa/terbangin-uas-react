import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { formatRupiah } from '../../../data/penerbangan.js'
import { destinations } from '../data/destinationData.js'
import './Destination.css'
import './DestinationList.css'

const destinationList = Object.values(destinations)

function DestinationList() {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredDestinations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return destinationList

    return destinationList.filter((item) => {
      const searchableText = [
        item.city,
        item.province,
        item.code,
        item.airport,
        item.tagline,
        ...(item.categories || []),
      ]
        .join(' ')
        .toLowerCase()
      return searchableText.includes(query)
    })
  }, [searchQuery])

  return (
    <main className="destination-list-page">
      <nav className="destination-switcher-bar" aria-label="Pilih destinasi wisata">
        <div className="page-wrap destination-switcher-inner">
          <div className="destination-switcher-list">
            <Link
              to="/destinasi"
              className="destination-switcher-item is-all-link is-active"
              aria-current="page"
            >
              <span className="destination-switcher-text">
                <strong>Semua Destinasi</strong>
                <small>{destinationList.length}</small>
              </span>
            </Link>
            {destinationList.map((item) => (
              <Link
                key={item.code}
                to={`/destinasi/${item.code}`}
                className="destination-switcher-item"
              >
                <img src={item.heroImage} alt="" aria-hidden="true" />
                <span className="destination-switcher-text">
                  <strong>{item.city}</strong>
                  <small>{item.code}</small>
                </span>
              </Link>
            ))}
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

      <section className="destination-directory-hero">
        <div className="page-wrap destination-directory-hero-inner">
          <div className="destination-directory-copy">
            <span className="eyebrow">
              <span className="eyebrow-spark">✳</span> JELAJAHI INDONESIA ·  DESTINASI
            </span>
            <h1>
              Pilih destinasi liburan <span>favoritmu.</span>
            </h1>
            <p>
              Temukan inspirasi wisata, kuliner legendaris, rekomendasi oleh-oleh, hingga estimasi
              tiket pesawat untuk perjalananmu berikutnya bersama Terbangin.
            </p>
          </div>

          <div className="destination-directory-search">
            <label htmlFor="destination-search-input" className="destination-directory-search-label">
              CARI DESTINASI
            </label>
            <div className="destination-directory-search-box">
              <span aria-hidden="true"></span>
              <input
                id="destination-search-input"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari Destinasi..."
              />
              {searchQuery && (
                <button
                  type="button"
                  className="destination-directory-clear-btn"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="page-wrap destination-directory-section" aria-label="Daftar destinasi populer">
        <div className="destination-directory-meta">
          <Link to="/destinasi/tersimpan" className="destination-directory-wishlist-link">
            Lihat Spot Tersimpan ♥
          </Link>
        </div>

        {filteredDestinations.length === 0 ? (
          <div className="destination-directory-empty">
            <h2>Destinasi tidak ditemukan</h2>
            <p>
              Tidak ada destinasi yang cocok dengan kata kunci <strong>"{searchQuery}"</strong>.
            </p>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setSearchQuery('')}
            >
              Tampilkan Semua Destinasi
            </button>
          </div>
        ) : (
          <div className="destination-directory-grid">
            {filteredDestinations.map((item) => {
              const totalSpots = item.spots?.length || 0
              const totalCulinary = item.culinary?.length || 0
              return (
                <Link
                  key={item.code}
                  to={`/destinasi/${item.code}`}
                  className="destination-directory-card"
                >
                  <div className="destination-directory-card-media">
                    <img src={item.heroImage} alt={`Pemandangan ${item.city}`} loading="lazy" />
                    <div className="destination-directory-card-badges">
                      <span className="destination-code-badge">{item.code}</span>
                      <span className="destination-price-badge">
                        Mulai {formatRupiah(item.startingPrice)}
                      </span>
                    </div>
                  </div>

                  <div className="destination-directory-card-body">
                    <span className="destination-directory-province">
                      {item.province.toUpperCase()}
                    </span>
                    <h2>{item.city}</h2>
                    <p className="destination-directory-tagline">{item.tagline}</p>

                    <div className="destination-directory-stats">
                      <span>📍 {totalSpots} Spot Wisata</span>
                      {totalCulinary > 0 && <span>🍽 {totalCulinary} Kuliner</span>}
                      <span>✈ {item.flightDuration}</span>
                    </div>

                    <div className="destination-directory-card-footer">
                      <span className="destination-best-season">☀ {item.bestSeason}</span>
                      <span className="destination-explore-cta">Jelajahi {item.city} →</span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

export default DestinationList
