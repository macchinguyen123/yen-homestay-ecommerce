import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '../../../services/authService';
import { bookingService } from '../../../services/bookingService';
import { chatService } from '../../../services/chatService';
import './Bookings.css';

const mapBooking = (b) => ({
  ...b,
  status: (b.status || '').toLowerCase(),
  code: b.bookingCode || b.code || '',
  homestayImg: b.homestayImage || b.homestayImg || '',
  homestayName: b.homestayName || 'Homestay YÊN',
  location: b.location || 'Việt Nam',
  complaint: b.complaint ? { ...b.complaint } : null,
});

export default function Bookings() {
  const currentUser = authService.getCurrentUser();
  const userId = currentUser?.id || currentUser?.userId || (sessionStorage.getItem('userId') ? Number(sessionStorage.getItem('userId')) : null);
  const initialData = useMemo(() => {
    return bookingService.getCachedUserBookings(userId).map(mapBooking);
  }, [userId]);

  const [userBookings, setUserBookings] = useState(initialData);
  const [loading, setLoading] = useState(initialData.length === 0);
  const [currentFilter, setCurrentFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState({ show: false, msg: '' });

  // Task Modal State
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [activeTaskBkId, setActiveTaskBkId] = useState(null);
  const [activeTaskItem, setActiveTaskItem] = useState(null);
  const [starRating, setStarRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewContent, setReviewContent] = useState('');
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const photoInputRef = useRef(null);

  // Complaint Modal State
  const [complaintModalOpen, setComplaintModalOpen] = useState(false);
  const [activeCmpBkId, setActiveCmpBkId] = useState(null);
  const [cmpType, setCmpType] = useState('');
  const [cmpSeverity, setCmpSeverity] = useState('medium');
  const [cmpContent, setCmpContent] = useState('');
  const [cmpContact, setCmpContact] = useState('');
  const [cmpResolution, setCmpResolution] = useState('apology');

  // Receipt Modal State
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activeReceiptBkId, setActiveReceiptBkId] = useState(null);

  const openReceiptModal = (bkId) => {
    setActiveReceiptBkId(bkId);
    setReceiptModalOpen(true);
  };

  const navigate = useNavigate();

  const showToast = (msg) => {
    setToast({ show: true, msg });
    setTimeout(() => setToast({ show: false, msg: '' }), 3200);
  };

  const handleChatOwner = async (arg) => {
    const user = authService.getCurrentUser();
    if (!user) { navigate('/login'); return; }
    const homestayId = Number(
      (typeof arg === 'number' || (typeof arg === 'string' && !isNaN(arg)))
        ? arg
        : arg?.currentTarget?.dataset?.homestayId || arg?.target?.closest('button')?.dataset?.homestayId || arg?.homestayId || filteredBookings[0]?.homestayId
    );
    if (!homestayId) return;
    try {
      const conversation = await chatService.open(homestayId);
      navigate('/messages', { state: { conversation } });
    } catch (err) {
      if (err.message?.includes('chủ') || err.message?.includes('bản thân')) {
        showToast('Bạn chính là chủ homestay bạn không thể chat với bản thân');
      } else {
        showToast(err.message || 'Không thể mở cuộc trò chuyện.');
      }
    }
  };

  const loadBookings = useCallback(async () => {
    if (!userId) { setUserBookings([]); setLoading(false); return; }
    const data = await bookingService.getUserBookings(userId);
    setUserBookings(data.map(mapBooking));
    setLoading(false);
  }, [userId]);

  useEffect(() => { loadBookings(); }, [loadBookings]);

  // Stats calculation
  const stats = useMemo(() => {
    const activeCount = userBookings.filter((b) => b.status === 'active').length;
    const upcomingCount = userBookings.filter((b) => b.status === 'upcoming').length;
    const completedCount = userBookings.filter((b) => b.status === 'completed').length;
    const complaintCount = userBookings.filter((b) => b.status === 'complaint').length;
    const cancelledCount = userBookings.filter((b) => b.status === 'cancelled').length;
    const pendingTasksCount = userBookings.reduce((sum, b) => {
      if (!b.task) return sum;
      if (Array.isArray(b.task.checklist) && b.task.checklist.length > 0) {
        return sum + b.task.checklist.filter((i) => !i.done).length;
      }
      return sum + (b.task.status === 'pending' ? 1 : 0);
    }, 0);
    return {
      all: userBookings.length,
      active: activeCount,
      upcoming: upcomingCount,
      completed: completedCount,
      complaint: complaintCount,
      cancelled: cancelledCount,
      pendingTasks: pendingTasksCount,
    };
  }, [userBookings]);

  // Filtered List
  const filteredBookings = useMemo(() => {
    return userBookings.filter((b) => {
      if (currentFilter !== 'all' && b.status !== currentFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (b.homestayName || '').toLowerCase().includes(q);
        const matchCode = (b.code || '').toLowerCase().includes(q);
        const matchLoc = (b.location || '').toLowerCase().includes(q);
        return matchName || matchCode || matchLoc;
      }
      return true;
    });
  }, [userBookings, currentFilter, searchQuery]);

  const LOCAL_PHOTO_KEY = (bkId) => `yen_local_checkin_photos_${bkId}`;

  const compressImageToDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rawUrl = ev.target.result;
        const img = new Image();
        img.onload = () => {
          try {
            const maxDim = 800;
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.75));
          } catch {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
      reader.readAsDataURL(file);
    });

  const savePhotosLocal = (bkId, photos) => {
    if (!bkId) return;
    try {
      localStorage.setItem(LOCAL_PHOTO_KEY(bkId), JSON.stringify(photos));
    } catch (e) {
      console.warn('Bộ nhớ localStorage đầy, giữ ảnh trong phiên hiện tại:', e);
    }
  };

  const handlePhotoFileChange = async (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (files.length === 0) {
      showToast('Vui lòng chọn tệp hình ảnh hợp lệ (.jpg, .png, .webp...)');
      return;
    }

    const remainingSlots = Math.max(0, 5 - selectedPhotos.length);
    if (remainingSlots === 0) {
      showToast('Bạn chỉ có thể đính kèm tối đa 5 ảnh!');
      return;
    }

    const filesToAdd = files.slice(0, remainingSlots);
    try {
      const converted = await Promise.all(
        filesToAdd.map(async (f, idx) => ({
          id: `${Date.now()}_${idx}_${f.name}`,
          name: f.name,
          dataUrl: await compressImageToDataUrl(f),
        }))
      );
      const next = [...selectedPhotos, ...converted].slice(0, 5);
      setSelectedPhotos(next);
      savePhotosLocal(activeTaskBkId, next);
      showToast(`Đã lưu ${converted.length} ảnh từ thiết bị vào máy!`);
    } catch {
      showToast('Không thể đọc ảnh từ thiết bị, vui lòng thử ảnh khác.');
    }
  };

  const handleRemovePhoto = (photoId) => {
    const next = selectedPhotos.filter((p) => p.id !== photoId);
    setSelectedPhotos(next);
    savePhotosLocal(activeTaskBkId, next);
  };

  // Task Modal Handler
  const openTaskModal = (bkId, item = null) => {
    setActiveTaskBkId(bkId);
    const bk = userBookings.find((b) => b.id === bkId);
    let chosenItem = item;
    if (!chosenItem && bk?.task?.checklist && bk.task.checklist.length > 0) {
      chosenItem = bk.task.checklist.find((i) => !i.done) || bk.task.checklist[0];
    }
    setActiveTaskItem(chosenItem);
    setTaskModalOpen(true);
    setStarRating(5);
    setReviewTitle('');
    setReviewContent('');
    try {
      const savedPhotos = JSON.parse(localStorage.getItem(LOCAL_PHOTO_KEY(bkId)) || '[]');
      setSelectedPhotos(Array.isArray(savedPhotos) ? savedPhotos : []);
    } catch {
      setSelectedPhotos([]);
    }
  };

  const handleTaskSubmit = async (e) => {
    e.preventDefault();
    if (!reviewContent.trim() || reviewContent.trim().length < 10) {
      showToast('Vui lòng nhập nội dung đánh giá chi tiết tối thiểu 10 ký tự!');
      return;
    }
    const bk = userBookings.find((b) => b.id === activeTaskBkId);
    if (!bk) return;
    try {
      const targetTaskId = activeTaskItem?.taskId || activeTaskItem?.id || bk.task?.id;
      const res = await bookingService.submitReview({
        bookingId: bk.id,
        touristId: userId,
        homestayId: bk.homestayId,
        taskId: targetTaskId,
        rating: starRating,
        title: reviewTitle,
        comment: reviewContent,
        images: selectedPhotos.length > 0 ? JSON.stringify(selectedPhotos.map((p) => p.dataUrl)) : undefined,
      });
      if (!res?.success) { showToast(res?.message || 'Gửi đánh giá thất bại!'); return; }
      setTaskModalOpen(false);
      showToast('Đã hoàn thành nhiệm vụ & gửi đánh giá thành công!');
      loadBookings();
    } catch (err) {
      showToast('Không kết nối được máy chủ!');
    }
  };

  // Complaint Modal Handler
  const openComplaintModal = (bkId) => {
    setActiveCmpBkId(bkId);
    setComplaintModalOpen(true);
    setCmpType('');
    setCmpContent('');
    setCmpContact('');
  };

  const handleComplaintSubmit = async (e) => {
    e.preventDefault();
    if (!cmpType) { showToast('Vui lòng chọn loại vấn đề!'); return; }
    if (!cmpContent.trim() || cmpContent.trim().length < 20) {
      showToast('Vui lòng mô tả chi tiết sự việc (tối thiểu 20 ký tự)!');
      return;
    }
    if (!cmpContact.trim()) { showToast('Vui lòng nhập SĐT/Email để nhận phản hồi!'); return; }
    const bk = userBookings.find((b) => b.id === activeCmpBkId);
    if (!bk) return;
    try {
      const res = await bookingService.submitComplaint({
        bookingId: bk.id,
        reporterId: userId,
        reportedHomestayId: bk.homestayId,
        reportType: cmpType,
        severity: cmpSeverity,
        content: cmpContent + '\n[Liên hệ: ' + cmpContact + ']',
      });
      if (!res?.success) { showToast(res?.message || 'Gửi khiếu nại thất bại!'); return; }
      setComplaintModalOpen(false);
      showToast('Khiếu nại đã gửi thành công! Mã ticket: ' + res.ticketCode);
      loadBookings();
    } catch (err) {
      showToast('Không kết nối được máy chủ!');
    }
  };

  const activeTaskBk = userBookings.find((b) => b.id === activeTaskBkId);
  const activeCmpBk = userBookings.find((b) => b.id === activeCmpBkId);
  const activeReceiptBk = userBookings.find((b) => b.id === activeReceiptBkId);

  return (
    <div className="bk-page">
      <div className="bk-container">
        <div className="bk-layout-grid">

          {/* 1. LEFT SIDEBAR */}
          <aside className="bk-sidebar-col">
            <div className="bk-user-profile-card">
              <div className="d-flex align-items-center gap-3 mb-3" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img src={currentUser?.avatar || `https://ui-avatars.com/api/?background=15803D&color=fff&name=${encodeURIComponent(currentUser?.fullName || 'K')}`}
                  alt="Avatar" className="bk-avatar-img" />
                <div>
                  <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>{currentUser?.fullName || 'Khách'}</h2>
                  <span className="badge-member-tag" style={{ marginTop: 4 }}>
                    <i className="bi bi-house-heart-fill text-success" /> Du khách YÊN
                  </span>
                </div>
              </div>

              <div className="bk-sidebar-stats-grid">
                <div className="sidebar-stat-item">
                  <span className="lbl">Đang ở</span>
                  <b className="val text-success" style={{ color: '#15803D' }}>{stats.active} phòng</b>
                </div>
                <div className="sidebar-stat-item">
                  <span className="lbl">Việc cần làm</span>
                  <b className="val text-warning" style={{ color: '#D97706' }}>{stats.pendingTasks} mục</b>
                </div>
              </div>
            </div>

            <div className="account-sidebar-card">
              <div className="sidebar-title">
                <span className="sidebar-title-dot" /> Quản lý phòng đặt
              </div>
              <div className="account-nav-list">
                <button type="button" className={`account-nav-item ${currentFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setCurrentFilter('all')}>
                  <i className="bi bi-grid-fill nav-item-icon" />
                  <span className="nav-item-label">Tất cả phòng đặt</span>
                  <span className="nav-badge-count">{stats.all}</span>
                </button>
                <button type="button" className={`account-nav-item ${currentFilter === 'active' ? 'active' : ''}`}
                  onClick={() => setCurrentFilter('active')}>
                  <i className="bi bi-house-heart-fill nav-item-icon text-success" />
                  <span className="nav-item-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    Đang lưu trú <span className="active-pulse-dot" />
                  </span>
                  <span className="nav-badge-count">{stats.active}</span>
                </button>
                <button type="button" className={`account-nav-item ${currentFilter === 'upcoming' ? 'active' : ''}`}
                  onClick={() => setCurrentFilter('upcoming')}>
                  <i className="bi bi-clock-history nav-item-icon" />
                  <span className="nav-item-label">Sắp nhận phòng</span>
                  <span className="nav-badge-count">{stats.upcoming}</span>
                </button>
                <button type="button" className={`account-nav-item ${currentFilter === 'completed' ? 'active' : ''}`}
                  onClick={() => setCurrentFilter('completed')}>
                  <i className="bi bi-check-circle-fill nav-item-icon" />
                  <span className="nav-item-label">Đã hoàn thành</span>
                  <span className="nav-badge-count">{stats.completed}</span>
                </button>
                <button type="button" className={`account-nav-item ${currentFilter === 'complaint' ? 'active' : ''}`}
                  onClick={() => setCurrentFilter('complaint')}>
                  <i className="bi bi-exclamation-triangle-fill nav-item-icon" />
                  <span className="nav-item-label">Khiếu nại</span>
                  <span className="nav-badge-count">{stats.complaint}</span>
                </button>
                <button type="button" className={`account-nav-item ${currentFilter === 'cancelled' ? 'active' : ''}`}
                  onClick={() => setCurrentFilter('cancelled')}>
                  <i className="bi bi-x-circle-fill nav-item-icon text-danger" />
                  <span className="nav-item-label">Đã hủy</span>
                  <span className="nav-badge-count">{stats.cancelled}</span>
                </button>
              </div>
            </div>
          </aside>

          {/* 2. RIGHT CONTENT AREA */}
          <section className="bk-content-col">
            <div className="bk-toolbar">
              <div>
                <h1>Đặt Phòng & Danh Sách Nhiệm Vụ</h1>
                <p>Theo dõi lịch sử chuyến đi và thực hiện các nhiệm vụ tích quà tại Homestay</p>
              </div>
              <div className="search-hs-box">
                <div className="search-icon-badge"><i className="bi bi-search" /></div>
                <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên homestay, mã đặt..." />
              </div>
            </div>

            <div className="bk-cards-list">
              {filteredBookings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', background: '#FFFFFF', borderRadius: 18, border: '1.5px dashed #CBD5E1' }}>
                  <i className="bi bi-calendar-x" style={{ fontSize: '2.5rem', color: '#94A3B8', display: 'block', marginBottom: 12 }} />
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0F172A', marginBottom: 6 }}>{loading ? 'Đang tải lịch sử đặt phòng...' : !userId ? 'Vui lòng đăng nhập để xem lịch sử đặt phòng' : userBookings.length === 0 ? 'Bạn chưa có chuyến đi nào' : 'Chưa có lịch sử phòng đặt trong mục này'}</h3>
                  <p style={{ fontSize: '0.88rem', color: '#64748B', marginBottom: 18 }}>Hãy khám phá các homestay sinh thái tuyệt đẹp và đặt chuyến đi ngay hôm nay!</p>
                  <Link to={userId ? "/" : "/login"} className="btn-complete-mission" style={{ display: 'inline-flex', textDecoration: 'none' }}>
                    <i className="bi bi-compass" /> Khám phá Homestay ngay
                  </Link>
                </div>
              ) : (
                filteredBookings.map((bk) => {
                  const isTaskDone = bk.task && bk.task.status === 'completed';
                  const checklist = Array.isArray(bk.task?.checklist) ? bk.task.checklist : [];
                  const doneCount = checklist.filter((i) => i.done).length;
                  const totalCount = checklist.length;

                  return (
                    <div key={bk.id} className={`bk-card-item ${bk.status === 'active' ? 'is-active-stay' : ''}`}>
                      <div className="bk-card-header">
                        <div className="bk-code-group">
                          <span className="bk-code-label">Mã đặt phòng:</span>
                          <span className="bk-code-val">{bk.code}</span>
                        </div>
                        {bk.status === 'active' && <span className="status-badge status-active"><span className="active-pulse-dot" /> ĐANG LƯU TRÚ</span>}
                        {bk.status === 'upcoming' && <span className="status-badge status-upcoming"><i className="bi bi-clock-history" /> SẮP NHẬN PHÒNG</span>}
                        {bk.status === 'completed' && <span className="status-badge status-completed"><i className="bi bi-check-circle-fill" /> ĐÃ HOÀN THÀNH</span>}
                        {bk.status === 'complaint' && <span className="status-badge status-complaint"><i className="bi bi-exclamation-triangle-fill" /> Khiếu nại ({bk.complaint?.statusText})</span>}
                        {bk.status === 'cancelled' && <span className="status-badge status-cancelled"><i className="bi bi-x-circle-fill" /> ĐÃ HỦY</span>}
                      </div>

                      <div className="bk-card-body">
                        <div className="bk-img-box">
                          <img src={bk.homestayImg} alt={bk.homestayName} />
                        </div>
                        <div className="bk-info-box">
                          <h3 className="bk-hs-name">{bk.homestayName}</h3>
                          <div className="bk-hs-location">
                            <i className="bi bi-geo-alt-fill text-danger" /> {bk.location}
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((bk.homestayName ? bk.homestayName + ' ' : '') + (bk.location || ''))}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bk-hs-location-link"
                              title="Mở ứng dụng Google Maps chỉ đường"
                            >
                              <i className="bi bi-compass" /> Chỉ đường
                            </a>
                          </div>
                          <div className="bk-specs-row">
                            <span><i className="bi bi-house-door text-success" /> {bk.roomType}</span>
                            <span>•</span>
                            <span><i className="bi bi-people text-primary" /> {bk.guests}</span>
                          </div>
                          <div className="bk-dates-chip">
                            <i className="bi bi-calendar-event" />
                            <span>Nhận: {bk.checkIn} — Trả: {bk.checkOut} ({bk.nights} đêm)</span>
                          </div>
                          <div className="bk-price-row">
                            <div>
                              <span style={{ fontSize: '0.78rem', color: '#64748B' }}>Tổng cộng:</span>
                              <div className="bk-price-val">{bk.totalPrice}</div>
                            </div>
                            <div className="bk-pay-tag"><i className="bi bi-shield-check" /> {bk.payStatus}</div>
                          </div>
                        </div>
                      </div>

                      {/* TASK CHECKLIST BOX */}
                      {bk.task && (
                        <div className={`bk-task-checklist-box ${isTaskDone ? 'is-completed' : ''}`}>
                          <div className="task-checklist-head">
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                              <div className={`task-checklist-icon-badge ${isTaskDone ? 'completed' : ''}`}>
                                <i className={`bi ${isTaskDone ? 'bi-check-circle-fill' : 'bi-card-checklist'}`} />
                              </div>
                              <div>
                                <h4 className="task-checklist-title">{bk.task.title}</h4>
                                {bk.task.description && (
                                  <p style={{ margin: '3px 0 6px', fontSize: '0.82rem', color: '#475569', lineHeight: 1.45 }}>
                                    <i className="bi bi-info-circle text-primary" style={{ marginRight: 5 }} />
                                    {bk.task.description}
                                  </p>
                                )}
                                <span className="task-reward-pill"><i className="bi bi-gift-fill" /> {bk.task.rewardText}</span>
                              </div>
                            </div>
                            <span className={`task-progress-badge ${isTaskDone ? 'done' : 'pending'}`}>
                              {isTaskDone ? `${totalCount}/${totalCount} việc hoàn thành` : `${doneCount}/${totalCount} việc đã làm`}
                            </span>
                          </div>

                          <div className="task-checklist-items">
                            {checklist.map((item) => (
                              <div key={item.id || item.taskId} className={`task-item-row ${item.done ? 'done' : ''}`}
                                onClick={() => openTaskModal(bk.id, item)}
                                title="Bấm để xem và hoàn thành nhiệm vụ này">
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
                                  <i className={`bi ${item.done ? 'bi-check-square-fill text-success' : 'bi-square'}`}
                                    style={{ fontSize: '1.05rem', marginTop: 2, flexShrink: 0 }} />
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                      <span style={{ fontWeight: 600, color: item.done ? '#64748B' : '#0F172A', textDecoration: item.done ? 'line-through' : 'none' }}>
                                        {item.title || item.text}
                                      </span>
                                      {item.rewardText && (
                                        <span style={{ fontSize: '0.78rem', color: '#D97706', background: '#FEF3C7', padding: '1px 8px', borderRadius: 12, fontWeight: 700 }}>
                                          🎁 {item.rewardText}
                                        </span>
                                      )}
                                    </div>
                                    {item.description && (
                                      <div style={{ fontSize: '0.78rem', color: '#64748B', lineHeight: 1.35, textDecoration: item.done ? 'line-through' : 'none' }}>
                                        {item.description}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span className={`task-item-status-tag ${item.done ? 'done' : 'pending'}`} style={{ alignSelf: 'center', flexShrink: 0 }}>
                                  {item.done ? 'Đã xong' : 'Chưa xong'}
                                </span>
                              </div>
                            ))}
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                            <button type="button" className={`btn-complete-mission ${isTaskDone ? 'done' : ''}`}
                              onClick={() => {
                                const nextPending = checklist.find((i) => !i.done) || checklist[0];
                                openTaskModal(bk.id, nextPending);
                              }}>
                              <i className={`bi ${isTaskDone ? 'bi-patch-check-fill' : 'bi-cloud-arrow-up-fill'}`} />
                              {isTaskDone ? 'Nhiệm vụ đã hoàn thành' : 'Hoàn thành nhiệm vụ'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* CARD FOOTER */}
                      <div className="bk-card-footer">
                        <button type="button" className="yn-btn yn-btn--outline yn-btn--lg yn-btn--block" data-homestay-id={bk.homestayId} onClick={handleChatOwner}>
                          <i className="bi bi-chat-dots" /> Chat với chủ nhà
                        </button>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((bk.homestayName ? bk.homestayName + ' ' : '') + (bk.location || ''))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-direction-link"
                            title="Mở Google Maps chỉ đường"
                          >
                            <i className="bi bi-geo-alt-fill" /> Chỉ đường Maps
                          </a>
                          <button type="button" className="btn-receipt-trigger" onClick={() => openReceiptModal(bk.id)}>
                            <i className="bi bi-receipt" /> Biên lai
                          </button>
                          <button type="button" className="btn-complaint-trigger" onClick={() => openComplaintModal(bk.id)}>
                            <i className="bi bi-exclamation-triangle-fill" /> {bk.status === 'complaint' ? 'Xem khiếu nại' : 'Khiếu nại'}
                          </button>
                          <Link to={`/homestay/${bk.homestayId}`} className="btn-action-ghost">Xem phòng</Link>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

        </div>
      </div>

      {/* ── MODAL CHI TIẾT NHIỆM VỤ & BÀI ĐÁNH GIÁ ── */}
      <div className={`bk-modal-overlay ${taskModalOpen ? 'show' : ''}`}>
        <div className="bk-modal-card">
          <div className="bk-modal-head">
            <h3><i className="bi bi-clipboard-check text-success" /> Chi Tiết Nhiệm Vụ Homestay</h3>
            <button type="button" className="bk-modal-close" onClick={() => setTaskModalOpen(false)}>×</button>
          </div>
          <div className="bk-modal-body">
            <div className="task-detail-banner">
              <i className="bi bi-gift-fill" style={{ fontSize: '1.5rem', color: '#D97706', flexShrink: 0 }} />
              <div>
                <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                  {activeTaskItem?.title || activeTaskBk?.task?.title || 'Nhiệm vụ trải nghiệm Homestay'}
                </h4>
                <p style={{ margin: '4px 0 0', color: '#475569', fontSize: '0.86rem', lineHeight: 1.45 }}>
                  {activeTaskItem?.description || activeTaskBk?.task?.description || `Dành riêng cho chuyến lưu trú tại ${activeTaskBk?.homestayName}.`}
                </p>
                <div style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#D97706', fontWeight: 700, fontSize: '0.84rem' }}>
                  <i className="bi bi-gift-fill" /> Phần thưởng nhận được: {activeTaskItem?.rewardText || activeTaskBk?.task?.rewardText}
                </div>
              </div>
            </div>

            {/* DANH SÁCH CÁC NHIỆM VỤ CỦA HOMESTAY TỪ CSDL */}
            {activeTaskBk?.task?.checklist && activeTaskBk.task.checklist.length > 1 && (
              <div style={{ margin: '14px 0', background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '12px 16px', borderRadius: 10 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="bi bi-list-check text-success" /> Chọn nhiệm vụ bạn muốn nộp bài thực hiện:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {activeTaskBk.task.checklist.map((item) => {
                    const isSelected = activeTaskItem ? (activeTaskItem.taskId === item.taskId || activeTaskItem.id === item.id) : false;
                    return (
                      <div key={item.id || item.taskId}
                        onClick={() => setActiveTaskItem(item)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 12px',
                          borderRadius: 8,
                          cursor: 'pointer',
                          background: isSelected ? '#EFF6FF' : '#FFFFFF',
                          border: isSelected ? '1.5px solid #2563EB' : '1px solid #E2E8F0',
                          transition: 'all 0.2s ease'
                        }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
                          <i className={`bi ${item.done ? 'bi-check-circle-fill text-success' : (isSelected ? 'bi-record-circle-fill text-primary' : 'bi-circle text-muted')}`} />
                          <span style={{ fontWeight: isSelected ? 700 : 500, color: item.done ? '#64748B' : '#0F172A', textDecoration: item.done ? 'line-through' : 'none' }}>
                            {item.title || item.text}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.78rem', color: item.done ? '#16A34A' : '#D97706', fontWeight: 700 }}>
                          {item.done ? '✓ Đã hoàn thành' : (item.rewardText ? `🎁 ${item.rewardText}` : 'Chưa xong')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {((activeTaskItem && activeTaskItem.done) || (activeTaskBk?.task?.status === 'completed' && (!activeTaskItem || activeTaskItem.done))) && activeTaskBk?.task?.userReview ? (
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: 20 }}>
                <span className="status-badge status-completed" style={{ marginBottom: 12 }}>ĐÃ HOÀN THÀNH</span>
                <div style={{ fontSize: '1.2rem', color: '#F59E0B', marginBottom: 8 }}>
                  {'★'.repeat(Math.max(1, Math.min(5, Math.round(Number(activeTaskBk.task.userReview.rating || 5)))))}
                </div>
                <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A', margin: '0 0 6px' }}>
                  {activeTaskBk.task.userReview.title}
                </h4>
                <p style={{ fontSize: '0.88rem', color: '#334155', margin: 0 }}>
                  {activeTaskBk.task.userReview.content}
                </p>
              </div>
            ) : (
              <form onSubmit={handleTaskSubmit}>
                <div className="bk-rating-section">
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 8 }}>1. Chọn số sao đánh giá trải nghiệm</div>
                  <div className="star-rating-box">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button key={s} type="button" className={`star-btn ${s <= starRating ? 'active' : ''}`}
                        onClick={() => setStarRating(s)}>★</button>
                    ))}
                  </div>
                </div>

                <div className="form-group-review">
                  <label htmlFor="reviewTitle">2. Tiêu đề nhận xét</label>
                  <input type="text" id="reviewTitle" className="form-input-review" value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)} placeholder="Ví dụ: Chuyến đi nghỉ dưỡng tuyệt vời..." required />
                </div>

                <div className="form-group-review">
                  <label htmlFor="reviewContent">3. Nội dung nhận xét chi tiết</label>
                  <textarea id="reviewContent" className="form-textarea-review" value={reviewContent}
                    onChange={(e) => setReviewContent(e.target.value)} placeholder="Chia sẻ cảm nhận về phòng ở, thái độ chủ nhà..." required />
                </div>

                <div className="form-group-review">
                  <label>4. Đính kèm ảnh check-in thực tế ({selectedPhotos.length}/5)</label>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handlePhotoFileChange}
                  />
                  <div
                    className="photo-upload-box"
                    onClick={() => photoInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                  >
                    <i className="bi bi-camera-fill" />
                    <p><b>Bấm để chọn ảnh từ thiết bị</b> (Tối đa 5 ảnh · Lưu trực tiếp trên máy)</p>
                  </div>
                  {selectedPhotos.length > 0 && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))',
                        gap: 8,
                        marginTop: 10
                      }}
                    >
                      {selectedPhotos.map((photo) => (
                        <div
                          key={photo.id}
                          style={{
                            position: 'relative',
                            aspectRatio: '1 / 1',
                            borderRadius: 10,
                            overflow: 'hidden',
                            border: '1.5px solid #CBD5E1',
                            background: '#F1F5F9'
                          }}
                        >
                          <img
                            src={photo.dataUrl}
                            alt={photo.name}
                            title={photo.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(photo.id)}
                            title="Xóa ảnh này"
                            style={{
                              position: 'absolute',
                              top: 4,
                              right: 4,
                              width: 22,
                              height: 22,
                              borderRadius: '50%',
                              border: 'none',
                              background: 'rgba(15, 23, 42, 0.78)',
                              color: '#fff',
                              fontSize: 13,
                              fontWeight: 700,
                              lineHeight: 1,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button type="submit" className="btn-submit-review">
                  <i className="bi bi-send-check-fill" /> Đăng bài & Hoàn thành nhiệm vụ
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* ── MODAL KHIẾU NẠI ── */}
      <div className={`bk-modal-overlay ${complaintModalOpen ? 'show' : ''}`}>
        <div className="bk-modal-card">
          <div className="bk-modal-head" style={{ background: 'linear-gradient(135deg, #7C2D12 0%, #C2410C 100%)' }}>
            <h3><i className="bi bi-exclamation-triangle-fill" /> Gửi Khiếu Nại Đặt Phòng</h3>
            <button type="button" className="bk-modal-close" onClick={() => setComplaintModalOpen(false)}>×</button>
          </div>
          <div className="bk-modal-body">
            <form onSubmit={handleComplaintSubmit}>
              <div className="form-group-review">
                <label>1. Loại vấn đề cần khiếu nại</label>
                <select className="form-input-review" value={cmpType} onChange={(e) => setCmpType(e.target.value)} required>
                  <option value="">-- Chọn loại khiếu nại --</option>
                  <option value="Chất lượng phòng ở">Chất lượng phòng ở (Dơ bẩn, hư hỏng, thiếu tiện nghi)</option>
                  <option value="Thái độ chủ nhà">Thái độ chủ nhà (Không thân thiện, không hỗ trợ)</option>
                  <option value="Tranh chấp giá">Tranh chấp giá / Phụ thu ngoài hóa đơn</option>
                  <option value="Sự cố check-in">Sự cố check-in / check-out</option>
                </select>
              </div>

              <div className="form-group-review">
                <label>2. Mức độ ảnh hưởng</label>
                <div className="severity-options">
                  <label className="severity-opt">
                    <input type="radio" name="sev" value="low" checked={cmpSeverity === 'low'} onChange={() => setCmpSeverity('low')} />
                    <span className="sev-tag low">Nhẹ</span>
                  </label>
                  <label className="severity-opt">
                    <input type="radio" name="sev" value="medium" checked={cmpSeverity === 'medium'} onChange={() => setCmpSeverity('medium')} />
                    <span className="sev-tag medium">Trung bình</span>
                  </label>
                  <label className="severity-opt">
                    <input type="radio" name="sev" value="high" checked={cmpSeverity === 'high'} onChange={() => setCmpSeverity('high')} />
                    <span className="sev-tag high">Nghiêm trọng</span>
                  </label>
                </div>
              </div>

              <div className="form-group-review">
                <label>3. Mô tả chi tiết sự việc</label>
                <textarea className="form-textarea-review" rows="4" value={cmpContent}
                  onChange={(e) => setCmpContent(e.target.value)}
                  placeholder="Mô tả rõ ràng vấn đề gặp phải..." required />
              </div>

              <div className="form-group-review">
                <label>4. SĐT / Email nhận phản hồi</label>
                <input type="text" className="form-input-review" value={cmpContact}
                  onChange={(e) => setCmpContact(e.target.value)} placeholder="Ví dụ: 0901234567" required />
              </div>

              <button type="submit" className="btn-submit-complaint">
                <i className="bi bi-send-check-fill" /> Gửi khiếu nại chính thức
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ── MODAL XEM BIÊN LAI THANH TOÁN CHI TIẾT ── */}
      <div className={`bk-modal-overlay ${receiptModalOpen ? 'show' : ''}`}>
        <div className="bk-modal-card bk-modal-receipt-card">
          <div className="bk-modal-head">
            <h3><i className="bi bi-receipt text-success" /> Biên Lai Thanh Toán & Chi Tiết Đặt Phòng</h3>
            <button type="button" className="bk-modal-close" onClick={() => setReceiptModalOpen(false)}>×</button>
          </div>
          <div className="bk-modal-body" style={{ maxHeight: '82vh', overflowY: 'auto' }}>
            {activeReceiptBk && (
              <div className="receipt-sheet">
                <div className="receipt-brand-row">
                  <div>
                    <h2 className="receipt-brand-title">
                      <i className="bi bi-house-heart-fill" /> YÊN Homestay
                    </h2>
                    <span style={{ fontSize: '0.8rem', color: '#64748B' }}>
                      Nền tảng nghỉ dưỡng & du lịch sinh thái nông thôn
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>MÃ ĐƠN ĐẶT</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#15803D' }}>{activeReceiptBk.code}</div>
                  </div>
                </div>

                <div className="receipt-meta-grid">
                  <div className="receipt-meta-item">
                    <span className="lbl">Du khách đặt phòng</span>
                    <span className="val">{currentUser?.fullName || activeReceiptBk.touristName || 'Quý khách YÊN'}</span>
                  </div>
                  <div className="receipt-meta-item">
                    <span className="lbl">Thời gian tạo đơn</span>
                    <span className="val">
                      {activeReceiptBk.createdAt ? new Date(activeReceiptBk.createdAt).toLocaleString('vi-VN') : 'Gần đây'}
                    </span>
                  </div>
                  <div className="receipt-meta-item">
                    <span className="lbl">Homestay</span>
                    <span className="val">{activeReceiptBk.homestayName}</span>
                  </div>
                  <div className="receipt-meta-item">
                    <span className="lbl">Địa chỉ vị trí</span>
                    <span className="val">{activeReceiptBk.location}</span>
                  </div>
                  <div className="receipt-meta-item">
                    <span className="lbl">Hạng phòng & Số khách</span>
                    <span className="val">{activeReceiptBk.roomType} • {activeReceiptBk.guests}</span>
                  </div>
                  <div className="receipt-meta-item">
                    <span className="lbl">Lịch lưu trú</span>
                    <span className="val">
                      {activeReceiptBk.checkIn} → {activeReceiptBk.checkOut} ({activeReceiptBk.nights} đêm)
                    </span>
                  </div>
                </div>

                <table className="receipt-detail-table">
                  <thead>
                    <tr>
                      <th>Khoản mục thanh toán</th>
                      <th>Chi tiết</th>
                      <th className="text-right">Số tiền</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <b>Tiền phòng lưu trú</b>
                        <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                          {activeReceiptBk.roomName || activeReceiptBk.roomType} x {activeReceiptBk.nights} đêm
                        </div>
                      </td>
                      <td>{activeReceiptBk.guests}</td>
                      <td className="text-right"><b>{activeReceiptBk.totalPrice}</b></td>
                    </tr>
                    <tr>
                      <td>
                        <b>Phụ phí dịch vụ & bảo hiểm</b>
                        <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Bảo hiểm trải nghiệm an toàn & CSKH 24/7</div>
                      </td>
                      <td>Miễn phí</td>
                      <td className="text-right" style={{ color: '#15803D', fontWeight: 700 }}>0đ (YÊN tài trợ)</td>
                    </tr>
                    <tr>
                      <td>
                        <b>Hình thức thanh toán</b>
                        <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                          Trạng thái: {activeReceiptBk.payStatus || 'Chờ thanh toán'}
                        </div>
                      </td>
                      <td>{activeReceiptBk.paymentType === 'DEPOSIT' ? 'Đặt cọc giữ phòng (DEPOSIT)' : 'Thanh toán trọn gói (100%)'}</td>
                      <td className="text-right">
                        <span className="status-badge status-active" style={{ fontSize: '0.72rem' }}>
                          {activeReceiptBk.depositStatus || 'HELD'}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Highlight Tiền cọc */}
                <div className="receipt-highlight-box">
                  <div>
                    <div className="lbl">Tiền cọc đã ghi nhận (Đã thanh toán)</div>
                    <div style={{ fontSize: '0.76rem', color: '#166534', marginTop: 2 }}>
                      {activeReceiptBk.depositStatus === 'HELD' || activeReceiptBk.depositStatus === 'PAID'
                        ? '✓ Đã nhận cọc an toàn qua cổng giao dịch'
                        : 'Đang chờ đối soát ngân hàng'}
                    </div>
                  </div>
                  <div className="val">
                    {activeReceiptBk.depositAmount && Number(activeReceiptBk.depositAmount) > 0
                      ? Number(activeReceiptBk.depositAmount).toLocaleString('vi-VN') + 'đ'
                      : activeReceiptBk.totalPrice}
                  </div>
                </div>

                {/* Tiền còn lại phải trả tại Homestay */}
                {activeReceiptBk.remainingAmount && Number(activeReceiptBk.remainingAmount) > 0 ? (
                  <div className="receipt-balance-box">
                    <div>
                      <div className="lbl">Số tiền còn lại cần thanh toán khi nhận phòng</div>
                      <div style={{ fontSize: '0.76rem', color: '#92400E', marginTop: 2 }}>
                        Thanh toán trực tiếp cho chủ homestay bằng VietQR hoặc tiền mặt lúc Check-in
                      </div>
                    </div>
                    <div className="val">
                      {Number(activeReceiptBk.remainingAmount).toLocaleString('vi-VN')}đ
                    </div>
                  </div>
                ) : null}

                <div className="receipt-notes-card">
                  <b>Chính sách & Quy định lưu trú YÊN Homestay:</b>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    <li>Giờ nhận phòng tiêu chuẩn: <b>14:00</b> — Giờ trả phòng: <b>12:00</b>.</li>
                    <li>Vui lòng xuất trình CCCD/Hộ chiếu khi làm thủ tục nhận phòng tại Homestay.</li>
                    <li>Tiền cọc được bảo vệ bởi YÊN Homestay và chỉ giải ngân cho chủ nhà sau khi hoàn tất kỳ nghỉ.</li>
                  </ul>
                </div>

                <div className="receipt-actions-row">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((activeReceiptBk.homestayName ? activeReceiptBk.homestayName + ' ' : '') + (activeReceiptBk.location || ''))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-direction-link"
                    style={{ padding: '10px 16px', fontSize: '0.88rem' }}
                  >
                    <i className="bi bi-geo-alt-fill" /> Chỉ đường Maps
                  </a>
                  <button type="button" className="btn-print-receipt" onClick={() => window.print()}>
                    <i className="bi bi-printer-fill" /> In biên lai / Lưu PDF
                  </button>
                  <button type="button" className="btn-close-receipt" onClick={() => setReceiptModalOpen(false)}>
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toast Notice */}
      <div className={`bk-toast ${toast.show ? 'show' : ''}`}>
        <i className="bi bi-check-circle-fill" />
        <span>{toast.msg}</span>
      </div>
    </div>
  );
}

