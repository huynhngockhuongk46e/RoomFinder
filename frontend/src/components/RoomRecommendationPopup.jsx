import '../styles/roomRecommendation.css';

const MASCOT_SRC = '/QNU%20Chatbot%20Graduation%20Mascot.png';

function formatRecommendationDate(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [year, month, day] = parts;
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target - today) / 86400000);
  const ddmm = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;

  if (diffDays === 0) return `Hôm nay (${ddmm})`;
  if (diffDays === 1) return `Ngày mai (${ddmm})`;
  return ddmm;
}

export default function RoomRecommendationPopup({
  recommendation,
  onBookNow,
  onDismiss,
}) {
  if (!recommendation || !recommendation.room) return null;

  const { room, usageCount, date, slotName, startTime, endTime } =
    recommendation;
  const formattedDate = formatRecommendationDate(date);

  return (
    <div
      className="room-rec-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-rec-dialog-title"
      onClick={onDismiss}
    >
      <div className="room-rec-card" onClick={(e) => e.stopPropagation()}>
        <header className="room-rec-header">
          <div className="room-rec-header-left">
            <div className="room-rec-mascot-wrap">
              <img
                src={MASCOT_SRC}
                alt="Trợ lý gợi ý phòng QNU"
                className="room-rec-mascot-img"
              />
              <span className="room-rec-bulb-badge" aria-hidden="true">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                  <path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z" />
                </svg>
              </span>
            </div>

            <div className="room-rec-header-copy">
              <h3 id="room-rec-dialog-title" className="room-rec-title">
                Gợi ý phòng dành cho bạn
              </h3>
              <div className="room-rec-subtitle">
                Dựa trên lịch sử đặt phòng của bạn
              </div>
              <svg
                className="room-rec-swoosh"
                viewBox="0 0 120 6"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M2 4.5C38 1 82 1 118 4.5"
                  stroke="#fbbf24"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          <button
            type="button"
            className="room-rec-close"
            onClick={onDismiss}
            aria-label="Đóng gợi ý"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </header>

        <div className="room-rec-sheet">
          {/* Row 1: Reason */}
          <div className="room-rec-reason-row">
            <span className="room-rec-calendar-circle" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <circle cx="8" cy="14" r="1" fill="currentColor" />
                <circle cx="12" cy="14" r="1" fill="currentColor" />
                <circle cx="16" cy="14" r="1" fill="currentColor" />
              </svg>
            </span>
            <p className="room-rec-reason">
              Bạn thường xuyên sử dụng phòng{' '}
              <span className="room-rec-room-inline">{room.name}</span>{' '}
              <span className="room-rec-count-pill">({usageCount} lần)</span> .
            </p>
          </div>

          {/* Row 2: Room Highlight Card */}
          <div className="room-rec-highlight">
            <div className="room-rec-room-row">
              <span className="room-rec-room-name">Phòng {room.name}</span>
              <span className="room-rec-status-pill">
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Đang trống
              </span>
            </div>

            <div className="room-rec-meta-chips">
              <span className="room-rec-chip">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span>Sức chứa: {room.capacity} chỗ</span>
              </span>

              <span className="room-rec-chip">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
                <span>{room.type}</span>
              </span>
            </div>

            <div className="room-rec-availability">
              <svg
                className="room-rec-clock-icon"
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <div>
                Phòng <strong>{room.name}</strong> hiện còn trống vào khung giờ
                <br />
                <span className="room-rec-time-pill">
                  {startTime} – {endTime}
                </span>
                {slotName ? ` (${slotName})` : ''}, ngày{' '}
                <strong>{formattedDate}</strong>.
              </div>
            </div>
          </div>

          {/* Row 3: Question Strip */}
          <div className="room-rec-question-bar">
            <div className="room-rec-question-left">
              <span className="room-rec-info-dot" aria-hidden="true">
                i
              </span>
              <span>Bạn có muốn đặt lại phòng này không?</span>
            </div>
            <svg
              width="22"
              height="18"
              viewBox="0 0 24 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6 16L2 10M12 15L14 4M18 16L22 11"
                stroke="#60a5fa"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Row 4: Action Buttons */}
          <footer className="room-rec-actions">
            <button
              type="button"
              className="room-rec-dismiss-btn"
              onClick={onDismiss}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
              <span>Bỏ qua</span>
            </button>

            <button
              type="button"
              className="room-rec-book-btn"
              onClick={() => onBookNow(recommendation)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
                <polyline points="9 15 11 17 15 13" />
              </svg>
              <span>Đặt phòng ngay</span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}
