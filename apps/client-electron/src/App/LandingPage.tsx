import React, { useState, useEffect, useRef } from 'react';

const FALLBACK_BANNER_IMAGE = 'https://admin.backback.org/api/v1/web/banner.jpg';
const AD_DISPLAYED_DATE_KEY = 'ad_displayed_date';
const AUTO_CLOSE_DELAY_MS = 5000;

function getTodayDateString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface AdPopupProps {
  imageUrl: string;
}

export function AdPopup({ imageUrl }: AdPopupProps) {
  const [visible, setVisible] = useState(false);
  const [countdown, setCountdown] = useState(Math.ceil(AUTO_CLOSE_DELAY_MS / 1000));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const today = getTodayDateString();
    const lastShown = localStorage.getItem(AD_DISPLAYED_DATE_KEY);
    if (lastShown !== today) {
      const timeout = setTimeout(() => {
        setVisible(true);
        localStorage.setItem(AD_DISPLAYED_DATE_KEY, today);
      }, 500);
      timerRef.current = timeout;
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;

    let remaining = AUTO_CLOSE_DELAY_MS;
    countdownRef.current = setInterval(() => {
      remaining -= 1000;
      setCountdown(Math.max(0, Math.ceil(remaining / 1000)));
      if (remaining <= 0 && countdownRef.current) {
        clearInterval(countdownRef.current);
        setVisible(false);
      }
    }, 1000);

    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [visible]);

  const handleClose = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <>
      <style>{`
        .ad-popup-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0, 0, 0, 0.55);
          backdrop-filter: blur(2px);
          -webkit-backdrop-filter: blur(2px);
          animation: adOverlayIn 0.25s ease-out;
        }
        @keyframes adOverlayIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .ad-popup-card {
          position: relative;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
          animation: adCardIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
          max-width: 90vw;
          max-height: 90vh;
        }
        @keyframes adCardIn {
          from { transform: scale(0.85); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .ad-popup-image {
          display: block;
          max-width: 400px;
          width: 90vw;
          height: auto;
          object-fit: contain;
          background: #fff;
        }
        .ad-popup-close {
          position: absolute;
          top: 8px;
          right: 8px;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.45);
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          font-size: 18px;
          line-height: 1;
          transition: background 0.15s;
          z-index: 2;
        }
        .ad-popup-close:hover {
          background: rgba(0, 0, 0, 0.7);
        }
        .ad-popup-countdown {
          position: absolute;
          bottom: 10px;
          right: 10px;
          padding: 4px 10px;
          border-radius: 12px;
          background: rgba(0, 0, 0, 0.5);
          color: #fff;
          font-size: 12px;
          pointer-events: none;
          z-index: 2;
        }
      `}</style>
      <div className="ad-popup-overlay" onClick={handleClose}>
        <div
          className="ad-popup-card"
          onClick={e => e.stopPropagation()}
        >
          <img
            src={imageUrl}
            alt="广告"
            className="ad-popup-image"
            onError={e => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <button
            className="ad-popup-close"
            onClick={handleClose}
            aria-label="关闭广告"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M1 1L13 13M1 13L13 1" stroke="white" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>
          <div className="ad-popup-countdown">{countdown}s</div>
        </div>
      </div>
    </>
  );
}

interface Withdrawal {
  date: string;
  name: string;
  gender: '男' | '女';
  accountTail: string;
  amount: string;
}

// Light stream background
function LightStreamBg() {
  return (
    <div className="landing-bg-wrapper">
      <div className="landing-bg-inner" />
    </div>
  );
}

// Withdrawal row - flexbox layout for responsive column widths
function WithdrawalRow({ item }: { item: Withdrawal }) {
  const displayAccount = `****${item.accountTail}`;
  // 3字姓名只显示第1字，2字姓名正常显示
  const displayName = (item.name.length >= 3 ? item.name.charAt(0) : item.name) + '*';
  return (
    <div className="withdrawal-row">
      <div className="col-date">{item.date}</div>
      <div className="col-name">{displayName}</div>
      <div className="col-gender">
        <span className="gender-icon">
          {item.gender === '男' ? '♂' : '♀'}
        </span>
      </div>
      <div className="col-account">{displayAccount}</div>
      <div className="col-amount">{item.amount}</div>
    </div>
  );
}

