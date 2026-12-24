import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api';
import '../styles/auth3d.css';

const REMEMBER_LOGIN_KEY = 'qnu_remembered_login';
let googleScriptPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(
        'script[src="https://accounts.google.com/gsi/client"]',
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google));
        existing.addEventListener('error', () =>
          reject(new Error('Không thể tải Google Identity Services')),
        );
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.google);
      script.onerror = () =>
        reject(new Error('Không thể tải Google Identity Services'));
      document.head.appendChild(script);
    });
  }
  return googleScriptPromise;
}

function GoogleLogoSvg() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.39 0 3.41 2.65 1.48 6.5l3.66 2.84C6.01 6.72 8.77 5 12 5z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-1.99 3.72-4.93 3.72-8.69z"
      />
      <path
        fill="#FBBC05"
        d="M5.14 14.66c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.64L1.48 4.8A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.48 5.42l3.66-2.76z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.7-2.87c-1.08.72-2.45 1.16-4.23 1.16-3.23 0-5.99-1.72-6.86-4.34l-3.66 2.76C3.41 21.35 7.39 24 12 24z"
      />
    </svg>
  );
}

function EyeIcon({ visible }) {
  if (visible) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.4 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <path d="M3 3l18 18" strokeLinecap="round" />
    </svg>
  );
}

