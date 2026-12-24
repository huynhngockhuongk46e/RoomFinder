import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api';
import '../styles/chatbox.css';

const PUBLIC_PATHS = ['/', '/register', '/forgot-password', '/reset-password'];

const QUICK_SUGGESTIONS = [
  { label: 'Tra cứu phòng trống', icon: 'search' },
  { label: 'Quy định nhận phòng', icon: 'help' },
  { label: 'Cách báo cáo sự cố', icon: 'alert' },
  { label: 'Lịch mượn phòng', icon: 'calendar' },
];

const SLOTS_MAP = {
  1: { name: 'Ca 1', start: '07:00', end: '08:45' },
  2: { name: 'Ca 2', start: '09:00', end: '10:45' },
  3: { name: 'Ca 3', start: '11:00', end: '12:45' },
  4: { name: 'Ca 4', start: '13:00', end: '14:45' },
  5: { name: 'Ca 5', start: '15:00', end: '16:45' },
  6: { name: 'Ca 6', start: '17:00', end: '18:45' },
  7: { name: 'Ca 7', start: '19:00', end: '20:45' },
  8: { name: 'Ca 8', start: '21:00', end: '22:00' },
};

function nowTimeLabel() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`;
}

function createWelcomeMessage() {
  return {
    id: 'welcome',
    sender: 'bot',
    text: 'Xin chào! Tôi là trợ lý ảo QNU RoomFinder.\nBạn cần tra cứu phòng trống, kiểm tra lịch đặt hay xem quy định mượn phòng?',
    time: nowTimeLabel(),
  };
}

function SuggestionIcon({ type }) {
  if (type === 'search') {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    );
  }
  if (type === 'help') {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  if (type === 'alert') {
    return (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

const CHATBOT_LOGO_SRC = '/QNU%20Chatbot%20Graduation%20Mascot.png';

export default function ChatboxWidget() {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [attachedFile, setAttachedFile] = useState(null);
  const [messages, setMessages] = useState(() => [createWelcomeMessage()]);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  const token = localStorage.getItem('token');
  const isPublicPage = PUBLIC_PATHS.includes(location.pathname);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing, isOpen]);

  if (!token || isPublicPage) {
    return null;
  }

  const pushBotReply = (text) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        sender: 'bot',
        text,
        time: nowTimeLabel(),
      },
    ]);
  };

  const generateReply = async (rawText) => {
    const q = rawText.trim().toLowerCase();

    if (q.includes('xin chào') || q === 'hi' || q === 'hello' || q === 'chào') {
      return 'Chào bạn! Bạn có thể hỏi tôi về phòng trống hôm nay, lịch mượn phòng hoặc các quy định của hệ thống nhé.';
    }

    if (q.includes('cảm ơn') || q.includes('thank')) {
      return 'Rất vui được hỗ trợ bạn! Nếu cần thêm thông tin, cứ nhắn cho tôi bất cứ lúc nào.';
    }

    // 1. Check my bookings
    if (
      q.includes('lịch đặt') ||
      q.includes('lịch mượn') ||
      q.includes('của tôi') ||
      q.includes('duyệt') ||
      q.includes('trạng thái')
    ) {
      try {
        const res = await api.get('/bookings/my-history');
        const list = res.data || [];
        if (list.length === 0) {
          return 'Hiện tại bạn chưa có lượt đặt phòng nào trong hệ thống.';
        }
        const top = list.slice(0, 4);
        const lines = top.map((b) => {
          const reasonNote =
            b.status === 'Không được duyệt' && b.rejectionReason
              ? ` (Lý do: ${b.rejectionReason})`
              : '';
          return `• Phòng ${b.room?.name || b.roomId} | ${b.date} (${String(
            b.startTime,
          ).slice(0, 5)}–${String(b.endTime).slice(0, 5)}) → ${b.status}${reasonNote}`;
        });
        return `Đây là ${top.length} lượt mượn phòng gần nhất của bạn (tổng ${list.length} lượt):\n${lines.join(
          '\n',
        )}`;
      } catch {
        return 'Không thể tải lịch mượn phòng lúc này. Bạn vui lòng kiểm tra lại ở mục "Lịch đã đăng ký".';
      }
    }

    // 2. Search empty rooms
    if (
      q.includes('phòng trống') ||
      q.includes('tìm phòng') ||
      q.includes('tra cứu') ||
      q.includes('còn phòng') ||
      q.includes('ca ')
    ) {
      const slotMatch = q.match(/ca\s*([1-8])/);
      const chosenSlot = slotMatch ? SLOTS_MAP[Number(slotMatch[1])] : SLOTS_MAP[2];
      const nowLocal = new Date();
      const today = [
        nowLocal.getFullYear(),
        String(nowLocal.getMonth() + 1).padStart(2, '0'),
        String(nowLocal.getDate()).padStart(2, '0'),
      ].join('-');

      try {
        const [theoryRes, practiceRes] = await Promise.all([
          api.get('/bookings/search', {
            params: {
              date: today,
              startTime: chosenSlot.start,
              endTime: chosenSlot.end,
              capacity: 20,
              type: 'Lý thuyết',
            },
          }),
          api.get('/bookings/search', {
            params: {
              date: today,
              startTime: chosenSlot.start,
              endTime: chosenSlot.end,
              capacity: 20,
              type: 'Thực hành',
            },
          }),
        ]);
        const merged = [
          ...(theoryRes.data || []),
          ...(practiceRes.data || []),
        ];
        const unique = Array.from(new Map(merged.map((r) => [r.id, r])).values());
        if (unique.length === 0) {
          return `Hôm nay (${today}) ở ${chosenSlot.name} (${chosenSlot.start}–${chosenSlot.end}) hiện không còn phòng trống phù hợp.`;
        }
        const preview = unique
          .slice(0, 6)
          .map(
            (r) =>
              `• ${r.name} (${r.building || 'Khu giảng đường'} • ${r.capacity} chỗ • ${r.type})`,
          )
          .join('\n');
        return `Tìm thấy ${unique.length} phòng trống hôm nay (${today}) khung ${chosenSlot.name} (${chosenSlot.start}–${chosenSlot.end}):\n${preview}${
          unique.length > 6 ? `\n...và ${unique.length - 6} phòng khác.` : ''
        }`;
      } catch {
        return 'Không thể tra cứu phòng trống lúc này. Bạn có thể vào mục "Đăng ký phòng học" để tìm trực tiếp.';
      }
    }

    // 3. Slots & schedule hours
    if (q.includes('ca học') || q.includes('giờ học') || q.includes('tiết')) {
      try {
        const res = await api.get('/settings');
        const slots = res.data?.slots || Object.values(SLOTS_MAP);
        const lines = slots.map(
          (s) => `• ${s.name} ${s.periods || ''}: ${s.start} – ${s.end}`,
        );
        return `Khung giờ các ca học hiện tại:\n${lines.join('\n')}`;
      } catch {
        return 'Hệ thống gồm 8 ca học từ 07:00 đến 22:00:\n• Ca 1: 07:00 – 08:45 (Tiết 1–2)\n• Ca 2: 09:00 – 10:45 (Tiết 3–4)\n• Ca 3: 11:00 – 12:45 (Tiết 5–6)\n• Ca 4: 13:00 – 14:45 (Tiết 7–8)\n• Ca 5: 15:00 – 16:45 (Tiết 9–10)\n• Ca 6: 17:00 – 18:45 (Ban đêm)\n• Ca 7: 19:00 – 20:45 (Ban đêm)\n• Ca 8: 21:00 – 22:00 (Ban đêm)';
      }
    }

    // 4. Rules
    if (
      q.includes('quy định') ||
      q.includes('nhận phòng') ||
      q.includes('hủy') ||
      q.includes('5 phút') ||
      q.includes('khóa') ||
      q.includes('no-show') ||
      q.includes('3 lần')
    ) {
      return 'Quy định mượn phòng:\n• Đăng ký trước tối đa 7 ngày, tối đa 3 lượt/ngày và không quá 22:00.\n• Hủy đặt phòng trước giờ sử dụng ít nhất 30 phút.\n• Hệ thống tự động hủy nếu không xác nhận nhận phòng trước 5 phút so với giờ bắt đầu ca học.\n• Nếu phòng đã được duyệt nhưng không nhận phòng (No-show) quá 3 lần/tháng, tài khoản sẽ bị khóa quyền đặt phòng trong vòng 1 tháng và tự động mở lại vào tháng sau (vẫn đăng nhập xem lịch được nhưng không thể đăng ký phòng mới).';
    }

    // 5. Incident reporting
    if (q.includes('sự cố') || q.includes('hỏng') || q.includes('báo cáo')) {
      return 'Để báo cáo sự cố thiết bị phòng học:\n1. Chọn mục "Báo cáo sự cố phòng" ở thanh menu bên trái.\n2. Chọn phòng, loại sự cố, mức độ ảnh hưởng và mô tả chi tiết (có thể đính kèm ảnh).\n3. Nhấn "Gửi báo cáo" để bộ phận kỹ thuật tiếp nhận xử lý.';
    }

    return 'Tôi chưa hiểu rõ câu hỏi của bạn. Bạn hãy thử chọn một trong các gợi ý bên dưới (như "Tra cứu phòng trống", "Lịch mượn phòng", "Quy định nhận phòng") nhé!';
  };

  const handleSend = async (textToSend) => {
    const trimmed = (textToSend ?? input).trim();
    const currentAttachment = textToSend === undefined ? attachedFile : null;
    if ((!trimmed && !currentAttachment) || typing) return;

    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-user`,
        sender: 'user',
        text: trimmed || (currentAttachment ? `Đã đính kèm tệp: ${currentAttachment.name}` : ''),
        attachment: currentAttachment,
        time: nowTimeLabel(),
      },
    ]);
    if (textToSend === undefined) {
      setInput('');
      setAttachedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
    setTyping(true);

    try {
      if (!trimmed && currentAttachment) {
        pushBotReply(
          `Tôi đã nhận được tệp "${currentAttachment.name}". Nếu đây là ảnh thiết bị phòng học bị hỏng, bạn có thể gửi trực tiếp ở mục "Báo cáo sự cố phòng" để bộ phận kỹ thuật xử lý nhanh nhé!`,
        );
      } else {
        const reply = await generateReply(trimmed);
        pushBotReply(reply);
      }
    } finally {
      setTyping(false);
    }
  };

  const handleVoiceInput = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      inputRef.current?.focus();
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'vi-VN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleAttachClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelected = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    setAttachedFile({
      name: file.name,
      type: file.type,
      previewUrl: isImage ? URL.createObjectURL(file) : null,
    });
    inputRef.current?.focus();
  };

  const handleRemoveAttachment = () => {
    if (attachedFile?.previewUrl) {
      URL.revokeObjectURL(attachedFile.previewUrl);
    }
    setAttachedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="chatbox-root">
      {!isOpen ? (
        <button
          type="button"
          className="chatbox-launcher"
          onClick={() => setIsOpen(true)}
          aria-label="Mở hộp thoại trợ lý"
        >
          <img
            src={CHATBOT_LOGO_SRC}
            alt="Logo QNU Chatbot"
            className="chatbox-launcher-avatar"
          />
          <span>Trợ lý QNU</span>
        </button>
      ) : (
        <section className="chatbox-window" aria-label="Hộp thoại hỗ trợ QNU">
          <header className="chatbox-header">
            <div className="chatbox-header-info">
              <div className="chatbox-bot-avatar">
                <img
                  src={CHATBOT_LOGO_SRC}
                  alt="Logo QNU Chatbot"
                  className="chatbox-bot-avatar-img"
                />
                <span className="chatbox-online-dot" />
              </div>
              <div>
                <h3 className="chatbox-header-title">Trợ lý đặt phòng QNU</h3>
                <div className="chatbox-header-subtitle">QNU RoomFinder</div>
              </div>
            </div>

            <div className="chatbox-header-actions">
              <button
                type="button"
                className="chatbox-icon-btn"
                title="Làm mới hội thoại"
                aria-label="Làm mới hội thoại"
                onClick={() => setMessages([createWelcomeMessage()])}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 16h5v5" />
                </svg>
              </button>

              <button
                type="button"
                className="chatbox-icon-btn"
                title="Thu nhỏ"
                aria-label="Thu nhỏ chatbox"
                onClick={() => setIsOpen(false)}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="6" y1="12" x2="18" y2="12" />
                </svg>
              </button>

              <button
                type="button"
                className="chatbox-icon-btn"
                title="Đóng chatbox"
                aria-label="Đóng chatbox"
                onClick={() => setIsOpen(false)}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          <div className="chatbox-body">
            <div className="chatbox-messages" ref={listRef}>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`chatbox-msg-row ${
                    msg.sender === 'user' ? 'is-user' : 'is-bot'
                  }`}
                >
                  <div className="chatbox-bubble">
                    {msg.attachment?.previewUrl && (
                      <img
                        src={msg.attachment.previewUrl}
                        alt={msg.attachment.name}
                        className="chatbox-msg-image"
                      />
                    )}
                    {msg.attachment && !msg.attachment.previewUrl && (
                      <div className="chatbox-msg-file">
                        📎 {msg.attachment.name}
                      </div>
                    )}
                    {msg.text}
                  </div>
                  <span className="chatbox-msg-time">{msg.time}</span>
                </div>
              ))}

              {typing && (
                <div className="chatbox-msg-row is-bot">
                  <div className="chatbox-bubble">Đang tra cứu dữ liệu...</div>
                </div>
              )}
            </div>

            <div className="chatbox-quick-grid">
              {QUICK_SUGGESTIONS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  className="chatbox-quick-chip"
                  onClick={() => void handleSend(chip.label)}
                >
                  <SuggestionIcon type={chip.icon} />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          </div>

          <footer className="chatbox-footer">
            {attachedFile && (
              <div className="chatbox-attachment-preview">
                {attachedFile.previewUrl ? (
                  <img
                    src={attachedFile.previewUrl}
                    alt={attachedFile.name}
                    className="chatbox-attachment-thumb"
                  />
                ) : (
                  <span>📎</span>
                )}
                <span className="chatbox-attachment-name">
                  {attachedFile.name}
                </span>
                <button
                  type="button"
                  className="chatbox-attachment-remove"
                  aria-label="Xóa tệp đính kèm"
                  onClick={handleRemoveAttachment}
                >
                  ×
                </button>
              </div>
            )}

            <form
              className="chatbox-input-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                style={{ display: 'none' }}
                onChange={handleFileSelected}
              />

              <div className="chatbox-input-tools">
                <button
                  type="button"
                  className={`chatbox-tool-btn ${listening ? 'is-listening' : ''}`}
                  title="Nhập bằng giọng nói"
                  aria-label="Nhập bằng giọng nói"
                  onClick={handleVoiceInput}
                >
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="22" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="chatbox-tool-btn"
                  title="Đính kèm tệp hoặc ảnh"
                  aria-label="Đính kèm tệp hoặc ảnh"
                  onClick={handleAttachClick}
                >
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                </button>
              </div>

              <input
                ref={inputRef}
                type="text"
                className="chatbox-input"
                placeholder="Nhập câu hỏi của bạn..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />

              <button
                type="submit"
                className="chatbox-send-btn"
                disabled={(!input.trim() && !attachedFile) || typing}
                aria-label="Gửi tin nhắn"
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
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </form>
          </footer>
        </section>
      )}
    </div>
  );
}
