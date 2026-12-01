import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { authService } from '../../../services/authService';
import { userService } from '../../../services/userService';
import { initFacebookSdk, loginWithFacebookPopup } from '../../../utils/facebookAuth';
import './Login.css';

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Input states - Bắt buộc nhập tài khoản từ CSDL
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password modal state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState(1); // 1: Kiểm tra Email & Gửi OTP, 2: Nhập OTP & Đổi mật khẩu
  const [resetInput, setResetInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  // Loading states cho Social Logins
  const [googleLoading, setGoogleLoading] = useState(false);
  const [facebookLoading, setFacebookLoading] = useState(false);

  useEffect(() => {
    // Khởi tạo trước Facebook SDK
    initFacebookSdk().catch(() => {});
  }, []);

  const togglePasswordVisibility = () => {
    setShowPassword((prev) => !prev);
  };

  const openForgotPasswordModal = () => {
    setForgotStep(1);
    setResetInput(username.includes('@') ? username : '');
    setOtpInput('');
    setNewPasswordInput('');
    setResetError('');
    setResetSuccess('');
    setForgotModalOpen(true);
  };

  const closeForgotPasswordModal = () => {
    setForgotModalOpen(false);
    setResetLoading(false);
    setResetError('');
    setResetSuccess('');
  };

  // Bước 1: Kiểm tra Email xem có tồn tại không và gửi mã OTP
  const handleCheckEmailAndSendOtp = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');

    const emailToVerify = resetInput.trim();
    if (!emailToVerify) {
      setResetError('Vui lòng nhập địa chỉ email đăng ký!');
      return;
    }

    setResetLoading(true);

    try {
      const res = await authService.forgotPassword(emailToVerify);
      if (res && res.success) {
        setResetSuccess(res.message || 'Đã tìm thấy tài khoản! Mã xác nhận (OTP) đã được gửi đến email của bạn.');
        setForgotStep(2);
      } else {
        setResetError(res?.message || 'Email này chưa được đăng ký trong hệ thống! Vui lòng kiểm tra lại.');
      }
    } catch (err) {
      setResetError('Lỗi kết nối khi gửi yêu cầu. Vui lòng thử lại!');
    } finally {
      setResetLoading(false);
    }
  };

  // Bước 2: Nhập OTP và đặt mật khẩu mới
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');

    if (!otpInput.trim() || !newPasswordInput.trim()) {
      setResetError('Vui lòng nhập đầy đủ mã OTP và mật khẩu mới!');
      return;
    }

    if (newPasswordInput.length < 6) {
      setResetError('Mật khẩu mới phải có tối thiểu 6 ký tự!');
      return;
    }

    setResetLoading(true);

    try {
      const res = await authService.resetPassword({
        email: resetInput.trim(),
        otp: otpInput.trim(),
        newPassword: newPasswordInput.trim(),
      });

      if (res && res.success) {
        alert(res.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập với mật khẩu mới.');
        setPassword(newPasswordInput.trim());
        setUsername(resetInput.trim());
        closeForgotPasswordModal();
      } else {
        setResetError(res?.message || 'Mã OTP không chính xác hoặc đã hết hạn!');
      }
    } catch (err) {
      setResetError('Lỗi kết nối khi đặt lại mật khẩu!');
    } finally {
      setResetLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      alert('Vui lòng nhập đầy đủ Email/SĐT và Mật khẩu!');
      return;
    }

    try {
      const result = await authService.login({
        username: username.trim(),
        password: password,
      });

      if (result && result.success && result.user) {
        const dbUser = result.user;
        const rawRole = (dbUser.role || 'USER').toUpperCase();

        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('userName', dbUser.fullName || dbUser.email);
        sessionStorage.setItem('userId', String(dbUser.id));

        let normalizedRole = 'USER';
        let sessionRole = 'guest';

        if (rawRole === 'ADMIN') {
          normalizedRole = 'ADMIN';
          sessionRole = 'admin';
        } else if (rawRole === 'OWNER' || rawRole === 'HOST') {
          normalizedRole = 'OWNER';
          sessionRole = 'host';
        } else {
          normalizedRole = 'TOURIST';
          sessionRole = 'guest';
        }

        sessionStorage.setItem('userRole', sessionRole);
        localStorage.setItem('user_role', normalizedRole);
        localStorage.setItem('user', JSON.stringify(dbUser));
        window.dispatchEvent(new Event('storage'));

        if (normalizedRole === 'ADMIN') {
          navigate('/admin/dashboard');
        } else if (normalizedRole === 'OWNER') {
          navigate('/owner/dashboard');
        } else {
          const redirectUrl = searchParams.get('redirect');
          if (redirectUrl) {
            navigate(redirectUrl);
          } else {
            navigate('/');
          }
        }
      } else {
        alert(result?.message || 'Tài khoản hoặc mật khẩu không chính xác!');
      }
    } catch (err) {
      alert('Lỗi kết nối máy chủ hoặc cơ sở dữ liệu!');
    }
  };

  /**
   * Đăng nhập bằng Google
   */
  const handleGoogleLogin = async (accessToken) => {
    setGoogleLoading(true);
    try {
      const result = await authService.loginWithGoogle(accessToken);
      if (result?.success && result.user) {
        const dbUser = result.user;
        const rawRole = (dbUser.role || 'USER').toUpperCase();
        const normalizedRole = rawRole === 'ADMIN' ? 'ADMIN' : (rawRole === 'OWNER' || rawRole === 'HOST') ? 'OWNER' : 'TOURIST';
        const sessionRole = rawRole === 'ADMIN' ? 'admin' : (rawRole === 'OWNER' || rawRole === 'HOST') ? 'host' : 'guest';

        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('userName', dbUser.fullName || dbUser.email);
        sessionStorage.setItem('userId', String(dbUser.id));
        sessionStorage.setItem('userRole', sessionRole);
        localStorage.setItem('user_role', normalizedRole);
        localStorage.setItem('user', JSON.stringify(dbUser));
        window.dispatchEvent(new Event('storage'));

        if (normalizedRole === 'ADMIN') navigate('/admin/dashboard');
        else if (normalizedRole === 'OWNER') navigate('/owner/dashboard');
        else navigate(searchParams.get('redirect') || '/');


      } else {
        alert(result?.message || 'Đăng nhập Google thất bại!');
      }
    } catch (err) {
      alert('Có lỗi xảy ra khi đăng nhập bằng Google. Vui lòng thử lại!');
    } finally {
      setGoogleLoading(false);
    }
  };

  const startGoogleLogin = useGoogleLogin({
    flow: 'implicit',
    scope: 'openid email profile',
    onSuccess: (tokenResponse) => handleGoogleLogin(tokenResponse.access_token),
    onError: () => {
      alert('Đăng nhập Google bị hủy hoặc gặp lỗi. Vui lòng thử lại!');
      setGoogleLoading(false);
    },
  });
  /**
   * Đăng nhập bằng Facebook
   */
  const handleFacebookLogin = async () => {
    setFacebookLoading(true);
    try {
      const fbData = await loginWithFacebookPopup();

      const result = await authService.loginWithFacebook(fbData);

      if (result && result.success && result.user) {
        const dbUser = result.user;
        const rawRole = (dbUser.role || 'USER').toUpperCase();
        let normalizedRole = 'TOURIST';
        let sessionRole = 'guest';
        if (rawRole === 'ADMIN') { normalizedRole = 'ADMIN'; sessionRole = 'admin'; }
        else if (rawRole === 'OWNER' || rawRole === 'HOST') { normalizedRole = 'OWNER'; sessionRole = 'host'; }

        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('userName', dbUser.fullName || dbUser.email);
        sessionStorage.setItem('userId', String(dbUser.id));
        sessionStorage.setItem('userRole', sessionRole);
        localStorage.setItem('user_role', normalizedRole);
        localStorage.setItem('user', JSON.stringify(dbUser));
        window.dispatchEvent(new Event('storage'));

        if (normalizedRole === 'ADMIN') navigate('/admin/dashboard');
        else if (normalizedRole === 'OWNER') navigate('/owner/dashboard');
        else {
          const redirectUrl = searchParams.get('redirect');
          navigate(redirectUrl || '/');
        }
      } else {
        alert(result?.message || 'Đăng nhập Facebook thất bại!');
      }
    } catch (err) {
      if (err.message === 'MISSING_APP_ID') {
        alert(
          'Chưa cấu hình Facebook App ID trong tệp .env (VITE_FACEBOOK_APP_ID)!\nVui lòng dán App ID Facebook vào tệp .env ở thư mục reactjs để kích hoạt tính năng này.'
        );
      } else if (!err.message?.includes('hủy')) {
        alert('Lỗi đăng nhập Facebook: ' + (err.message || 'Vui lòng thử lại sau!'));
      }
    } finally {
      setFacebookLoading(false);
    }
  };

  return (
    <div className="login-root">
      {/* Full Screen Background Video (1080p HD Native & Crystal Clear) */}
      <div className="login-video-wrapper">
        <video
          autoPlay
          muted
          loop
          playsInline
          className="login-video"
        >
          <source
            src="https://res.cloudinary.com/dwnbmfhel/video/upload/v1790141158/YTSave_YouTube_VIETNAM-My-Home-Masew-MyoMouse-Nguyen-Lo_Media_NSnkb1IAjbE_001_1080p_-_Trim_-_Trim_sdbnuc.mp4"
            type="video/mp4"
          />
          <iframe
            className="login-iframe"
            src="https://www.youtube.com/embed/NSnkb1IAjbE?autoplay=1&mute=1&loop=1&playlist=NSnkb1IAjbE&controls=0&showinfo=0&rel=0&enablejsapi=1&iv_load_policy=3&modestbranding=1&playsinline=1&vq=hd1080"
            allow="autoplay; encrypted-media"
            title="Background Video"
          />
        </video>
      </div>

      {/* Header Navigation Bar */}
      <header className="login-header">
        <Link className="login-logo-link" to="/">
          <div className="login-logo-icon-box">
            <img src="/logo_white.png" alt="Homestay Logo" className="login-logo-img" />
          </div>
          <div className="login-logo-text-box">
            <span className="login-logo-title">Cộng đồng Homestay Việt Nam</span>
            <span className="login-logo-sub">Về bản làng, tìm bình yên</span>
          </div>
        </Link>
        <div className="login-header-action">
          <Link className="login-home-btn" to="/">
            <i className="bi bi-house-door" />
            <span>Về trang chủ</span>
          </Link>
        </div>
      </header>

      {/* Right-aligned Login Box */}
      <main className="login-main">
        <div className="login-card">
          {/* Header Title */}
          <div className="login-card-header">
            <h2 className="login-card-title">
              Đăng nhập tài khoản
            </h2>
            <p className="login-card-subtitle">Chào mừng bạn quay trở lại với Homestay Việt Nam</p>
          </div>

          {/* Form Inputs */}
          <form id="login-form" className="login-form" onSubmit={handleLogin}>
            {/* Email / Phone */}
            <div className="login-form-group">
              <label className="login-label" htmlFor="username-input">
                Email hoặc Số điện thoại <span className="login-required">*</span>
              </label>
              <div className="login-input-group">
                <div className="login-input-icon">
                  <i className="bi bi-envelope" />
                </div>
                <input
                  className="login-input"
                  id="username-input"
                  placeholder="Nhập email hoặc số điện thoại của bạn"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="login-form-group">
              <label className="login-label" htmlFor="password-input">
                Mật khẩu <span className="login-required">*</span>
              </label>
              <div className="login-input-group">
                <div className="login-input-icon">
                  <i className="bi bi-lock" />
                </div>
                <input
                  className="login-input login-input-password"
                  id="password-input"
                  placeholder="Nhập mật khẩu"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  className="login-input-toggle-btn"
                  onClick={togglePasswordVisibility}
                  type="button"
                  id="eye-button"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  <i className={`bi ${showPassword ? 'bi-eye' : 'bi-eye-slash'}`} id="eye-icon" />
                </button>
              </div>
              {/* Quên mật khẩu link */}
              <div className="login-forgot-wrap">
                <button
                  type="button"
                  onClick={openForgotPasswordModal}
                  className="login-forgot-btn"
                >
                  <i className="bi bi-key" />
                  <span>Quên mật khẩu?</span>
                </button>
              </div>
            </div>

            {/* Primary CTA Button */}
            <button className="login-submit-btn" type="submit">
              <span>Đăng nhập</span>
              <i className="bi bi-arrow-right" />
            </button>
          </form>

          {/* Divider */}
          <div className="login-divider">
            <div className="login-divider-line" />
            <span className="login-divider-text">Hoặc đăng nhập nhanh bằng</span>
          </div>

          {/* Social Logins */}
          <div className="login-social-grid">
            <button
              className="login-social-btn"
              type="button"
              id="google-login-btn"
              onClick={() => startGoogleLogin()}
              disabled={googleLoading || facebookLoading}
            >
              {googleLoading ? (
                <>
                  <span className="login-social-spinner" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <svg className="login-social-svg" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15Z" />
                    <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z" />
                    <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.8a20 20 0 0 0 0 17.8l6.8-5.3Z" />
                    <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.9-5.9A19.7 19.7 0 0 0 24 4 20 20 0 0 0 5.8 15.1l6.8 5.3C14.2 15.6 18.7 12 24 12Z" />
                  </svg>
                  <span>Google</span>
                </>
              )}
            </button>
            <button
              className="login-social-btn"
              type="button"
              id="facebook-login-btn"
              onClick={handleFacebookLogin}
              disabled={facebookLoading || googleLoading}
            >
              {facebookLoading ? (
                <>
                  <span className="login-social-spinner" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <i className="bi bi-facebook login-fb-icon" />
                  <span>Facebook</span>
                </>
              )}
            </button>
          </div>

          {/* Bottom Registration Links (Nối sang register với role tương ứng) */}
          <div className="login-register-footer">
            <div className="login-register-note">
              <span>Bạn chưa có tài khoản?</span>
            </div>
            <div className="login-register-links">
              <Link
                className="login-reg-btn"
                to="/register?role=guest"
                id="link-reg-guest"
              >
                <i className="bi bi-person-luggage" />
                <span>Đăng ký Khách thuê</span>
              </Link>
              <Link
                className="login-reg-btn"
                to="/register?role=host"
                id="link-reg-host"
              >
                <i className="bi bi-house-heart-fill" />
                <span>Đăng ký Chủ nhà</span>
              </Link>
            </div>
          </div>
        </div>
      </main>

      {/* Modal Quên mật khẩu - Kiểm tra email và gửi OTP */}
      {forgotModalOpen && (
        <div
          id="forgot-password-modal"
          className="login-modal-overlay"
          onClick={(e) => {
            if (e.target.id === 'forgot-password-modal') closeForgotPasswordModal();
          }}
        >
          <div className="login-modal-box" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={closeForgotPasswordModal}
              className="login-modal-close"
              aria-label="Đóng"
            >
              <i className="bi bi-x-lg" />
            </button>

            <div className="login-modal-head">
              <div className="login-modal-icon-badge">
                <i className={forgotStep === 1 ? "bi bi-envelope-check" : "bi bi-shield-lock"} />
              </div>
              <div>
                <h3>{forgotStep === 1 ? 'Quên mật khẩu?' : 'Nhập mã OTP & Đặt mật khẩu mới'}</h3>
                <p>
                  {forgotStep === 1
                    ? 'Nhập email để hệ thống kiểm tra và gửi mã xác nhận'
                    : `Mã OTP đã được gửi đến: ${resetInput}`}
                </p>
              </div>
            </div>

            {/* Thông báo lỗi */}
            {resetError && (
              <div className="login-modal-alert error">
                <i className="bi bi-exclamation-triangle-fill" />
                <span>{resetError}</span>
              </div>
            )}

            {/* Thông báo thành công */}
            {resetSuccess && (
              <div className="login-modal-alert success">
                <i className="bi bi-check-circle-fill" />
                <span>{resetSuccess}</span>
              </div>
            )}

            {/* BƯỚC 1: KIỂM TRA EMAIL TRONG HỆ THỐNG */}
            {forgotStep === 1 ? (
              <form onSubmit={handleCheckEmailAndSendOtp} className="login-form">
                <div className="login-form-group">
                  <label className="login-label">
                    Email đăng ký tài khoản <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    id="reset-input"
                    className="login-input"
                    placeholder="Ví dụ: your-email@gmail.com"
                    value={resetInput}
                    onChange={(e) => {
                      setResetInput(e.target.value);
                      if (resetError) setResetError('');
                    }}
                    required
                    autoFocus
                  />
                  <span className="login-helper-text">
                    Hệ thống sẽ kiểm tra xem email này đã tồn tại chưa rồi mới gửi mã OTP.
                  </span>
                </div>

                <div className="login-modal-actions">
                  <button
                    type="button"
                    onClick={closeForgotPasswordModal}
                    className="login-modal-cancel-btn"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="login-modal-submit-btn"
                  >
                    {resetLoading ? 'Đang kiểm tra...' : 'Tiếp tục'}
                  </button>
                </div>
              </form>
            ) : (
              /* BƯỚC 2: NHẬP MÃ OTP VÀ MẬT KHẨU MỚI */
              <form onSubmit={handleResetPasswordSubmit} className="login-form">
                <div className="login-form-group">
                  <label className="login-label">
                    Mã xác nhận OTP (6 số) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="otp-input"
                    maxLength={6}
                    className="login-input"
                    style={{ textAlign: 'center', fontWeight: 'bold', letterSpacing: '6px', fontSize: '18px' }}
                    placeholder="123456"
                    value={otpInput}
                    onChange={(e) => {
                      setOtpInput(e.target.value);
                      if (resetError) setResetError('');
                    }}
                    required
                    autoFocus
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                    <span className="login-helper-text">Mã có hiệu lực trong 15 phút</span>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotStep(1);
                        setResetError('');
                        setResetSuccess('');
                      }}
                      style={{ fontSize: '12px', color: '#15803D', background: 'transparent', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Đổi email khác
                    </button>
                  </div>
                </div>

                <div className="login-form-group">
                  <label className="login-label">
                    Mật khẩu mới <span className="text-red-500">*</span>
                  </label>
                  <div className="login-input-wrapper">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      id="new-password-input"
                      className="login-input"
                      placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
                      value={newPasswordInput}
                      onChange={(e) => {
                        setNewPasswordInput(e.target.value);
                        if (resetError) setResetError('');
                      }}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="login-toggle-pw-btn"
                    >
                      <i className={`bi ${showNewPassword ? 'bi-eye' : 'bi-eye-slash'}`} />
                    </button>
                  </div>
                </div>

                <div className="login-modal-actions">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotStep(1);
                      setResetError('');
                      setResetSuccess('');
                    }}
                    className="login-modal-cancel-btn"
                  >
                    Quay lại
                  </button>
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="login-modal-submit-btn"
                  >
                    {resetLoading ? 'Đang xử lý...' : 'Xác nhận đổi mật khẩu'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
