import React, { useEffect, useState } from 'react';
import { Check, Crown, Lock, LogOut, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { pickText } from '../i18n/translations';
import type { Lang } from '../types/atlas';

interface AuthModalProps {
  lang: Lang;
  reason?: string | null;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ lang, reason, onClose }) => {
  const { user, tier, isLoggedIn, isPro, login, upgradeToPro, downgradeToFree, logout } = useAuth();
  const [email, setEmail] = useState<string>(user?.email ?? '');
  const [name, setName] = useState<string>(user?.name ?? '');
  const [proCode, setProCode] = useState<string>('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFreeLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    login(email || 'guest@indusciv.io', name || undefined, 'free');
    onClose();
  };

  const handleProActivate = (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    if (!isLoggedIn && email.trim()) {
      login(email, name || undefined, 'free');
    }
    const res = upgradeToPro(proCode || 'INDUSCIV-PRO');
    if (!res.ok) {
      setErrMsg(res.message || 'Activation failed');
      return;
    }
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 140 }}>
      <div
        className="modal-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        style={{ maxWidth: 660, width: '94vw' }}
      >
        <div className="modal-header">
          <div>
            <div
              className="drawer-kicker"
              style={{ color: isPro ? '#e2b144' : '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              {isPro ? <Crown size={12} /> : <User size={12} />}
              {pickText(lang, '账户与会员权限中心', 'Account & Membership Entitlements')}
            </div>
            <h2 className="drawer-title" style={{ fontSize: 18 }}>
              {isPro
                ? pickText(lang, `Pro 付费会员 · ${user?.name}`, `Pro Member · ${user?.name}`)
                : isLoggedIn
                ? pickText(lang, `普通登录用户 · ${user?.name}`, `Free Account · ${user?.name}`)
                : pickText(lang, '登录 IndusCiv 出海决策图谱', 'Sign in to IndusCiv Decision Atlas')}
            </h2>
            {reason && (
              <p className="drawer-subtitle" style={{ color: '#fcd34d', marginTop: 4 }}>
                {reason}
              </p>
            )}
          </div>
          <button className="icon-close-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Tier Comparison Matrix */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12 }}>
            <div
              className="stat-cell"
              style={{
                border: tier === 'free' ? '1px solid rgba(56,189,248,0.6)' : '1px solid rgba(226,232,240,0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#edf2f7' }}>
                  {pickText(lang, '普通登录用户 (免费)', 'Free Registered User')}
                </span>
                {tier === 'free' && (
                  <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(56,189,248,0.16)', color: '#7dd3fc', fontWeight: 700 }}>
                    {pickText(lang, '当前等级', 'Current')}
                  </span>
                )}
              </div>
              <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#9ba8b6', lineHeight: 1.7 }}>
                <li>{pickText(lang, '全球 125,376 座 GEM + WRI 单厂基础档案与地图拆散', 'All 125,376 GEM + WRI single-plant records')}</li>
                <li>{pickText(lang, '国别电力看板前 2 板块：全景总览 + 机制与规划', 'HTML Dashboard Tabs 1–2: Overview & Policy')}</li>
                <li>{pickText(lang, '深度研究报告执行摘要与完整目录', 'Full Report Executive Summary & TOC')}</li>
              </ul>
            </div>

            <div
              className="stat-cell"
              style={{
                border: tier === 'pro' ? '1px solid rgba(226,177,68,0.75)' : '1px solid rgba(226,177,68,0.35)',
                background: 'linear-gradient(180deg, rgba(226,177,68,0.08), rgba(18,28,46,0.9))',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#fde68a', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Crown size={13} />
                  {pickText(lang, 'Pro 付费决策会员', 'Pro Decision Member')}
                </span>
                {tier === 'pro' && (
                  <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(226,177,68,0.2)', color: '#fde68a', fontWeight: 700 }}>
                    {pickText(lang, '已解锁', 'Active')}
                  </span>
                )}
              </div>
              <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: '#e2e8f0', lineHeight: 1.7 }}>
                <li>{pickText(lang, '解锁全部 7 大交互看板（电价/EVN&PLN财务/中资竞争/投资案例/五类风险与打法）', 'All 7 Interactive Dashboard Tabs (Tariffs, Finance, Cases, Risk & Strategy)')}</li>
                <li>{pickText(lang, '完整版国别电力深度研究报告全文阅读与导出', 'Full-Text Country Deep-Dive Reports & Export')}</li>
                <li>{pickText(lang, '地图单厂弹窗专属「研报案例商业情报卡」与区域策略书签', 'Single-Plant Pro Commercial Dossiers & Regional Strategy Bookmarks')}</li>
              </ul>
            </div>
          </div>

          {/* Login or Upgrade Form */}
          {!isLoggedIn ? (
            <form onSubmit={handleFreeLogin} className="stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="drawer-section-label" style={{ marginBottom: 0 }}>
                {pickText(lang, '邮箱登录 / 注册', 'Email Sign In / Register')}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={pickText(lang, '工作邮箱（如 name@company.com）', 'Work email')}
                  style={{
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: '1px solid rgba(226,232,240,0.16)',
                    background: '#0c1219',
                    color: '#edf2f7',
                    fontSize: 12.5,
                  }}
                />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={pickText(lang, '昵称 / 公司（可选）', 'Name / Company (optional)')}
                  style={{
                    height: 34,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: '1px solid rgba(226,232,240,0.16)',
                    background: '#0c1219',
                    color: '#edf2f7',
                    fontSize: 12.5,
                  }}
                />
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="submit"
                  className="btn-editorial active"
                  style={{ height: 34, padding: '0 16px', fontSize: 12.5, fontWeight: 600 }}
                >
                  <User size={13} />
                  {pickText(lang, '以普通用户登录（免费）', 'Sign In as Free User')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    login(email || 'pro@indusciv.io', name || 'Pro 体验官', 'pro');
                    onClose();
                  }}
                  style={{
                    height: 34,
                    padding: '0 16px',
                    borderRadius: 5,
                    border: '1px solid rgba(226,177,68,0.6)',
                    background: 'linear-gradient(135deg, #e2b144, #c98a1e)',
                    color: '#0b1220',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Crown size={13} />
                  {pickText(lang, '一键体验 Pro 付费视图', 'Demo Pro Member View')}
                </button>
              </div>
            </form>
          ) : (
            <div className="stat-cell" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ fontSize: 12.5, color: '#cdd6df' }}>
                  {pickText(lang, '已登录账号：', 'Signed in as: ')}
                  <strong>{user?.email}</strong>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {isPro ? (
                    <button
                      type="button"
                      className="btn-editorial"
                      style={{ height: 28, fontSize: 11.5 }}
                      onClick={() => downgradeToFree()}
                    >
                      <Lock size={11} />
                      {pickText(lang, '切换回普通免费视图测试', 'Switch to Free View')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn-editorial"
                    style={{ height: 28, fontSize: 11.5, color: '#fca5a5' }}
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                  >
                    <LogOut size={11} />
                    {pickText(lang, '退出登录', 'Sign Out')}
                  </button>
                </div>
              </div>

              {!isPro && (
                <form onSubmit={handleProActivate} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <input
                    type="text"
                    value={proCode}
                    onChange={(e) => setProCode(e.target.value)}
                    placeholder={pickText(lang, '输入 Pro 激活码（留空或填 INDUSCIV-PRO 体验）', 'Pro code (or INDUSCIV-PRO)')}
                    style={{
                      flex: '1 1 220px',
                      height: 34,
                      padding: '0 10px',
                      borderRadius: 6,
                      border: '1px solid rgba(226,177,68,0.4)',
                      background: '#0c1219',
                      color: '#edf2f7',
                      fontSize: 12.5,
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      height: 34,
                      padding: '0 16px',
                      borderRadius: 5,
                      border: 'none',
                      background: 'linear-gradient(135deg, #e2b144, #c98a1e)',
                      color: '#0b1220',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <Check size={13} />
                    {pickText(lang, '立即激活 Pro 会员', 'Activate Pro')}
                  </button>
                </form>
              )}
              {errMsg && <div style={{ fontSize: 11.5, color: '#fca5a5' }}>{errMsg}</div>}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              color: '#687686',
              lineHeight: 1.5,
            }}
          >
            <ShieldCheck size={13} style={{ flexShrink: 0, color: '#3ba57a' }} />
            <span>
              {pickText(
                lang,
                '权限架构已物理拆分 Public / Pro 数据包；正式商用上线时只需在环境变量配置 VITE_PRO_REPORT_API 对接 Supabase / 自建后端 JWT 鉴权，即可实现服务端真加密隔离。',
                'Public & Pro report bundles are physically separated; configure VITE_PRO_REPORT_API with Supabase or custom JWT backend for server-enforced paywall.'
              )}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