function AuthAlert({ type = 'error', children }) {
  return (
    <div className={`qnu3d-alert qnu3d-alert-${type}`} role="alert">
      <span className="qnu3d-alert-dot" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

function CaptchaRow({
  captchaSvg,
  captchaCode,
  onChangeCode,
  onRefresh,
  loading,
  error,
  countdown = 60,
}) {
  const svgDataUri = captchaSvg
    ? `data:image/svg+xml;utf8,${encodeURIComponent(captchaSvg)}`
    : '';
  const progress = Math.max(0, Math.min(100, (countdown / 60) * 100));

  return (
    <div className="qnu3d-captcha-row">
      <div className="qnu3d-input-box qnu3d-captcha-field">
        <span className="qnu3d-field-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z" />
          </svg>
        </span>
        <input
          type="text"
          aria-label="Nhập mã Captcha"
          placeholder="Nhập mã Captcha"
          maxLength={6}
          autoComplete="off"
          value={captchaCode}
          onChange={(event) => onChangeCode(event.target.value)}
        />
      </div>

      <div className="qnu3d-captcha-img-wrap">
        {svgDataUri ? (
          <img
            src={svgDataUri}
            alt="Mã xác thực Captcha"
            className="qnu3d-captcha-img"
          />
        ) : (
          <div className="qnu3d-captcha-placeholder">
            {error ? 'Lỗi mã' : '...'}
          </div>
        )}
      </div>

      <button
        type="button"
        className="qnu3d-captcha-refresh"
        onClick={onRefresh}
        disabled={loading}
        title={`Tự động làm mới sau ${countdown}s (Nhấn để đổi mã ngay)`}
        aria-label={`Làm mới mã Captcha (${countdown} giây)`}
      >
        <span
          className="qnu3d-captcha-progress"
          style={{ '--countdown-progress': `${progress}%` }}
          aria-hidden="true"
        />
        <span className="qnu3d-captcha-countdown">
          {loading ? '…' : countdown}
        </span>
      </button>
    </div>
  );
}

function QnuCampusLayout({ title, subtitle, children }) {
  return (
    <div className="qnu3d-viewport">
      <div className="qnu3d-bg-photo" aria-hidden="true" />
      <div className="qnu3d-bg-atmosphere" aria-hidden="true" />
      <div className="qnu3d-bg-rays" aria-hidden="true" />

      {/* Top-Left University Brand Header */}
      <header className="qnu3d-top-brand">
        <div className="qnu3d-logo-circle">
          <img src="/logo.png" alt="Logo Trường Đại học Quy Nhơn" />
        </div>
        <div className="qnu3d-brand-divider" aria-hidden="true" />
        <div className="qnu3d-brand-text">
          <strong>TRƯỜNG ĐẠI HỌC QUY NHƠN</strong>
          <span>Quy Nhon University</span>
        </div>
      </header>

      {/* Bottom-Left Curved Blue Wave Banner */}
      <div className="qnu3d-wave-banner" aria-hidden="false">
        <svg
          className="qnu3d-wave-svg"
          viewBox="0 0 1440 210"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="qnuWaveBack" x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#1d6fe2" stopOpacity="0.55" />
              <stop offset="65%" stopColor="#3b82f6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="qnuWaveFront" x1="0" y1="0" x2="1" y2="0.2">
              <stop offset="0%" stopColor="#0e459b" />
              <stop offset="52%" stopColor="#165bc2" />
              <stop offset="100%" stopColor="#2677e3" stopOpacity="0.92" />
            </linearGradient>
          </defs>
          <path
            d="M0,18 C240,86 520,126 830,118 C1080,112 1265,148 1440,188 L1440,210 L0,210 Z"
            fill="url(#qnuWaveBack)"
          />
          <path
            d="M0,34 C250,104 510,142 820,132 C1080,124 1265,160 1440,196 L1440,210 L0,210 Z"
            fill="url(#qnuWaveFront)"
          />
        </svg>

        <div className="qnu3d-wave-features">
          <div className="qnu3d-feature-item">
            <span className="qnu3d-feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <rect x="3" y="4" width="18" height="17" rx="3" />
                <path d="M8 2v4M16 2v4M3 9h18" />
                <path d="M8 13h2M12 13h2M16 13h0M8 17h2M12 17h2" strokeLinecap="round" />
              </svg>
            </span>
            <div>
              <strong>Tra cứu</strong>
              <span>phòng trống</span>
            </div>
          </div>

          <div className="qnu3d-feature-item">
            <span className="qnu3d-feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path
                  d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <div>
              <strong>Đặt phòng</strong>
              <span>nhanh chóng</span>
            </div>
          </div>

          <div className="qnu3d-feature-item">
            <span className="qnu3d-feature-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M12 3l7 3v5c0 4.8-3 8.8-7 10-4-1.2-7-5.2-7-10V6l7-3z" />
                <path d="M9.5 12l1.8 1.8 3.6-3.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <strong>Quản lý tiện lợi</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Right Floating 3D Glass Card */}
      <main className="qnu3d-card-stage">
        <div className="qnu3d-card">
          <div className="qnu3d-card-header">
            <h1>{title}</h1>
            <p>{subtitle}</p>
            <span className="qnu3d-title-bar" aria-hidden="true" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

function useAuthIntegrations() {
  const [captcha, setCaptcha] = useState({ token: '', svg: '' });
  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(true);
  const [captchaError, setCaptchaError] = useState('');
  const [countdown, setCountdown] = useState(60);
  const [googleClientId, setGoogleClientId] = useState(
    () => import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
  );

  const refreshCaptcha = useCallback(async () => {
    setCaptchaCode('');
    setCaptcha({ token: '', svg: '' });
    setCaptchaLoading(true);
    try {
      const response = await api.get('/auth/captcha');
      setCaptcha({
        token: response.data.captchaToken || '',
        svg: response.data.captchaSvg || '',
      });
      setCaptchaError('');
      setCountdown(60);
    } catch {
      setCaptchaError('Không kết nối được dịch vụ Captcha');
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (captchaLoading || !captcha.svg) return undefined;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => {
            void refreshCaptcha();
          }, 0);
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [captchaLoading, captcha.svg, refreshCaptcha]);

  useEffect(() => {
    let mounted = true;
    void api
      .get('/auth/captcha')
      .then((response) => {
        if (mounted) {
          setCaptcha({
            token: response.data.captchaToken || '',
            svg: response.data.captchaSvg || '',
          });
          setCaptchaError('');
        }
      })
      .catch(() => {
        if (mounted) setCaptchaError('Không kết nối được dịch vụ Captcha');
      })
      .finally(() => {
        if (mounted) setCaptchaLoading(false);
      });

    if (!import.meta.env.VITE_GOOGLE_CLIENT_ID) {
      void api
        .get('/auth/google-config')
        .then((response) => {
          if (mounted && response.data?.clientId) {
            setGoogleClientId(response.data.clientId);
          }
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, [refreshCaptcha]);

  return {
    captcha,
    captchaCode,
    setCaptchaCode,
    captchaLoading,
    captchaError,
    countdown,
    refreshCaptcha,
    googleClientId,
  };
}

export function Login() {
  const [email, setEmail] = useState(
    () => localStorage.getItem(REMEMBER_LOGIN_KEY) || '',
  );
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(
    () => Boolean(localStorage.getItem(REMEMBER_LOGIN_KEY)),
  );
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleSetupHint, setGoogleSetupHint] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const {
    captcha,
    captchaCode,
    setCaptchaCode,
    captchaLoading,
    captchaError,
    countdown,
    refreshCaptcha,
    googleClientId,
  } = useAuthIntegrations();

  const completeAuthSession = (data) => {
    localStorage.setItem('token', data.accessToken);
    localStorage.setItem('user', JSON.stringify(data.user));
    sessionStorage.removeItem('qnu_room_recommendation_dismissed');
    const pendingRedirect = sessionStorage.getItem('qnu_post_login_redirect');
    if (pendingRedirect && data.user.role !== 'ADMIN') {
      sessionStorage.removeItem('qnu_post_login_redirect');
      navigate(pendingRedirect);
      return;
    }
    navigate(data.user.role === 'ADMIN' ? '/admin/stats' : '/student');
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Vui lòng nhập tài khoản và mật khẩu.');
      return;
    }
    if (!captcha.token || !captchaCode.trim()) {
      setError('Vui lòng nhập mã Captcha.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await api.post('/auth/login', {
        emailOrCode: email,
        password,
        captchaToken: captcha.token,
        captchaCode: captchaCode.trim(),
      });
      if (rememberMe) {
        localStorage.setItem(REMEMBER_LOGIN_KEY, email.trim());
      } else {
        localStorage.removeItem(REMEMBER_LOGIN_KEY);
      }
      completeAuthSession(response.data);
    } catch (requestError) {
      const msg = requestError.response?.data?.message;
      setError(
        Array.isArray(msg)
          ? msg.join(', ')
          : msg || 'Tài khoản, mật khẩu hoặc Captcha không đúng.',
      );
      setCaptchaCode('');
      void refreshCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    if (!googleClientId) {
      setGoogleSetupHint(true);
      return;
    }
    setGoogleSetupHint(false);
    setGoogleLoading(true);
    try {
      const google = await loadGoogleIdentityScript();
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            setError('Đăng nhập Google đã bị hủy hoặc thất bại.');
            setGoogleLoading(false);
            return;
          }
          try {
            const res = await api.post('/auth/google', {
              accessToken: tokenResponse.access_token,
            });
            completeAuthSession(res.data);
          } catch (apiError) {
            setError(
              apiError.response?.data?.message ||
                'Không thể xác thực tài khoản Google.',
            );
          } finally {
            setGoogleLoading(false);
          }
        },
        error_callback: () => {
          setError('Cửa sổ đăng nhập Google đã đóng.');
          setGoogleLoading(false);
        },
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (scriptError) {
      setError(scriptError.message || 'Không thể khởi tạo Google Sign-In.');
      setGoogleLoading(false);
    }
  };

  return (
    <QnuCampusLayout
      title="Đăng nhập"
      subtitle="Truy cập hệ thống để đặt phòng học"
    >
      <form onSubmit={handleLogin} className="qnu3d-form">
        {error && <AuthAlert type="error">{error}</AuthAlert>}

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
            </svg>
          </span>
          <input
            id="login-email"
            type="text"
            aria-label="Mã sinh viên hoặc Tài khoản"
            placeholder="Mã sinh viên / Tài khoản"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError('');
            }}
          />
        </div>

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z" />
            </svg>
          </span>
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            aria-label="Mật khẩu"
            placeholder="Mật khẩu"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            className="qnu3d-eye-btn"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          >
            <EyeIcon visible={showPassword} />
          </button>
        </div>

        <CaptchaRow
          captchaSvg={captcha.svg}
          captchaCode={captchaCode}
          onChangeCode={setCaptchaCode}
          onRefresh={() => {
            setCaptchaCode('');
            void refreshCaptcha();
          }}
          loading={captchaLoading}
          error={captchaError}
          countdown={countdown}
        />

        <div className="qnu3d-options-row">
          <label className="qnu3d-checkbox-label">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            <span>Ghi nhớ đăng nhập</span>
          </label>
          <Link to="/forgot-password" className="qnu3d-link-muted">
            Quên mật khẩu?
          </Link>
        </div>

        <button
          type="submit"
          className="qnu3d-btn-primary"
          disabled={submitting}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" strokeLinecap="round" />
            <path d="M10 17l5-5-5-5M15 12H3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
        </button>

        <div className="qnu3d-divider">
          <span>Hoặc</span>
        </div>

        <button
          type="button"
          className="qnu3d-btn-google"
          onClick={handleGoogleLogin}
          disabled={googleLoading}
        >
          <GoogleLogoSvg />
          <span>
            {googleLoading ? 'Đang kết nối Google...' : 'Đăng nhập bằng Google'}
          </span>
        </button>

        {googleSetupHint && (
          <div className="qnu3d-setup-hint">
            Chưa cấu hình <code>GOOGLE_CLIENT_ID</code> trong{' '}
            <code>backend/.env</code> (origin <code>{window.location.origin}</code>).
          </div>
        )}

        <p className="qnu3d-bottom-switch">
          Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link>
        </p>
      </form>
    </QnuCampusLayout>
  );
}

export function Register() {
  const [form, setForm] = useState({
    fullName: '',
    userCode: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'STUDENT',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleSetupHint, setGoogleSetupHint] = useState(false);
  const [message, setMessage] = useState(null);
  const navigate = useNavigate();

  const {
    captcha,
    captchaCode,
    setCaptchaCode,
    captchaLoading,
    captchaError,
    countdown,
    refreshCaptcha,
    googleClientId,
  } = useAuthIntegrations();

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setMessage(null);
    if (!agreedTerms) {
      setMessage({
        type: 'error',
        text: 'Vui lòng đồng ý với Điều khoản & Chính sách của nhà trường.',
      });
      return;
    }
    const normalizedEmail = form.email.trim().toLowerCase();
    if (form.role === 'STUDENT' && !normalizedEmail.endsWith('@st.qnu.edu.vn')) {
      setMessage({
        type: 'error',
        text: 'Sinh viên chỉ được đăng ký bằng email trường có đuôi @st.qnu.edu.vn.',
      });
      return;
    }
    if (
      form.role === 'LECTURER' &&
      (!normalizedEmail.endsWith('@qnu.edu.vn') ||
        normalizedEmail.endsWith('@st.qnu.edu.vn'))
    ) {
      setMessage({
        type: 'error',
        text: 'Giảng viên chỉ được đăng ký bằng email trường có đuôi @qnu.edu.vn.',
      });
      return;
    }
    if (form.password !== form.confirmPassword) {
      setMessage({
        type: 'error',
        text: 'Mật khẩu xác nhận không khớp.',
      });
      return;
    }
    if (!captcha.token || !captchaCode.trim()) {
      setMessage({
        type: 'error',
        text: 'Vui lòng nhập mã Captcha.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/register', {
        fullName: form.fullName,
        userCode: form.userCode,
        email: normalizedEmail,
        password: form.password,
        role: form.role,
        captchaToken: captcha.token,
        captchaCode: captchaCode.trim(),
      });
      setMessage({
        type: 'success',
        text: 'Đăng ký thành công! Đang chuyển sang trang đăng nhập...',
      });
      setTimeout(() => navigate('/'), 1700);
    } catch (requestError) {
      const error = requestError.response?.data?.message;
      setMessage({
        type: 'error',
        text: Array.isArray(error)
          ? error.join(', ')
          : error || 'Đăng ký thất bại. Vui lòng kiểm tra lại.',
      });
      setCaptchaCode('');
      void refreshCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleRegister = async () => {
    setMessage(null);
    if (!googleClientId) {
      setGoogleSetupHint(true);
      return;
    }
    setGoogleSetupHint(false);
    setGoogleLoading(true);
    try {
      const google = await loadGoogleIdentityScript();
      const tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            setMessage({
              type: 'error',
              text: 'Đăng ký Google đã bị hủy hoặc thất bại.',
            });
            setGoogleLoading(false);
            return;
          }
          try {
            const res = await api.post('/auth/google', {
              accessToken: tokenResponse.access_token,
              role: form.role,
            });
            localStorage.setItem('token', res.data.accessToken);
            localStorage.setItem('user', JSON.stringify(res.data.user));
            navigate(res.data.user.role === 'ADMIN' ? '/admin' : '/student');
          } catch (apiError) {
            setMessage({
              type: 'error',
              text:
                apiError.response?.data?.message ||
                'Không thể đăng ký bằng Google.',
            });
          } finally {
            setGoogleLoading(false);
          }
        },
        error_callback: () => {
          setMessage({
            type: 'error',
            text: 'Cửa sổ xác thực Google đã đóng.',
          });
          setGoogleLoading(false);
        },
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (scriptError) {
      setMessage({
        type: 'error',
        text: scriptError.message || 'Không thể khởi tạo Google Sign-Up.',
      });
      setGoogleLoading(false);
    }
  };

  return (
    <QnuCampusLayout
      title="Đăng ký tài khoản"
      subtitle="Tạo tài khoản để đăng ký sử dụng phòng học"
    >
      <form onSubmit={handleRegister} className="qnu3d-form qnu3d-form-register">
        {message && <AuthAlert type={message.type}>{message.text}</AuthAlert>}

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
            </svg>
          </span>
          <input
            id="register-fullName"
            type="text"
            required
            aria-label="Họ và tên"
            placeholder="Họ và tên"
            value={form.fullName}
            onChange={(event) => updateField('fullName', event.target.value)}
          />
        </div>

        <div className="qnu3d-code-role-row">
          <div className="qnu3d-input-box">
            <span className="qnu3d-field-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zM9 11c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm4 5H5v-1c0-1.33 2.67-2 4-2s4 .67 4 2v1zm6-4h-5v-1.5h5V12zm0-3h-5V7.5h5V9z" />
              </svg>
            </span>
            <input
              id="register-userCode"
              type="text"
              required
              aria-label="Mã sinh viên hoặc Mã cán bộ"
              placeholder="Mã sinh viên / Mã cán bộ"
              value={form.userCode}
              onChange={(event) => updateField('userCode', event.target.value)}
            />
          </div>

          <select
            id="register-role"
            className="qnu3d-role-select"
            aria-label="Vai trò"
            value={form.role}
            onChange={(event) => updateField('role', event.target.value)}
          >
            <option value="STUDENT">Sinh viên</option>
            <option value="LECTURER">Giảng viên</option>
          </select>
        </div>

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
            </svg>
          </span>
          <input
            id="register-email"
            type="email"
            required
            aria-label="Email trường"
            placeholder={
              form.role === 'LECTURER'
                ? 'Email giảng viên (@qnu.edu.vn)'
                : 'Email sinh viên (@st.qnu.edu.vn)'
            }
            value={form.email}
            onChange={(event) => updateField('email', event.target.value)}
          />
        </div>

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z" />
            </svg>
          </span>
          <input
            id="register-password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            aria-label="Mật khẩu"
            placeholder="Mật khẩu (tối thiểu 6 ký tự)"
            value={form.password}
            onChange={(event) => updateField('password', event.target.value)}
          />
          <button
            type="button"
            className="qnu3d-eye-btn"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          >
            <EyeIcon visible={showPassword} />
          </button>
        </div>

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z" />
            </svg>
          </span>
          <input
            id="register-confirm-password"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            aria-label="Xác nhận mật khẩu"
            placeholder="Xác nhận mật khẩu"
            value={form.confirmPassword}
            onChange={(event) =>
              updateField('confirmPassword', event.target.value)
            }
          />
        </div>

        <CaptchaRow
          captchaSvg={captcha.svg}
          captchaCode={captchaCode}
          onChangeCode={setCaptchaCode}
          onRefresh={() => {
            setCaptchaCode('');
            void refreshCaptcha();
          }}
          loading={captchaLoading}
          error={captchaError}
          countdown={countdown}
        />

        <label className="qnu3d-checkbox-label qnu3d-terms-label">
          <input
            type="checkbox"
            checked={agreedTerms}
            onChange={(event) => setAgreedTerms(event.target.checked)}
          />
          <span>
            Tôi đồng ý với{' '}
            <strong className="qnu3d-terms-highlight">
              Điều khoản &amp; Chính sách
            </strong>{' '}
            của nhà trường
          </span>
        </label>

        <button
          type="submit"
          className="qnu3d-btn-primary"
          disabled={submitting}
        >
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
          </svg>
          <span>{submitting ? 'Đang đăng ký...' : 'Đăng ký'}</span>
        </button>

        <div className="qnu3d-divider">
          <span>Hoặc</span>
        </div>

        <button
          type="button"
          className="qnu3d-btn-google"
          onClick={handleGoogleRegister}
          disabled={googleLoading}
        >
          <GoogleLogoSvg />
          <span>
            {googleLoading ? 'Đang kết nối Google...' : 'Đăng ký bằng Google'}
          </span>
        </button>

        {googleSetupHint && (
          <div className="qnu3d-setup-hint">
            Chưa cấu hình <code>GOOGLE_CLIENT_ID</code> trong{' '}
            <code>backend/.env</code> (origin <code>{window.location.origin}</code>).
          </div>
        )}

        <p className="qnu3d-bottom-switch">
          Đã có tài khoản? <Link to="/">Đăng nhập ngay</Link>
        </p>
      </form>
    </QnuCampusLayout>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const response = await api.post('/auth/forgot-password', {
        email: email.trim().toLowerCase(),
      });
      setMessage({
        type: 'success',
        text: response.data.message,
      });
    } catch {
      setMessage({ type: 'error', text: 'Có lỗi xảy ra, vui lòng thử lại.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <QnuCampusLayout
      title="Quên mật khẩu"
      subtitle="Nhập email đã đăng ký để nhận mã khôi phục"
    >
      <form onSubmit={handleSubmit} className="qnu3d-form">
        {message && <AuthAlert type={message.type}>{message.text}</AuthAlert>}

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
            </svg>
          </span>
          <input
            id="forgot-email"
            type="email"
            required
            placeholder="Email tài khoản (@st.qnu.edu.vn)"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <button
          type="submit"
          className="qnu3d-btn-primary"
          disabled={submitting}
        >
          <span>{submitting ? 'Đang gửi mã...' : 'Gửi mã khôi phục'}</span>
        </button>

        <div className="qnu3d-options-row">
          <Link to="/" className="qnu3d-link-muted">
            ← Quay lại đăng nhập
          </Link>
          <Link to="/reset-password" className="qnu3d-link-muted">
            Đã có mã? Đặt lại
          </Link>
        </div>
      </form>
    </QnuCampusLayout>
  );
}

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(() => searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage(null);
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token: token.trim(), newPassword });
      setMessage({ type: 'success', text: 'Đổi mật khẩu thành công!' });
      setTimeout(() => navigate('/'), 1700);
    } catch (requestError) {
      setMessage({
        type: 'error',
        text: requestError.response?.data?.message || 'Mã không hợp lệ',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <QnuCampusLayout
      title="Đặt lại mật khẩu"
      subtitle="Nhập mã xác nhận trong email và mật khẩu mới"
    >
      <form onSubmit={handleSubmit} className="qnu3d-form">
        {message && <AuthAlert type={message.type}>{message.text}</AuthAlert>}

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
            </svg>
          </span>
          <input
            id="reset-token"
            type="text"
            required
            placeholder="Mã khôi phục (6 ký tự)"
            value={token}
            onChange={(event) => setToken(event.target.value)}
          />
        </div>

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2z" />
            </svg>
          </span>
          <input
            id="reset-password"
            type="password"
            required
            minLength={6}
            placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </div>

        <div className="qnu3d-input-box">
          <span className="qnu3d-field-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2z" />
            </svg>
          </span>
          <input
            id="reset-confirm-password"
            type="password"
            required
            minLength={6}
            placeholder="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </div>

        <button
          type="submit"
          className="qnu3d-btn-primary"
          disabled={submitting}
        >
          <span>{submitting ? 'Đang cập nhật...' : 'Xác nhận đổi mật khẩu'}</span>
        </button>

        <p className="qnu3d-bottom-switch">
          <Link to="/">← Quay lại đăng nhập</Link>
        </p>
      </form>
    </QnuCampusLayout>
  );
}
