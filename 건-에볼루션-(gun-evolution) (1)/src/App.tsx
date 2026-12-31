import React, { useEffect, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { GunEvolutionEngine, UIButtonSpec, UIOverlayState } from './game/engine';
import { net } from './game/net';
import type { ChatMessage } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GunEvolutionEngine | null>(null);
  const [overlay, setOverlay] = useState<UIOverlayState>({
    visible: false,
    variant: 'modal',
    rows: [],
  });
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminBanner, setAdminBanner] = useState<{ title: string; body: string } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const [loginId, setLoginId] = useState(() => {
    try {
      return localStorage.getItem('gunevo_lastid') || '';
    } catch {
      return '';
    }
  });
  const [loginPw, setLoginPw] = useState('');
  const [signupId, setSignupId] = useState('');
  const [signupPw, setSignupPw] = useState('');
  const [signupPw2, setSignupPw2] = useState('');
  const [nickVal, setNickVal] = useState('');
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [friendId, setFriendId] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [serverUrlVal, setServerUrlVal] = useState('');
  const [teamRedVal, setTeamRedVal] = useState('2');
  const [teamBlueVal, setTeamBlueVal] = useState('2');
  const prevFormRef = useRef<UIOverlayState['form']>(undefined);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [bgmOn, setBgmOn] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [chatExpanded, setChatExpanded] = useState(true);
  const [chatFocused, setChatFocused] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GunEvolutionEngine(
      canvas,
      (nextOverlay) => {
        const prevForm = prevFormRef.current;
        prevFormRef.current = nextOverlay.form;
        setOverlay(nextOverlay);
        setVolume(engine.getVolume());
        setMuted(engine.isMuted());
        setBgmOn(engine.isBgmEnabled());
        if (nextOverlay.form === 'nick' && prevForm !== 'nick') {
          setNickVal(engine.NICK || engine.UD || '');
        }
        if (nextOverlay.form === 'login' && prevForm !== 'login') {
          setLoginPw('');
        }
        if (nextOverlay.form === 'pw' && prevForm !== 'pw') {
          setOldPw('');
          setNewPw('');
        }
        if (nextOverlay.form === 'serverUrl' && prevForm !== 'serverUrl') {
          setServerUrlVal(net.getApiBaseUrl());
        }
        if (nextOverlay.pvpTeamInputs) {
          setTeamRedVal(String(nextOverlay.pvpTeamInputs.red));
          setTeamBlueVal(String(nextOverlay.pvpTeamInputs.blue));
        }
      },
      {
        onOpenAdmin: () => setAdminOpen(true),
        onAdminNotice: (notice) => {
          setAdminBanner(notice);
          if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
          bannerTimerRef.current = window.setTimeout(() => {
            setAdminBanner(null);
            bannerTimerRef.current = null;
          }, 7000);
        },
        onChatUpdate: (msgs, err) => {
          setChatMessages(msgs);
          setChatError(err || null);
        },
        onRequestOpenChat: () => {
          setChatExpanded(true);
          window.setTimeout(() => {
            chatInputRef.current?.focus();
          }, 0);
        },
      }
    );
    engineRef.current = engine;
    setVolume(engine.getVolume());
    setMuted(engine.isMuted());
    setBgmOn(engine.isBgmEnabled());
    const cleanup = engine.mount();
    return () => {
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      cleanup();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const el = chatListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatMessages, chatExpanded]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const eng = engineRef.current;
    const trimmed = chatText.trim();
    if (!eng || !trimmed) {
      chatInputRef.current?.blur();
      return;
    }
    eng.sendPlayerChat(trimmed);
    setChatText('');
  };

  const handleButtonClick = (btn: UIButtonSpec) => {
    const eng = engineRef.current;
    if (!eng) return;
    if (btn.id === 'do-login') {
      eng.submitLogin(loginId, loginPw);
      return;
    }
    if (btn.id === 'do-signup') {
      eng.submitSignup(signupId, signupPw, signupPw2);
      return;
    }
    if (btn.id === 'save-nick') {
      eng.submitNick(nickVal);
      return;
    }
    if (btn.id === 'save-pw') {
      eng.submitPw(oldPw, newPw);
      return;
    }
    if (btn.id === 'do-add-fr') {
      eng.submitAddFriend(friendId);
      setFriendId('');
      return;
    }
    if (btn.id === 'do-join-code') {
      eng.submitJoinCode(roomCode);
      setRoomCode('');
      return;
    }
    if (btn.id === 'do-server-url') {
      void eng.submitServerUrl(serverUrlVal);
      return;
    }
    btn.onClick();
    if (eng.isGameRunning() && !eng.isPaused() && !eng.isOverlayVisible()) {
      eng.lockMouse(true);
    }
  };

  const renderButton = (btn: UIButtonSpec) => {
    const baseStyle: React.CSSProperties = {
      ...(btn.width ? { flex: `0 0 ${btn.width}px` } : {}),
      ...(btn.tierColor && !btn.primary ? { borderColor: btn.tierColor } : {}),
    };
    const hasVisualPrefix = Boolean(btn.iconDataUrl || btn.rankIconUrl || btn.swatch);
    const hasRichLayout = hasVisualPrefix || Boolean(btn.sub);
    return (
      <button
        key={btn.id}
        type="button"
        disabled={btn.disabled}
        onClick={() => handleButtonClick(btn)}
        style={baseStyle}
        className={[
          'min-h-[44px] rounded-[14px] border-2 px-4 py-3 text-[16px] font-bold transition-transform active:scale-[0.97]',
          'focus-visible:outline-2 focus-visible:outline-[#ffd166] disabled:cursor-not-allowed disabled:opacity-40',
          hasVisualPrefix
            ? 'flex items-center gap-2.5 text-left text-[15px]'
            : btn.sub
            ? 'text-left text-[15px]'
            : 'text-center',
          btn.primary
            ? 'border-[#ffd166] bg-[#ffd166] text-[#222222]'
            : btn.selected
            ? 'border-[#ffd166] bg-[#242b47] text-white shadow-[0_0_0_1px_rgba(255,209,102,0.35)]'
            : btn.equipped
            ? 'border-[#4cd964]/80 bg-[#1b2938] text-white'
            : 'border-[#3a4270] bg-[#1d2238] text-white hover:border-[#5561a0]',
          overlay.variant === 'main' || overlay.variant === 'codex' ? 'py-3' : '',
        ].join(' ')}
      >
        {btn.iconDataUrl &&
          (btn.tierColor ? (
            <div
              className="relative flex h-12 w-24 shrink-0 items-center justify-center rounded-[4px] border-[3px] bg-[#0f1324]/90 p-0.5"
              style={{ borderColor: btn.tierColor, boxShadow: `0 0 0 1px ${btn.tierColor}40` }}
            >
              {btn.tierLabel && (
                <span
                  className="absolute top-0 left-0 rounded-br-[3px] px-1 text-[8px] leading-[11px] font-black text-[#0f172a]"
                  style={{ backgroundColor: btn.tierColor }}
                >
                  {btn.tierLabel}
                </span>
              )}
              <img src={btn.iconDataUrl} alt={btn.label} className="h-full w-full object-contain" />
            </div>
          ) : (
            <img
              src={btn.iconDataUrl}
              alt={btn.label}
              className="h-12 w-24 shrink-0 object-contain"
            />
          ))}
        {!btn.iconDataUrl && btn.rankIconUrl && (
          <img
            src={btn.rankIconUrl}
            alt=""
            className="h-7 w-7 shrink-0 object-contain"
          />
        )}
        {!btn.iconDataUrl && btn.swatch && (
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/40 shadow-inner"
            style={{ background: btn.swatch }}
          >
            {btn.swatchInner && (
              <span
                className="h-3.5 w-3.5 rounded-full border border-black/25"
                style={{ background: btn.swatchInner }}
              />
            )}
          </span>
        )}
        {hasRichLayout ? (
          <div className="min-w-0 flex-1">
            <div className="break-keep leading-snug font-bold">{btn.label}</div>
            {btn.sub && (
              <div
                className={`mt-1 whitespace-pre-line break-keep text-[11.5px] leading-snug font-medium ${
                  btn.primary ? 'text-[#222222]/85' : 'text-[#93c5fd]'
                }`}
              >
                {btn.sub}
              </div>
            )}
          </div>
        ) : (
          <span className="block break-keep leading-snug">{btn.label}</span>
        )}
      </button>
    );
  };

  const overlayClass = (() => {
    switch (overlay.variant) {
      case 'main':
        return 'bg-transparent justify-end pb-9';
      case 'codex':
        return 'bg-transparent justify-end pb-9 pointer-events-none';
      case 'win':
        return 'bg-[#0a0c18] justify-start';
      case 'panel':
        return 'bg-[#0a0c18]/93 justify-start pt-9';
      case 'shop':
        return 'bg-transparent justify-start p-0 pointer-events-none';
      default:
        return 'bg-[#0a0c18]/82 justify-start';
    }
  })();

  const isShop = overlay.variant === 'shop';
  const useAutoCenter = overlay.variant === 'modal' || overlay.variant === 'win';

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-full w-full overflow-hidden bg-[#0f1220] text-white select-none"
    >
      <canvas
        ref={canvasRef}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          const eng = engineRef.current;
          if (eng && eng.isGameRunning() && !eng.isPaused() && !eng.isOverlayVisible()) {
            eng.lockMouse(true);
          }
        }}
        className="block h-full w-full touch-none"
      />

      {overlay.visible && (
        <div
          className={`fixed inset-0 flex flex-col items-center overflow-y-auto text-center touch-pan-y ${
            isShop ? 'p-0' : 'gap-3 p-6'
          } ${overlayClass}`}
        >
          {isShop && <div className="h-[234px] w-full shrink-0 pointer-events-none" />}

          <div
            className={
              isShop
                ? 'pointer-events-auto flex w-full flex-1 flex-col items-center gap-3 overflow-y-auto rounded-t-2xl border-t border-white/10 bg-[#0d1022]/92 px-4 pt-3 pb-6 touch-pan-y'
                : useAutoCenter
                ? 'my-auto flex w-full flex-col items-center gap-3'
                : 'contents'
            }
          >
          {overlay.title && (
            <h2 className="m-0 text-[28px] font-bold text-[#ffd166]">{overlay.title}</h2>
          )}

          {overlay.body && (
            <p className="m-0 max-w-[380px] whitespace-pre-line break-keep text-sm leading-relaxed opacity-85">
              {overlay.body}
            </p>
          )}

          {overlay.notice && (
            <p className="m-0 max-w-[380px] whitespace-pre-line break-keep rounded-lg border border-[#ffd166]/40 bg-[#ffd166]/10 px-3 py-2 text-sm text-[#ffd166]">
              {overlay.notice}
            </p>
          )}

          {overlay.showVolume && (
            <div className="flex w-[min(360px,100%)] items-center gap-2 rounded-[14px] border-2 border-[#3a4270] bg-[#161b30]/90 px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const eng = engineRef.current;
                  if (!eng) return;
                  eng.toggleMuteAndRefresh();
                  setMuted(eng.isMuted());
                  setVolume(eng.getVolume());
                }}
                className="shrink-0 rounded-lg border border-[#3a4270] bg-[#1d2238] px-2 py-1 text-sm font-bold text-white hover:border-[#ffd166]"
                aria-label="음소거 전환"
              >
                {muted || volume === 0 ? '🔇' : volume < 0.4 ? '🔉' : '🔊'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const eng = engineRef.current;
                  if (!eng) return;
                  const next = eng.toggleBgmAndRefresh();
                  setBgmOn(next);
                }}
                className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                  bgmOn && !muted && volume > 0
                    ? 'border-[#ffd166]/70 bg-[#ffd166]/20 text-[#ffd166]'
                    : 'border-[#3a4270] bg-[#1d2238] text-white/55'
                }`}
                aria-label="배경음악 켜기/끄기"
                title="배경음악 켜기/끄기"
              >
                {bgmOn ? '🎵 BGM' : '🎵 OFF'}
              </button>
              <span className="shrink-0 font-bold text-white/85">소리</span>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                onChange={(e) => {
                  const eng = engineRef.current;
                  if (!eng) return;
                  const next = Number(e.target.value) / 100;
                  const applied = eng.setVolume(next);
                  setVolume(applied);
                  setMuted(eng.isMuted());
                }}
                className="h-2 min-w-0 flex-1 cursor-pointer accent-[#ffd166]"
              />
              <span className="w-9 shrink-0 text-right font-bold tabular-nums text-[#ffd166]">
                {muted ? '0%' : `${Math.round(volume * 100)}%`}
              </span>
            </div>
          )}

          {overlay.helpContent && (
            <div className="w-[min(360px,100%)] space-y-3 text-left text-sm leading-relaxed opacity-92">
              <div>
                <h3 className="mb-1 text-base font-bold text-[#ffd166]">🎮 조작</h3>
                <p>
                  자동발사 ON/OFF 버튼으로 자동 사격을 켜고 끌 수 있어요.{'\n'}
                  🎯 FPS 모드: 마우스·오른쪽 드래그로 360° 상하좌우 자유 시점, 왼쪽 드래그·WASD로 이동, 연속 3단 점프 가능!{'\n'}
                  PC: W A S D 이동 · Shift 달리기 · X 대쉬 · Space 점프·바니홉 · 마우스 좌클릭 발사/투척 · 우클릭 정밀 조준(ADS) · V/E 근접공격 · 1 주무기 / 2 근접 / 3 RGN 수류탄 · Q 총/근접 전환 · R 재장전(서바이벌) · U/G 총 업그레이드 · T 자동발사 · M 음소거 · Esc 일시정지
                </p>
              </div>
              <div>
                <h3 className="mb-1 text-base font-bold text-[#ffd166]">🎯 목표 & 맵 & 날씨·시간대</h3>
                <p>
                  넓어진 아레나(4800×3600)에서 산과 자연 바위 장애물을 지형지물로 삼아 15종의 맵 중 원하는 맵에서 15분 동안 살아남으면 승리! (레벨 120에 먼저 도달해도 승리){'\n'}
                  맵·방 설정에서 ☀️ 맑음 · 🌧️ 비 · 🌇 저녁 · 🌙 밤 · 🌫️ 안개 모드를 고를 수 있고, 서바이벌 모드를 켜면 장탄수·재장전(R)이 활성화돼요.
                </p>
              </div>
              <div>
                <h3 className="mb-1 text-base font-bold text-[#ffd166]">⭐ 경험치와 강화</h3>
                <p>
                  적이 떨어뜨린 파란 구슬을 먹으면 경험치가 올라요. 레벨업하면 강화 카드 3장 중 1장을 고르고(19종), 총 업그레이드 포인트가 +1 쌓여요.
                </p>
              </div>
              <div>
                <h3 className="mb-1 text-base font-bold text-[#ffd166]">🔫 총 업그레이드</h3>
                <p>
                  왼쪽 아래 노란 버튼(U 또는 G 키)으로 더 강한 실존 총기(120종)로 바꿔요. 후보 3개 중에서 고르고, 강한 총일수록 포인트가 더 필요해요.
                </p>
              </div>
              <div>
                <h3 className="mb-1 text-base font-bold text-[#ffd166]">👹 보스 & 상점 & 멀티</h3>
                <p>
                  10레벨마다 보스가 등장해요. 적을 잡아 얻은 코인으로 상점에서 스킨(9종), 오라(8종), 근접 무기(11종), 모든 무기 전용 스킨(5종)을 살 수 있어요. 로그인 후 방 코드로 친구와 실시간 WebSocket 멀티플레이가 가능해요(아군 1명당 공격력 +10%).
                </p>
              </div>
            </div>
          )}

          {overlay.form === 'login' && (
            <div className="flex w-[min(320px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                placeholder="아이디"
                autoCapitalize="none"
                autoComplete="username"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
              />
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                type="password"
                placeholder="비밀번호"
                autoComplete="current-password"
                value={loginPw}
                onChange={(e) => setLoginPw(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') engineRef.current?.submitLogin(loginId, loginPw);
                }}
              />
            </div>
          )}

          {overlay.form === 'signup' && (
            <div className="flex w-[min(320px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                placeholder="아이디 (영문 소문자·숫자·_ 3~16자)"
                maxLength={16}
                autoCapitalize="none"
                autoComplete="username"
                value={signupId}
                onChange={(e) => setSignupId(e.target.value)}
              />
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                type="password"
                placeholder="비밀번호 (6자 이상)"
                autoComplete="new-password"
                value={signupPw}
                onChange={(e) => setSignupPw(e.target.value)}
              />
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                type="password"
                placeholder="비밀번호 확인"
                autoComplete="new-password"
                value={signupPw2}
                onChange={(e) => setSignupPw2(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') engineRef.current?.submitSignup(signupId, signupPw, signupPw2);
                }}
              />
            </div>
          )}

          {overlay.form === 'nick' && (
            <div className="flex w-[min(320px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                maxLength={20}
                placeholder="닉네임"
                autoComplete="off"
                value={nickVal}
                onChange={(e) => setNickVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') engineRef.current?.submitNick(nickVal);
                }}
              />
            </div>
          )}

          {overlay.form === 'pw' && (
            <div className="flex w-[min(320px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                type="password"
                placeholder="현재 비밀번호"
                autoComplete="current-password"
                value={oldPw}
                onChange={(e) => setOldPw(e.target.value)}
              />
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                type="password"
                placeholder="새 비밀번호 (6자 이상)"
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
              />
            </div>
          )}

          {overlay.form === 'addFriend' && (
            <div className="flex w-[min(320px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                placeholder="친구의 아이디"
                autoCapitalize="none"
                autoComplete="off"
                value={friendId}
                onChange={(e) => setFriendId(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    engineRef.current?.submitAddFriend(friendId);
                    setFriendId('');
                  }
                }}
              />
            </div>
          )}

          {overlay.form === 'joinCode' && (
            <div className="flex w-[min(320px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-base text-white outline-none focus:border-[#ffd166]"
                maxLength={12}
                placeholder="방 코드"
                autoComplete="off"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    engineRef.current?.submitJoinCode(roomCode);
                    setRoomCode('');
                  }
                }}
              />
            </div>
          )}

          {overlay.form === 'serverUrl' && (
            <div className="flex w-[min(340px,100%)] flex-col gap-2.5">
              <input
                className="w-full rounded-[10px] border-2 border-[#3a4270] bg-[#0f1220] p-3 text-sm text-white outline-none focus:border-[#ffd166]"
                placeholder="예: https://your-backend.onrender.com"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="url"
                value={serverUrlVal}
                onChange={(e) => setServerUrlVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void engineRef.current?.submitServerUrl(serverUrlVal);
                  }
                }}
              />
            </div>
          )}

          {overlay.pvpTeamInputs && (
            <div className="flex w-[min(380px,100%)] items-center gap-2 rounded-xl border border-[#3a4270] bg-[#14182b]/90 p-2.5">
              <label className="flex flex-1 flex-col gap-1 text-[11px] font-bold text-[#ff8b94]">
                <span>🔴 레드 인원</span>
                <input
                  type="number"
                  min={1}
                  max={overlay.pvpTeamInputs.maxEach || 10}
                  inputMode="numeric"
                  className="w-full rounded-lg border border-[#ff6b6b]/50 bg-[#0f1220] px-2.5 py-2 text-center text-base font-bold text-white outline-none focus:border-[#ff6b6b]"
                  value={teamRedVal}
                  onChange={(e) => setTeamRedVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const r = parseInt(teamRedVal, 10);
                      const b = parseInt(teamBlueVal, 10);
                      engineRef.current?.setPvpTeamSizes(r, b, overlay.pvpTeamInputs?.isRoom);
                    }
                  }}
                />
              </label>
              <span className="pt-4 text-sm font-black text-[#ffd166]">VS</span>
              <label className="flex flex-1 flex-col gap-1 text-[11px] font-bold text-[#7dd3fc]">
                <span>🔵 블루 인원</span>
                <input
                  type="number"
                  min={1}
                  max={overlay.pvpTeamInputs.maxEach || 10}
                  inputMode="numeric"
                  className="w-full rounded-lg border border-[#38bdf8]/50 bg-[#0f1220] px-2.5 py-2 text-center text-base font-bold text-white outline-none focus:border-[#38bdf8]"
                  value={teamBlueVal}
                  onChange={(e) => setTeamBlueVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const r = parseInt(teamRedVal, 10);
                      const b = parseInt(teamBlueVal, 10);
                      engineRef.current?.setPvpTeamSizes(r, b, overlay.pvpTeamInputs?.isRoom);
                    }
                  }}
                />
              </label>
              <button
                type="button"
                className="mt-4 cursor-pointer rounded-lg border border-[#ffd166]/70 bg-[#ffd166] px-3 py-2 text-sm font-bold text-[#14182b] transition active:scale-95"
                onClick={() => {
                  const r = parseInt(teamRedVal, 10);
                  const b = parseInt(teamBlueVal, 10);
                  engineRef.current?.setPvpTeamSizes(r, b, overlay.pvpTeamInputs?.isRoom);
                }}
              >
                적용
              </button>
            </div>
          )}

          <div
            className={`flex w-[min(380px,100%)] flex-col gap-2.5 ${
              overlay.variant === 'codex' ? 'pointer-events-auto' : ''
            }`}
          >
            {overlay.rows.map((row, idx) =>
              Array.isArray(row) ? (
                <div key={`row-${idx}`} className="flex w-full gap-2.5">
                  {row.map((btn) => (
                    <div
                      key={btn.id}
                      style={btn.width ? { flex: `0 0 ${btn.width}px` } : { flex: '1 1 0%' }}
                      className="min-w-0"
                    >
                      <button
                        type="button"
                        disabled={btn.disabled}
                        onClick={() => handleButtonClick(btn)}
                        style={btn.tierColor && !btn.primary ? { borderColor: btn.tierColor } : undefined}
                        className={[
                          'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border-2 px-2.5 py-2.5 text-[14px] font-bold transition-transform active:scale-[0.97]',
                          'focus-visible:outline-2 focus-visible:outline-[#ffd166] disabled:cursor-not-allowed disabled:opacity-40',
                          btn.sub ? 'text-left' : 'text-center',
                          btn.primary
                            ? 'border-[#ffd166] bg-[#ffd166] text-[#222222]'
                            : btn.selected && btn.equipped
                            ? 'border-[#ffd166] bg-[#2c3354] text-[#ffd166]'
                            : btn.selected
                            ? 'border-[#ffd166] bg-[#252c4a] text-white'
                            : btn.equipped
                            ? 'border-[#4cd964] bg-[#1b2e2a] text-[#a7f3d0]'
                            : 'border-[#3a4270] bg-[#1d2238] text-white hover:border-[#5561a0]',
                        ].join(' ')}
                      >
                        {btn.iconDataUrl &&
                          (btn.tierColor ? (
                            <div
                              className="relative flex h-8 w-12 shrink-0 items-center justify-center rounded-[4px] border-[2.5px] bg-[#0f1324]/90 p-0.5"
                              style={{ borderColor: btn.tierColor }}
                            >
                              {btn.tierLabel && (
                                <span
                                  className="absolute -top-0.5 -left-0.5 rounded-br-[2px] px-0.5 text-[7px] leading-[9px] font-black text-[#0f172a]"
                                  style={{ backgroundColor: btn.tierColor }}
                                >
                                  {btn.tierLabel}
                                </span>
                              )}
                              <img src={btn.iconDataUrl} alt="" className="h-full w-full object-contain" />
                            </div>
                          ) : (
                            <img
                              src={btn.iconDataUrl}
                              alt=""
                              className="h-8 w-12 shrink-0 object-contain"
                            />
                          ))}
                        {!btn.iconDataUrl && btn.rankIconUrl && (
                          <img
                            src={btn.rankIconUrl}
                            alt=""
                            className="h-6 w-6 shrink-0 object-contain"
                          />
                        )}
                        {btn.swatch && (
                          <span
                            className="relative inline-block h-4 w-4 shrink-0 rounded-full border border-white/40"
                            style={{ background: btn.swatch }}
                          >
                            {btn.swatchInner && (
                              <span
                                className="absolute inset-1 rounded-full"
                                style={{ backgroundColor: btn.swatchInner }}
                              />
                            )}
                          </span>
                        )}
                        <div className={btn.sub ? 'min-w-0 flex-1' : 'min-w-0'}>
                          <div className="truncate">{btn.label}</div>
                          {btn.sub && (
                            <div
                              className={`mt-0.5 whitespace-normal break-keep text-[10.5px] leading-tight font-medium ${
                                btn.primary ? 'text-[#222222]/80' : 'text-[#93c5fd]'
                              }`}
                            >
                              {btn.sub}
                            </div>
                          )}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                renderButton(row)
              )
            )}
          </div>
          </div>
        </div>
      )}

      {adminBanner && (
        <div className="pointer-events-auto fixed top-3 left-1/2 z-[60] flex w-[min(460px,92vw)] -translate-x-1/2 items-start justify-between gap-3 rounded-2xl border-2 border-[#ffd166] bg-[#161b30]/95 px-4 py-3 text-left shadow-2xl backdrop-blur-md">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-[#ffd166]">{adminBanner.title}</div>
            <div className="mt-0.5 text-sm font-semibold break-words text-white">{adminBanner.body}</div>
          </div>
          <button
            type="button"
            onClick={() => setAdminBanner(null)}
            className="shrink-0 rounded-lg border border-white/20 px-2 py-0.5 text-xs text-white/75 hover:border-[#ffd166] hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {!overlay.visible && !adminOpen && (
        <div className="pointer-events-none fixed bottom-[106px] left-3 z-30 w-[min(300px,78vw)] sm:bottom-[64px]">
          <div className="pointer-events-auto overflow-hidden rounded-xl border border-white/15 bg-[#0b1020]/78 shadow-lg backdrop-blur-sm">
            <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5 text-[11px] font-bold text-[#cbd5e1]">
              <div className="flex items-center gap-1.5">
                <span>💬 AI · 플레이어 채팅</span>
                <span className="rounded bg-white/10 px-1 py-0.5 text-[9.5px] font-semibold text-[#93c5fd]">
                  Enter
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChatExpanded((prev) => !prev)}
                className="rounded px-1.5 py-0.5 text-[10px] text-white/75 hover:bg-white/10 hover:text-white"
              >
                {chatExpanded ? '접기 ▼' : `열기 (${chatMessages.length}) ▲`}
              </button>
            </div>

            {chatExpanded && (
              <>
                <div
                  ref={chatListRef}
                  className="max-h-[126px] space-y-1 overflow-y-auto px-2.5 py-1.5 text-left text-[11.5px] leading-snug select-text"
                >
                  {chatMessages.length === 0 ? (
                    <div className="text-[11px] text-white/45">
                      AI 및 동료들과 한국어로 대화해 보세요!
                    </div>
                  ) : (
                    chatMessages.map((m) => (
                      <div key={m.id} className="break-words">
                        <span
                          className="mr-1 font-extrabold"
                          style={{ color: m.color || (m.isAi ? '#4cc9f0' : '#ffd166') }}
                        >
                          [{m.senderNick}]
                        </span>
                        <span className={m.isSystem ? 'text-[#93c5fd]/85' : 'text-white/95'}>
                          {m.text}
                        </span>
                      </div>
                    ))
                  )}
                  {chatError && (
                    <div className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10.5px] text-red-200">
                      ⚠️ {chatError}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleChatSubmit}
                  className="flex items-center gap-1 border-t border-white/10 bg-black/25 px-2 py-1.5"
                >
                  <input
                    ref={chatInputRef}
                    type="text"
                    maxLength={100}
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    onFocus={() => {
                      setChatFocused(true);
                      engineRef.current?.setChatInputActive(true);
                    }}
                    onBlur={() => {
                      setChatFocused(false);
                      engineRef.current?.setChatInputActive(false);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        chatInputRef.current?.blur();
                      }
                    }}
                    placeholder="채팅 입력… (Enter 전송)"
                    className={`min-w-0 flex-1 rounded-md border bg-[#0f172a]/90 px-2 py-1 text-[11.5px] text-white placeholder-white/40 outline-none ${
                      chatFocused ? 'border-[#ffd166]' : 'border-white/15'
                    }`}
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-md bg-[#ffd166] px-2.5 py-1 text-[11px] font-extrabold text-[#111827] hover:bg-[#ffe08a] active:scale-95"
                  >
                    전송
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      <PWAInstallButton visible={overlay.visible && !adminOpen} />

      <AdminModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onSelfSynced={() => {
          void engineRef.current?.syncFromServer();
        }}
      />
    </div>
  );
}