// API simulation data types
interface SimApiRecord {
  date: string;
  name: string;
  gender: '男' | '女';
  account_tail: string;
  amount: string;
}

interface SimApiResponse {
  code: number;
  msg: string;
  data: {
    records: SimApiRecord[];
    progress: number;
    today_count: number;
    yesterday_count: number;
    server_time: string;
  };
}

// Fallback: generate 200 records when API is unavailable
function generateFallbackWithdrawals(): Withdrawal[] {
  const names2char = ['张伟', '王芳', '李明', '刘洋', '陈静', '杨勇', '赵丽', '黄磊', '周敏', '吴强',
    '孙杰', '胡彬', '朱琳', '马超', '郭靖', '林青', '何雨', '罗辉', '梁欣', '宋佳'];
  const names3char = ['张伟明', '王芳华', '李明辉', '刘洋涛', '陈静怡', '杨志强', '赵丽萍', '黄志强',
    '周敏敏', '吴强林', '孙俊杰', '胡彬文', '朱琳达', '马超群', '郭靖宇', '林青云', '何雨晨',
    '罗辉明', '梁欣怡', '宋佳琪', '张晓峰', '王秀英', '李建军', '刘丽华', '陈思远', '杨海燕',
    '赵志刚', '黄丽华', '周建军', '吴秀兰', '孙志明', '胡志强', '朱秀英', '马丽华', '郭志刚',
    '林秀英', '何志明', '罗秀兰', '梁建华', '宋志强', '张秀英', '王建华', '李秀兰', '刘志刚',
    '陈秀英', '杨秀兰', '赵志刚', '黄秀英', '周秀兰', '吴志刚', '孙秀英', '胡秀兰', '马志刚',
    '郭秀英', '林秀兰', '何志刚', '罗秀英', '梁秀兰', '宋志刚', '张秀兰', '王秀英', '李秀兰'];
  const now = Date.now();
  return Array.from({ length: 200 }, () => {
    // 80% 3-char names, 20% 2-char names
    const use3char = Math.random() < 0.8;
    const name = use3char
      ? names3char[Math.floor(Math.random() * names3char.length)]
      : names2char[Math.floor(Math.random() * names2char.length)];
    const gender = Math.random() > 0.4 ? '男' : '女';
    const tail = String(Math.floor(1000 + Math.random() * 9000));
    const offsetMs = Math.random() * 24 * 60 * 60 * 1000;
    const d = new Date(now - offsetMs);
    const date = `${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
    return { date, name, gender, accountTail: tail, amount: '216万' };
  });
}

// Convert API snake_case to camelCase for internal use
function convertApiRecord(r: SimApiRecord): Withdrawal {
  return {
    // Strip time part: "05-17 14:30" -> "05-17"
    date: r.date.split(' ')[0],
    name: r.name,
    gender: r.gender,
    accountTail: r.account_tail,
    amount: r.amount,
  };
}

const DISPLAY_COUNT = 15;
const WITHDRAWAL_ROW_HEIGHT = 28;
const WITHDRAWAL_SCROLL_MS_PER_ROW = 1000;

export function LandingPage() {
  const [withdrawalPool, setWithdrawalPool] = useState<Withdrawal[]>(() => generateFallbackWithdrawals());

  // Fetch simulation data from API on mount and every 5 minutes
  useEffect(() => {
    const fetchSimData = async () => {
      try {
        const resp = await fetch('/v1/withdrawal/simulation/daily');
        const json: SimApiResponse = await resp.json();
        if (json.code === 0 && json.data && json.data.records && json.data.records.length > 0) {
          const converted = json.data.records.map(convertApiRecord);
          setWithdrawalPool(converted);
        }
      } catch {
        // silently fall back to local mock data
      }
    };

    fetchSimData();
    const interval = setInterval(fetchSimData, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const shouldScroll = withdrawalPool.length > DISPLAY_COUNT;
  const visibleItems = shouldScroll ? [...withdrawalPool, ...withdrawalPool] : withdrawalPool;
  const scrollStyle = {
    '--withdrawal-scroll-distance': `-${withdrawalPool.length * WITHDRAWAL_ROW_HEIGHT}px`,
    '--withdrawal-scroll-duration': `${Math.max(withdrawalPool.length * WITHDRAWAL_SCROLL_MS_PER_ROW, 9000)}ms`,
  } as React.CSSProperties;

  return (
    <>
      <div style={{
        position: 'relative',
        minHeight: '100vh',
        fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Helvetica Neue", sans-serif',
      }}>
        <LightStreamBg />
        <div style={{ position: 'relative', zIndex: 1 }}>
          {/* Fixed Banner Image */}
          <div className="banner-carousel">
            <div className="banner-wrapper">
              <img
                src={FALLBACK_BANNER_IMAGE}
                alt="颐享养老"
                className="banner-image"
                onError={e => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
          </div>

          {/* Withdrawal Table */}
          <div style={{
            maxWidth: 900, margin: '0 auto', padding: '0 16px 24px',
          }}>
            <div style={{
              background: 'rgba(255,255,255,0.1)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              borderRadius: 16,
              padding: '20px 16px',
              border: '1px solid rgba(255,255,255,0.15)',
              boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
            }}>
              {/* Table title */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 14,
                paddingBottom: 12,
                borderBottom: '1px solid rgba(255,255,255,0.1)',
              }}>
                <div style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: 'linear-gradient(135deg, #ffd700, #ff8c00)',
                  boxShadow: '0 0 6px rgba(255,215,0,0.6)',
                }} />
                <span style={{ fontSize: 21, fontWeight: 600, color: '#ffffff', letterSpacing: 1 }}>
                  养老金每日提现
                </span>
                <div style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: 'linear-gradient(135deg, #ffd700, #ff8c00)',
                  boxShadow: '0 0 6px rgba(255,215,0,0.6)',
                }} />
              </div>

              {/* Header */}
              <div className="withdrawal-header">
                <div className="col-date">日期</div>
                <div className="col-name">名字</div>
                <div className="col-gender">性别</div>
                <div className="col-account">银行账户</div>
                <div className="col-amount" style={{ textAlign: 'right' }}>到帐金额</div>
              </div>

              {/* Scrollable list */}
              <div className="withdrawal-body">
                <div className={`withdrawal-body-inner ${shouldScroll ? 'marquee' : ''}`} style={scrollStyle}>
                  {visibleItems.map((item, i) => (
                    <WithdrawalRow key={`${item.date}-${item.accountTail}-${i}`} item={item} />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Styles */}
        <style>{`
          .banner-carousel {
            max-width: 900px;
            margin: 0 auto;
            padding: 16px 16px;
          }
          .banner-wrapper {
            position: relative;
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 8px 32px rgba(0,0,0,0.3);
            background: rgba(255,255,255,0.05);
            min-height: 180px;
            max-height: 320px;
          }
          .banner-image {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
          }

          /* Withdrawal table - flexbox layout */
          .withdrawal-header {
            display: flex;
            align-items: center;
            border-bottom: 1px solid rgba(255,255,255,0.12);
          }
          .withdrawal-header .col-date,
          .withdrawal-header .col-name,
          .withdrawal-header .col-gender,
          .withdrawal-header .col-account,
          .withdrawal-header .col-amount {
            padding: 6px 6px;
            font-size: 11px;
            color: rgba(255,255,255,0.4);
            font-weight: 500;
            letter-spacing: 1;
            white-space: nowrap;
          }
          .withdrawal-body {
            --withdrawal-row-height: ${WITHDRAWAL_ROW_HEIGHT}px;
            height: calc(var(--withdrawal-row-height) * ${DISPLAY_COUNT});
            overflow: hidden;
            border-radius: 8;
          }
          .withdrawal-body-inner {
            transform: translateY(0);
            transition: none;
          }
          .withdrawal-body-inner.marquee {
            animation: withdrawalSlowMarquee var(--withdrawal-scroll-duration) linear infinite;
          }
          @keyframes withdrawalSlowMarquee {
            0% { transform: translateY(0); }
            100% { transform: translateY(var(--withdrawal-scroll-distance)); }
          }
          .withdrawal-row {
            display: flex;
            align-items: center;
            height: var(--withdrawal-row-height);
            box-sizing: border-box;
            border-bottom: 1px solid rgba(255,255,255,0.08);
          }
          .withdrawal-body .col-date,
          .withdrawal-body .col-name,
          .withdrawal-body .col-gender,
          .withdrawal-body .col-account,
          .withdrawal-body .col-amount {
            padding-top: 0;
            padding-bottom: 0;
          }
          .col-date {
            width: 52px;
            flex-shrink: 0;
            padding: 9px 6px;
            font-size: 12px;
            color: rgba(255,255,255,0.7);
            white-space: nowrap;
          }
          .col-name {
            width: 72px;
            flex-shrink: 0;
            padding: 9px 6px;
            font-size: 12px;
            color: #ffffff;
            font-weight: 500;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .col-gender {
            width: 32px;
            flex-shrink: 0;
            padding: 9px 4px;
            text-align: center;
          }
          .gender-icon {
            display: inline-block;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: rgba(255,255,255,0.15);
            text-align: center;
            line-height: 16px;
            font-size: 10px;
            color: rgba(255,255,255,0.8);
          }
          .col-account {
            width: 76px;
            flex-shrink: 0;
            padding: 9px 6px;
            font-size: 12px;
            color: rgba(255,255,255,0.6);
            font-family: monospace;
            white-space: nowrap;
          }
          .col-amount {
            width: 72px;
            flex-shrink: 0;
            padding: 9px 6px;
            font-size: 13px;
            color: #ffd700;
            font-weight: 600;
            text-align: right;
            white-space: nowrap;
          }

          /* Landing page red background */
          .landing-bg-wrapper {
            position: absolute;
            inset: 0;
            overflow: hidden;
            pointer-events: none;
          }
          .landing-bg-inner {
            position: absolute;
            inset: 0;
            background: linear-gradient(135deg, #8b0000 0%, #cc0000 35%, #8b0000 65%, #ff3333 100%);
          }
          .landing-bg-inner::before {
            content: '';
            position: absolute;
            border-radius: 50%;
            filter: blur(80px);
            opacity: 0.15;
            width: 300px;
            height: 300px;
            background: #ff6b6b;
            left: 10%;
            top: 20%;
            animation: lightFloat0 8s ease-in-out infinite alternate;
          }
          .landing-bg-inner::after {
            content: '';
            position: absolute;
            border-radius: 50%;
            filter: blur(80px);
            opacity: 0.15;
            width: 300px;
            height: 300px;
            background: #ff8c00;
            left: 60%;
            top: 60%;
            animation: lightFloat1 11s ease-in-out infinite alternate;
          }
          .landing-bg-wrapper::before,
          .landing-bg-wrapper::after {
            content: '';
            position: absolute;
            border-radius: 50%;
            filter: blur(80px);
            opacity: 0.15;
            width: 300px;
            height: 300px;
            background: #ff69b4;
            animation: lightFloat3 14s ease-in-out infinite alternate;
          }
          .landing-bg-wrapper::before {
            left: 30%;
            top: 40%;
          }
          .landing-bg-wrapper::after {
            left: 45%;
            top: 80%;
            background: #ff4500;
            animation-name: lightFloat4;
          }
          @keyframes lightFloat0 {
            0% { transform: translate(0, 0) scale(1); }
            100% { transform: translate(60px, 40px) scale(1.3); }
          }
          @keyframes lightFloat1 {
            0% { transform: translate(0, 0) scale(1); }
            100% { transform: translate(-50px, 60px) scale(1.2); }
          }
          @keyframes lightFloat3 {
            0% { transform: translate(0, 0) scale(1); }
            100% { transform: translate(-30px, -50px) scale(1.25); }
          }
          @keyframes lightFloat4 {
            0% { transform: translate(0, 0) scale(1); }
            100% { transform: translate(50px, 30px) scale(1.35); }
          }
          .banner-carousel {
            padding: 12px;
          }
          .banner-wrapper {
            border-radius: 12px;
            min-height: 150px;
            max-height: 240px;
          }
        `}</style>
        </div>
      </div>
    </>
  );
}
